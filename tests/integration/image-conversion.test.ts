import { describe, expect, it } from 'vitest'
import { writeFileSync, readFileSync, unlinkSync, mkdtempSync, existsSync, statSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import { imageAdapter, buildImageOutputPath } from '../../src/services/conversion/adapters/imageAdapter'
import { matchSignatures } from '../../src/services/detection/signatures'

// Minimal 2x2 red PNG
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8DAwMDAwMDAwAAGAgAJ/Qf9bAAAAABJRU5ErkJggg=='

describe('imageAdapter real conversion', () => {
  it('converts PNG to WebP and produces a valid WebP file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.png')
    writeFileSync(sourcePath, Buffer.from(PNG_BASE64, 'base64'))

    const outputPath = buildImageOutputPath(sourcePath, 'webp', dir)
    const jobId = randomUUID()

    const result = await imageAdapter.convert({
      jobId,
      sourcePath,
      sourceFormat: 'png',
      outputFormat: 'webp',
      outputPath,
      settings: {
        quality: 80,
        keepAspectRatio: true,
        preserveTransparency: true,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(result.outputPath).toBeTruthy()
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(result.outputSize).toBeGreaterThan(0)

    const outBuf = readFileSync(result.outputPath!)
    expect(matchSignatures(outBuf)).toBe('webp')

    // cleanup
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('converts PNG to JPEG with flattened background', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.png')
    writeFileSync(sourcePath, Buffer.from(PNG_BASE64, 'base64'))
    const outputPath = join(dir, 'sample.jpg')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'png',
      outputFormat: 'jpg',
      outputPath,
      settings: {
        quality: 85,
        keepAspectRatio: true,
        preserveTransparency: false,
        stripMetadata: true,
        background: '#ffffff'
      }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(statSync(result.outputPath!).size).toBeGreaterThan(0)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('jpg')

    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('rejects unsupported image conversions', () => {
    expect(imageAdapter.supports('png', 'docx')).toBe(false)
    expect(imageAdapter.supports('mp3', 'png')).toBe(false)
  })
})
