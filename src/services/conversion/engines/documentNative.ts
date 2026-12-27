import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  statSync
} from 'fs'
import { basename, dirname, extname, join } from 'path'
import { tmpdir } from 'os'
import { mkdtempSync } from 'fs'
import JSZip from 'jszip'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import ExcelJS from 'exceljs-hardened'
import { claimOutputPath, releaseOutputPath } from '../pathUtils'

/** Hard caps for untrusted spreadsheet inputs (bytes / cells). */
export const WORKBOOK_MAX_BYTES = 32 * 1024 * 1024
export const WORKBOOK_MAX_ROWS = 100_000
export const WORKBOOK_MAX_COLS = 512

function assertWorkbookFileSize(sourcePath: string): void {
  const size = statSync(sourcePath).size
  if (size > WORKBOOK_MAX_BYTES) {
    throw new Error(
      `Spreadsheet exceeds size limit (${WORKBOOK_MAX_BYTES} bytes)`
    )
  }
}

function assertSheetBounds(sheet: ExcelJS.Worksheet): void {
  const rowCount = sheet.rowCount || 0
  const colCount = sheet.columnCount || 0
  if (rowCount > WORKBOOK_MAX_ROWS) {
    throw new Error(`Spreadsheet exceeds row limit (${WORKBOOK_MAX_ROWS})`)
  }
  if (colCount > WORKBOOK_MAX_COLS) {
    throw new Error(`Spreadsheet exceeds column limit (${WORKBOOK_MAX_COLS})`)
  }
}

/** Extract plain text from a DOCX (Office Open XML) file. */
export async function extractDocxText(filePath: string): Promise<string> {
  assertWorkbookFileSize(filePath)
  const buffer = readFileSync(filePath)
  const zip = await JSZip.loadAsync(buffer)
  const documentXml = await zip.file('word/document.xml')?.async('string')
  if (!documentXml) {
    throw new Error('Invalid DOCX: missing word/document.xml')
  }

  // Replace paragraph ends with newlines, then strip tags
  const withBreaks = documentXml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br\/>/g, '\n')
  const text = withBreaks.replace(/<[^>]+>/g, '')
  return decodeXmlEntities(text).replace(/\n{3,}/g, '\n\n').trim()
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

/** Create a simple multi-page PDF from plain text. */
export async function textToPdf(text: string, outputPath: string): Promise<void> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const fontSize = 11
  const margin = 50
  const lineHeight = fontSize * 1.35
  const pageWidth = 595.28 // A4
  const pageHeight = 841.89
  const maxWidth = pageWidth - margin * 2

  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  let page = doc.addPage([pageWidth, pageHeight])
  let y = pageHeight - margin

  const writeLine = (line: string): void => {
    if (y < margin + lineHeight) {
      page = doc.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
    }
    page.drawText(line, {
      x: margin,
      y,
      size: fontSize,
      font,
      color: rgb(0.1, 0.1, 0.1),
      maxWidth
    })
    y -= lineHeight
  }

  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= lineHeight * 0.5
      continue
    }
    const words = para.split(/\s+/)
    let current = ''
    for (const word of words) {
      const next = current ? `${current} ${word}` : word
      const width = font.widthOfTextAtSize(next, fontSize)
      if (width > maxWidth && current) {
        writeLine(current)
        current = word
      } else {
        current = next
      }
    }
    if (current) writeLine(current)
  }

  const bytes = await doc.save()
  writeFileSync(outputPath, bytes)
}

export interface PdfCompressOptions {
  /** When true, clear title/author/subject/keywords/producer where possible. */
  stripMetadata?: boolean
  /**
   * Scale factor for embedded images (1 = no downsample).
   * Values below 1 attempt to shrink image XObjects when readable.
   */
  imageScale?: number
  /** JPEG-ish quality hint 1–100 for re-encoded embedded images. */
  quality?: number
}

/**
 * Same-format PDF optimization via pdf-lib.
 * Preserves page count and media boxes; does not guarantee a smaller file.
 */
export async function pdfCompress(
  sourcePath: string,
  outputPath: string,
  options?: PdfCompressOptions
): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const bytes = readFileSync(sourcePath)
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: false,
    updateMetadata: false
  })

  if (options?.stripMetadata) {
    doc.setTitle('')
    doc.setAuthor('')
    doc.setSubject('')
    doc.setKeywords([])
    doc.setProducer('')
    doc.setCreator('ORB Converter')
  }

  // pdf-lib does not expose a full image rewrite API for arbitrary XObjects.
  // We still rewrite the document with object streams for modest structural savings.
  // imageScale/quality are reserved for future embedded-image passes and accepted for settings parity.
  void options?.imageScale
  void options?.quality

  const out = await doc.save({ useObjectStreams: true })
  writeFileSync(outputPath, out)
}

/** Extract text from PDF using pdf.js. */
export async function extractPdfText(filePath: string): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(readFileSync(filePath))
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true })
  const pdf = await loadingTask.promise
  const parts: string[] = []

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const strings = content.items
      .map((item) => ('str' in item ? String(item.str) : ''))
      .filter(Boolean)
    parts.push(strings.join(' '))
  }

  return parts.join('\n\n').trim()
}

/** Render PDF pages to PNG files using pdf.js + @napi-rs/canvas. */
export async function renderPdfPages(
  filePath: string,
  outputDir: string,
  options?: { format?: 'png' | 'jpg'; quality?: number; scale?: number; maxPages?: number }
): Promise<string[]> {
  const format = options?.format ?? 'png'
  const scale = options?.scale ?? 2
  const maxPages = options?.maxPages ?? 50

  const { createCanvas } = await import('@napi-rs/canvas')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')

  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true })

  const data = new Uint8Array(readFileSync(filePath))
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true })
  const pdf = await loadingTask.promise
  const pageCount = Math.min(pdf.numPages, maxPages)
  const outputs: string[] = []
  const base = basename(filePath, extname(filePath))

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i)
    const viewport = page.getViewport({ scale })
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
    const context = canvas.getContext('2d')

    // pdfjs typings expect DOM canvas; @napi-rs/canvas is compatible at runtime
    await (
      page.render as (params: { canvasContext: unknown; viewport: unknown }) => {
        promise: Promise<void>
      }
    )({
      canvasContext: context,
      viewport
    }).promise

    const outPath = join(
      outputDir,
      pageCount === 1 ? `${base}.${format === 'jpg' ? 'jpg' : 'png'}` : `${base}-page-${i}.${format === 'jpg' ? 'jpg' : 'png'}`
    )

    if (format === 'jpg') {
      writeFileSync(outPath, canvas.toBuffer('image/jpeg', options?.quality ?? 85))
    } else {
      writeFileSync(outPath, canvas.toBuffer('image/png'))
    }
    outputs.push(outPath)
  }

  return outputs
}

function cellToPlainText(cell: unknown): string {
  if (cell == null) return ''
  if (typeof cell === 'object' && cell !== null && 'text' in cell) {
    return String((cell as { text: unknown }).text ?? '')
  }
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  return String(cell)
}

function sheetRowsToLines(
  sheet: ExcelJS.Worksheet,
  delimiter: string,
  csvEscape: boolean
): string[] {
  assertSheetBounds(sheet)
  const lines: string[] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : []
    lines.push(
      values
        .map((cell) => {
          const text = cellToPlainText(cell)
          if (csvEscape && /[",\n\r]/.test(text)) {
            return `"${text.replace(/"/g, '""')}"`
          }
          return text
        })
        .join(delimiter)
    )
  })
  return lines
}

/** Convert XLSX → CSV (first sheet) via exceljs-hardened. */
export async function xlsxToCsv(sourcePath: string, outputPath: string): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(sourcePath)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('Workbook has no sheets')
  const lines = sheetRowsToLines(sheet, ',', true)
  writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
}

/**
 * Flatten workbook sheets to plain text (for TXT-style export / debugging).
 * Layout fidelity is lower than soffice; first 50 sheets max.
 */
export async function xlsxToPlainText(sourcePath: string): Promise<string> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(sourcePath)
  if (workbook.worksheets.length === 0) throw new Error('Workbook has no sheets')

  const parts: string[] = []
  const sheets = workbook.worksheets.slice(0, 50)
  for (const sheet of sheets) {
    parts.push(`# ${sheet.name}`)
    const lines = sheetRowsToLines(sheet, '\t', false)
    if (lines.length === 0) {
      parts.push('(empty)')
    } else {
      parts.push(...lines)
    }
    parts.push('')
  }
  if (workbook.worksheets.length > 50) {
    parts.push(`# … ${workbook.worksheets.length - 50} more sheet(s) omitted`)
  }
  return parts.join('\n').trim() || '(Empty workbook)'
}

/** Helvetica/WinAnsi-safe text for pdf-lib StandardFonts. */
function sanitizePdfText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '?')
}

function sheetToMatrix(sheet: ExcelJS.Worksheet): string[][] {
  assertSheetBounds(sheet)
  const rowCount = Math.max(sheet.actualRowCount || 0, sheet.rowCount || 0)
  const colCount = Math.min(
    Math.max(sheet.actualColumnCount || 0, sheet.columnCount || 0, 1),
    WORKBOOK_MAX_COLS
  )
  if (rowCount === 0) return [['(empty)']]

  const matrix: string[][] = []
  for (let r = 1; r <= rowCount; r++) {
    const row = sheet.getRow(r)
    const cells: string[] = []
    let any = false
    for (let c = 1; c <= colCount; c++) {
      const text = sanitizePdfText(cellToPlainText(row.getCell(c).value))
      if (text) any = true
      cells.push(text)
    }
    if (any || matrix.length > 0) matrix.push(cells)
  }
  // Trim trailing empty rows
  while (matrix.length > 0 && matrix[matrix.length - 1].every((c) => !c.trim())) {
    matrix.pop()
  }
  return matrix.length > 0 ? matrix : [['(empty)']]
}

function wrapCellText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, size: number) => number },
  fontSize: number,
  maxLines: number
): string[] {
  const cleaned = text.replace(/\n/g, ' ').trim()
  if (!cleaned) return ['']
  const words = cleaned.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(next, fontSize) <= maxWidth || !current) {
      current = next
      // Hard-break very long tokens
      while (font.widthOfTextAtSize(current, fontSize) > maxWidth && current.length > 1) {
        let cut = current.length - 1
        while (
          cut > 1 &&
          font.widthOfTextAtSize(current.slice(0, cut), fontSize) > maxWidth
        ) {
          cut--
        }
        lines.push(current.slice(0, cut))
        current = current.slice(cut)
        if (lines.length >= maxLines) {
          const last = lines[lines.length - 1]
          lines[lines.length - 1] =
            last.length > 1 ? `${last.slice(0, -1)}…` : '…'
          return lines
        }
      }
    } else {
      lines.push(current)
      current = word
      if (lines.length >= maxLines) {
        const last = lines[lines.length - 1]
        lines[lines.length - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : '…'
        return lines
      }
    }
  }
  if (current) lines.push(current)
  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines)
    const last = clipped[clipped.length - 1]
    clipped[clipped.length - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : '…'
    return clipped
  }
  return lines.length > 0 ? lines : ['']
}

async function appendTableSheetToPdf(
  doc: PDFDocument,
  sheetName: string,
  matrix: string[][],
  regular: Awaited<ReturnType<PDFDocument['embedFont']>>,
  bold: Awaited<ReturnType<PDFDocument['embedFont']>>
): Promise<void> {
  const PDF_MAX_ROWS = 2_000
  const PDF_MAX_COLS = 20
  const margin = 36
  const titleSize = 12
  const fontSize = 9
  const cellPadX = 4
  const cellPadY = 3
  const lineGap = 1.15
  const maxLinesPerCell = 4
  const headerFill = rgb(0.89, 0.93, 0.98)
  const altFill = rgb(0.97, 0.97, 0.97)
  const borderColor = rgb(0.72, 0.75, 0.78)
  const textColor = rgb(0.12, 0.14, 0.16)
  const titleColor = rgb(0.15, 0.2, 0.28)

  const truncatedCols = matrix.map((row) => row.slice(0, PDF_MAX_COLS))
  const colCount = Math.max(...truncatedCols.map((r) => r.length), 1)
  const rows = truncatedCols.slice(0, PDF_MAX_ROWS).map((row) => {
    const padded = row.slice()
    while (padded.length < colCount) padded.push('')
    return padded
  })
  const omittedRows = Math.max(0, truncatedCols.length - PDF_MAX_ROWS)
  const omittedCols = Math.max(
    0,
    Math.max(...matrix.map((r) => r.length), 0) - PDF_MAX_COLS
  )

  const useLandscape = colCount > 6
  const pageWidth = useLandscape ? 841.89 : 595.28
  const pageHeight = useLandscape ? 595.28 : 841.89
  const tableWidth = pageWidth - margin * 2

  const minCol = 36
  const maxCol = Math.max(80, tableWidth / Math.min(colCount, 4))
  const rawWidths = Array.from({ length: colCount }, (_, c) => {
    let max = regular.widthOfTextAtSize('  ', fontSize)
    for (let r = 0; r < Math.min(rows.length, 200); r++) {
      const sample = rows[r][c] || ''
      const w = regular.widthOfTextAtSize(sample.slice(0, 48), fontSize) + cellPadX * 2
      if (w > max) max = w
    }
    if (rows[0]) {
      const hw =
        bold.widthOfTextAtSize((rows[0][c] || '').slice(0, 48), fontSize) + cellPadX * 2
      if (hw > max) max = hw
    }
    return Math.min(maxCol, Math.max(minCol, max))
  })
  const rawSum = rawWidths.reduce((a, b) => a + b, 0) || 1
  const colWidths = rawWidths.map((w) => (w / rawSum) * tableWidth)

  const title = sanitizePdfText(
    omittedCols > 0 ? `${sheetName} (first ${colCount} columns)` : sheetName
  )

  let page = doc.addPage([pageWidth, pageHeight])
  let y = pageHeight - margin
  let pageIsFresh = true

  const drawTitle = (continued: boolean): void => {
    const label = continued ? `${title} (continued)` : title
    page.drawText(label, {
      x: margin,
      y: y - titleSize,
      size: titleSize,
      font: bold,
      color: titleColor
    })
    y -= titleSize + 10
  }

  const measureRow = (rowIndex: number, isHeader: boolean): { lines: string[][]; height: number } => {
    const row = rows[rowIndex]
    const font = isHeader ? bold : regular
    const lines = row.map((cell, c) =>
      wrapCellText(
        cell,
        Math.max(8, colWidths[c] - cellPadX * 2),
        font,
        fontSize,
        maxLinesPerCell
      )
    )
    const linesInRow = Math.max(...lines.map((l) => l.length), 1)
    const height = Math.max(
      fontSize * lineGap + cellPadY * 2,
      linesInRow * fontSize * lineGap + cellPadY * 2
    )
    return { lines, height }
  }

  const paintRow = (rowIndex: number, isHeader: boolean, height: number, lines: string[][]): void => {
    const font = isHeader ? bold : regular
    const top = y
    const bottom = y - height
    let x = margin

    if (isHeader) {
      page.drawRectangle({
        x: margin,
        y: bottom,
        width: tableWidth,
        height,
        color: headerFill,
        borderWidth: 0
      })
    } else if (rowIndex % 2 === 0) {
      page.drawRectangle({
        x: margin,
        y: bottom,
        width: tableWidth,
        height,
        color: altFill,
        borderWidth: 0
      })
    }

    for (let c = 0; c < colCount; c++) {
      const w = colWidths[c]
      page.drawRectangle({
        x,
        y: bottom,
        width: w,
        height,
        borderColor,
        borderWidth: 0.5
      })
      let ty = top - cellPadY - fontSize
      for (const line of lines[c]) {
        if (line) {
          page.drawText(line, {
            x: x + cellPadX,
            y: ty,
            size: fontSize,
            font,
            color: textColor
          })
        }
        ty -= fontSize * lineGap
      }
      x += w
    }
    y = bottom
    pageIsFresh = false
  }

  const newPageWithHeader = (includeHeader: boolean): void => {
    page = doc.addPage([pageWidth, pageHeight])
    y = pageHeight - margin
    pageIsFresh = true
    drawTitle(true)
    if (includeHeader && rows.length > 0) {
      const header = measureRow(0, true)
      paintRow(0, true, header.height, header.lines)
    }
  }

  drawTitle(false)

  if (rows.length === 0) {
    page.drawText('(Empty sheet)', {
      x: margin,
      y: y - fontSize,
      size: fontSize,
      font: regular,
      color: textColor
    })
    return
  }

  for (let r = 0; r < rows.length; r++) {
    const isHeader = r === 0
    const measured = measureRow(r, isHeader)
    if (y - measured.height < margin) {
      if (pageIsFresh) {
        // Row taller than page content area — paint clipped rather than loop.
        paintRow(r, isHeader, Math.min(measured.height, y - margin), measured.lines)
        continue
      }
      newPageWithHeader(!isHeader)
      if (y - measured.height < margin && pageIsFresh) {
        paintRow(r, isHeader, Math.min(measured.height, y - margin), measured.lines)
        continue
      }
    }
    paintRow(r, isHeader, measured.height, measured.lines)
  }

  if (omittedRows > 0 || omittedCols > 0) {
    const note = sanitizePdfText(
      [
        omittedRows > 0 ? `${omittedRows} more row(s) omitted` : '',
        omittedCols > 0 ? `${omittedCols} more column(s) omitted` : ''
      ]
        .filter(Boolean)
        .join('; ')
    )
    if (y - 20 < margin) {
      page = doc.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
    }
    page.drawText(note, {
      x: margin,
      y: y - 14,
      size: 8,
      font: regular,
      color: rgb(0.4, 0.4, 0.4)
    })
  }
}

/** Native XLSX → PDF with Excel-like table grids (pdf-lib; no LibreOffice). */
export async function xlsxToPdf(sourcePath: string, outputPath: string): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(sourcePath)
  if (workbook.worksheets.length === 0) throw new Error('Workbook has no sheets')

  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  const sheets = workbook.worksheets.slice(0, 50)
  for (const sheet of sheets) {
    const matrix = sheetToMatrix(sheet)
    await appendTableSheetToPdf(doc, sheet.name || 'Sheet', matrix, regular, bold)
  }

  if (workbook.worksheets.length > 50) {
    const page = doc.addPage([595.28, 841.89])
    page.drawText(
      sanitizePdfText(
        `… ${workbook.worksheets.length - 50} more sheet(s) omitted`
      ),
      {
        x: 50,
        y: 780,
        size: 11,
        font: regular,
        color: rgb(0.3, 0.3, 0.3)
      }
    )
  }

  const bytes = await doc.save()
  writeFileSync(outputPath, bytes)
}

/** Native CSV → PDF as a table grid. */
export async function csvToPdf(sourcePath: string, outputPath: string): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  await workbook.csv.readFile(sourcePath)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('CSV produced no worksheet')

  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  await appendTableSheetToPdf(
    doc,
    basename(sourcePath, extname(sourcePath)) || 'CSV',
    sheetToMatrix(sheet),
    regular,
    bold
  )
  const bytes = await doc.save()
  writeFileSync(outputPath, bytes)
}

/** Convert CSV → XLSX via exceljs-hardened. */
export async function csvToXlsx(sourcePath: string, outputPath: string): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  // csv.readFile creates a worksheet from the CSV content
  await workbook.csv.readFile(sourcePath)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('CSV produced no worksheet')
  assertSheetBounds(sheet)
  await workbook.xlsx.writeFile(outputPath)
}

/** CSV → TXT (copy with normalization). */
export function csvToTxt(sourcePath: string, outputPath: string): void {
  const text = readFileSync(sourcePath, 'utf8')
  writeFileSync(outputPath, text.replace(/\r\n/g, '\n'), 'utf8')
}

/** Plain copy/normalize text files. */
export function copyText(sourcePath: string, outputPath: string): void {
  const text = readFileSync(sourcePath, 'utf8')
  writeFileSync(outputPath, text.replace(/\r\n/g, '\n'), 'utf8')
}

/**
 * If PDF render produces multiple pages but caller wants a single output path,
 * keep the first page at the requested path and leave others alongside it.
 */
export function settleMultiPageOutputs(
  produced: string[],
  desiredPath: string
): string {
  if (produced.length === 0) {
    throw new Error('No pages rendered')
  }
  if (produced.length === 1) {
    if (produced[0] !== desiredPath) {
      renameSync(produced[0], desiredPath)
      return desiredPath
    }
    return produced[0]
  }

  // Multi-page: place first page at desired path; uniquify siblings (never overwrite).
  const dir = dirname(desiredPath)
  const base = basename(desiredPath, extname(desiredPath))
  const ext = extname(desiredPath)
  for (let i = 0; i < produced.length; i++) {
    const preferred =
      i === 0 ? desiredPath : join(dir, `${base}-page-${i + 1}${ext}`)
    const target = i === 0 ? preferred : claimOutputPath(preferred)
    try {
      if (produced[i] !== target) {
        renameSync(produced[i], target)
      }
    } finally {
      if (i > 0) releaseOutputPath(target)
    }
  }
  return desiredPath
}

export function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

export function listFiles(dir: string): string[] {
  return readdirSync(dir).map((f) => join(dir, f))
}
