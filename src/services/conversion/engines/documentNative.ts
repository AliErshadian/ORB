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
import { uniqueOutputPath } from '../pathUtils'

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

/** Convert XLSX → CSV (first sheet) via exceljs-hardened. */
export async function xlsxToCsv(sourcePath: string, outputPath: string): Promise<void> {
  assertWorkbookFileSize(sourcePath)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(sourcePath)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('Workbook has no sheets')
  assertSheetBounds(sheet)

  const lines: string[] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : []
    lines.push(
      values
        .map((cell) => {
          const text =
            cell == null
              ? ''
              : typeof cell === 'object' && cell !== null && 'text' in cell
                ? String((cell as { text: unknown }).text ?? '')
                : String(cell)
          if (/[",\n\r]/.test(text)) {
            return `"${text.replace(/"/g, '""')}"`
          }
          return text
        })
        .join(',')
    )
  })
  writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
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
    const target = i === 0 ? preferred : uniqueOutputPath(preferred)
    if (produced[i] !== target) {
      renameSync(produced[i], target)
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
