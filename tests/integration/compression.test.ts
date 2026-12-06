import { describe, expect, it } from 'vitest'
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  statSync,
  unlinkSync
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import { imageAdapter } from '../../src/services/conversion/adapters/imageAdapter'
import { documentAdapter } from '../../src/services/conversion/adapters/documentAdapter'
import { textToPdf, extractPdfText } from '../../src/services/conversion/engines/documentNative'
import { matchSignatures } from '../../src/services/detection/signatures'
import { buildCompressSettings } from '../../src/services/conversion/compression'
import { PDFDocument } from 'pdf-lib'

const FIX = join(__dirname, '..', 'fixtures')

describe('same-format compression integrity', () => {
  it('re-encodes JPEG without overwriting the source', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-c-jpg-'))
    const sourcePath = join(dir, 'photo.jpg')
    copyFileSync(join(FIX, 'rgb.jpg'), sourcePath)
    const originalSize = statSync(sourcePath).size
    const outputPath = join(dir, 'photo-out.jpg')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'jpg',
      outputFormat: 'jpg',
      outputPath,
      settings: buildCompressSettings('jpg', 'maximum')
    })

    expect(result.success).toBe(true)
    expect(existsSync(sourcePath)).toBe(true)
    expect(statSync(sourcePath).size).toBe(originalSize)
    expect(result.outputPath).toBeTruthy()
    expect(result.outputPath).not.toBe(sourcePath)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('jpg')

    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('re-encodes PNG losslessly to a new path', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-c-png-'))
    const sourcePath = join(dir, 'rgba.png')
    copyFileSync(join(FIX, 'rgba.png'), sourcePath)
    const outputPath = join(dir, 'rgba-out.png')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'png',
      outputFormat: 'png',
      outputPath,
      settings: buildCompressSettings('png', 'balanced')
    })

    expect(result.success).toBe(true)
    expect(existsSync(sourcePath)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('png')

    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('compresses PDF while preserving page count and text', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-c-pdf-'))
    const sourcePath = join(dir, 'doc.pdf')
    await textToPdf('ORB compression page one.\n\nSecond paragraph.', sourcePath)
    const before = await PDFDocument.load(readFileSync(sourcePath))
    const outputPath = join(dir, 'doc-out.pdf')

    const result = await documentAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'pdf',
      outputFormat: 'pdf',
      outputPath,
      settings: buildCompressSettings('pdf', 'balanced')
    })

    expect(result.success).toBe(true)
    expect(existsSync(sourcePath)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('pdf')

    const after = await PDFDocument.load(readFileSync(result.outputPath!))
    expect(after.getPageCount()).toBe(before.getPageCount())

    const text = await extractPdfText(result.outputPath!)
    expect(text.toLowerCase()).toContain('orb')

    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 60000)
})
