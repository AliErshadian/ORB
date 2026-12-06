import { describe, expect, it } from 'vitest'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  statSync,
  mkdirSync
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import JSZip from 'jszip'
import { documentAdapter } from '../../src/services/conversion/adapters/documentAdapter'
import { archiveAdapter } from '../../src/services/conversion/adapters/archiveAdapter'
import { getSevenZipPath } from '../../src/services/conversion/engines/sevenZip'
import { runSevenZip } from '../../src/services/conversion/engines/sevenZip'
import { matchSignatures } from '../../src/services/detection/signatures'
import { buildOutputPath } from '../../src/services/conversion/pathUtils'
import { textToPdf, extractPdfText } from '../../src/services/conversion/engines/documentNative'

describe('documentAdapter native conversions', () => {
  it('converts TXT to PDF with a valid PDF signature', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-doc-'))
    const txtPath = join(dir, 'notes.txt')
    writeFileSync(txtPath, 'ORB Converter Phase 7\nHello document world.', 'utf8')

    const outputPath = buildOutputPath(txtPath, 'pdf', dir)
    const result = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: txtPath,
      sourceFormat: 'txt',
      outputFormat: 'pdf',
      outputPath,
      settings: { quality: 85, pageScale: 2, maxPages: 10 }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('pdf')

    unlinkSync(txtPath)
    unlinkSync(result.outputPath!)
  }, 60000)

  it('extracts text from a generated PDF', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-pdf-'))
    const pdfPath = join(dir, 'sample.pdf')
    await textToPdf('Extractable ORB PDF text content.', pdfPath)

    const outTxt = join(dir, 'sample.txt')
    const result = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: pdfPath,
      sourceFormat: 'pdf',
      outputFormat: 'txt',
      outputPath: outTxt,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })

    expect(result.success).toBe(true)
    const text = readFileSync(result.outputPath!, 'utf8')
    expect(text.toLowerCase()).toContain('orb')

    // Direct helper sanity
    const extracted = await extractPdfText(pdfPath)
    expect(extracted.toLowerCase()).toContain('orb')

    unlinkSync(pdfPath)
    unlinkSync(result.outputPath!)
  }, 60000)

  it('extracts text from a minimal DOCX', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-docx-'))
    const docxPath = join(dir, 'letter.docx')

    const zip = new JSZip()
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    )
    zip.folder('_rels')?.file(
      '.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    )
    zip.folder('word')?.file(
      'document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>Hello from DOCX for ORB</w:t></w:r></w:p></w:body>
</w:document>`
    )
    writeFileSync(docxPath, await zip.generateAsync({ type: 'nodebuffer' }))

    const outTxt = join(dir, 'letter.txt')
    const result = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: docxPath,
      sourceFormat: 'docx',
      outputFormat: 'txt',
      outputPath: outTxt,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })

    expect(result.success).toBe(true)
    expect(readFileSync(result.outputPath!, 'utf8')).toContain('Hello from DOCX')

    unlinkSync(docxPath)
    unlinkSync(result.outputPath!)
  }, 60000)

  it('converts CSV to XLSX and back to CSV', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-xls-'))
    const csvPath = join(dir, 'data.csv')
    writeFileSync(csvPath, 'name,value\norb,7\nphase,7\n', 'utf8')

    const xlsxPath = join(dir, 'data.xlsx')
    const toXlsx = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: csvPath,
      sourceFormat: 'csv',
      outputFormat: 'xlsx',
      outputPath: xlsxPath,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })
    expect(toXlsx.success).toBe(true)
    expect(statSync(toXlsx.outputPath!).size).toBeGreaterThan(50)

    const csvOut = join(dir, 'roundtrip.csv')
    const toCsv = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: toXlsx.outputPath!,
      sourceFormat: 'xlsx',
      outputFormat: 'csv',
      outputPath: csvOut,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })
    expect(toCsv.success).toBe(true)
    expect(readFileSync(toCsv.outputPath!, 'utf8')).toContain('orb')

    unlinkSync(csvPath)
    unlinkSync(toXlsx.outputPath!)
    unlinkSync(toCsv.outputPath!)
  }, 60000)

  it('converts XLSX to PDF as a table grid without LibreOffice', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-xlsx-pdf-'))
    const csvPath = join(dir, 'sheet.csv')
    writeFileSync(csvPath, 'item,qty,note\norb,3,alpha\nbeta,1,gamma\n', 'utf8')

    const xlsxPath = join(dir, 'sheet.xlsx')
    const toXlsx = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: csvPath,
      sourceFormat: 'csv',
      outputFormat: 'xlsx',
      outputPath: xlsxPath,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })
    expect(toXlsx.success).toBe(true)

    expect(documentAdapter.supports('xlsx', 'pdf')).toBe(true)

    const pdfPath = join(dir, 'sheet.pdf')
    const toPdf = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath: toXlsx.outputPath!,
      sourceFormat: 'xlsx',
      outputFormat: 'pdf',
      outputPath: pdfPath,
      settings: { quality: 85, pageScale: 2, maxPages: 5 }
    })

    expect(toPdf.success).toBe(true)
    expect(existsSync(toPdf.outputPath!)).toBe(true)
    expect(matchSignatures(readFileSync(toPdf.outputPath!))).toBe('pdf')
    expect(statSync(toPdf.outputPath!).size).toBeGreaterThan(200)

    const extracted = await extractPdfText(toPdf.outputPath!)
    expect(extracted.toLowerCase()).toContain('item')
    expect(extracted.toLowerCase()).toContain('orb')
    expect(extracted.toLowerCase()).toContain('beta')

    unlinkSync(csvPath)
    unlinkSync(toXlsx.outputPath!)
    unlinkSync(toPdf.outputPath!)
  }, 60000)
})

const has7z = Boolean(getSevenZipPath())

describe.skipIf(!has7z)('archiveAdapter real conversion', () => {
  it('converts ZIP to 7Z', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-'))
    const payloadDir = join(dir, 'payload')
    mkdirSync(payloadDir)
    writeFileSync(join(payloadDir, 'hello.txt'), 'archive payload', 'utf8')

    const zipPath = join(dir, 'bundle.zip')
    const create = await runSevenZip({
      args: ['a', '-tzip', zipPath, join(payloadDir, '*'), '-y'],
      timeoutMs: 60_000
    })
    expect(create.code).toBe(0)
    expect(existsSync(zipPath)).toBe(true)

    const out7z = join(dir, 'bundle.7z')
    const result = await archiveAdapter.convert({
      jobId: randomUUID(),
      sourcePath: zipPath,
      sourceFormat: 'zip',
      outputFormat: '7z',
      outputPath: out7z,
      settings: { compressionLevel: 5 }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('7z')
    expect(statSync(result.outputPath!).size).toBeGreaterThan(20)

    unlinkSync(zipPath)
    unlinkSync(result.outputPath!)
  }, 120000)

  it('rejects unsupported archive pairs', () => {
    expect(archiveAdapter.supports('zip', 'png')).toBe(false)
  })

  it('supports RAR as extract-only input', () => {
    expect(archiveAdapter.supports('rar', 'zip')).toBe(true)
    expect(archiveAdapter.supports('rar', '7z')).toBe(true)
    expect(archiveAdapter.supports('zip', 'rar')).toBe(false)
    expect(archiveAdapter.supports('rar', 'rar')).toBe(false)
  })

  it('converts RAR to ZIP', async () => {
    const rarPath = join(__dirname, '..', 'fixtures', 'sample.rar')
    expect(existsSync(rarPath)).toBe(true)

    const dir = mkdtempSync(join(tmpdir(), 'orb-rar-'))
    const outZip = join(dir, 'from-rar.zip')
    const result = await archiveAdapter.convert({
      jobId: randomUUID(),
      sourcePath: rarPath,
      sourceFormat: 'rar',
      outputFormat: 'zip',
      outputPath: outZip,
      settings: { compressionLevel: 5 }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('zip')
    expect(statSync(result.outputPath!).size).toBeGreaterThan(20)

    unlinkSync(result.outputPath!)
  }, 120000)
})
