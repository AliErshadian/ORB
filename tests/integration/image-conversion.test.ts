import { describe, expect, it } from 'vitest'
import {
  readFileSync,
  unlinkSync,
  mkdtempSync,
  existsSync,
  statSync,
  copyFileSync
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import sharp from 'sharp'
import {
  imageAdapter,
  buildImageOutputPath
} from '../../src/services/conversion/adapters/imageAdapter'
import { matchSignatures } from '../../src/services/detection/signatures'

const FIX = join(__dirname, '..', 'fixtures')

describe('imageAdapter real conversion (sharp)', () => {
  it('converts PNG to WebP and produces a valid WebP file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.png')
    copyFileSync(join(FIX, 'rgba.png'), sourcePath)

    const outputPath = buildImageOutputPath(sourcePath, 'webp', dir)
    const result = await imageAdapter.convert({
      jobId: randomUUID(),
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
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('webp')

    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('converts PNG to JPEG with flattened background', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.png')
    copyFileSync(join(FIX, 'rgba.png'), sourcePath)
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

  it('converts JPEG to PNG', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.jpg')
    copyFileSync(join(FIX, 'rgb.jpg'), sourcePath)
    const outputPath = join(dir, 'sample.png')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'jpg',
      outputFormat: 'png',
      outputPath,
      settings: {
        quality: 90,
        keepAspectRatio: true,
        preserveTransparency: true,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('png')
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('preserves transparency when converting PNG to WebP', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'alpha.png')
    copyFileSync(join(FIX, 'rgba.png'), sourcePath)
    const outputPath = join(dir, 'alpha.webp')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'png',
      outputFormat: 'webp',
      outputPath,
      settings: {
        quality: 90,
        keepAspectRatio: true,
        preserveTransparency: true,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    const outBuf = readFileSync(result.outputPath!)
    const meta = await sharp(outBuf).metadata()
    expect(meta.hasAlpha).toBe(true)
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('rasterizes SVG to PNG', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'sample.svg')
    copyFileSync(join(FIX, 'sample.svg'), sourcePath)
    const outputPath = join(dir, 'sample.png')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'svg',
      outputFormat: 'png',
      outputPath,
      settings: {
        quality: 90,
        keepAspectRatio: true,
        preserveTransparency: true,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('png')
    const meta = await sharp(result.outputPath!).metadata()
    expect(meta.width).toBeGreaterThan(0)
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('processes a larger PNG without failure', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'large.png')
    copyFileSync(join(FIX, 'large.png'), sourcePath)
    const outputPath = join(dir, 'large.webp')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'png',
      outputFormat: 'webp',
      outputPath,
      settings: {
        quality: 75,
        keepAspectRatio: true,
        preserveTransparency: false,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(result.outputSize).toBeGreaterThan(0)
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 60000)

  it('strips metadata by default when stripMetadata is true', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'meta.jpg')
    // Embed EXIF orientation then convert with stripMetadata
    await sharp(join(FIX, 'rgb.jpg'))
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toFile(sourcePath)

    const outputPath = join(dir, 'stripped.jpg')
    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'jpg',
      outputFormat: 'jpg',
      outputPath,
      settings: {
        quality: 85,
        keepAspectRatio: true,
        preserveTransparency: false,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    const outBuf = readFileSync(result.outputPath!)
    const meta = await sharp(outBuf).metadata()
    expect(meta.orientation === undefined || meta.orientation === 1).toBe(true)
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('converts HEIC to JPEG', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'photo.heic')
    copyFileSync(join(FIX, 'sample.heic'), sourcePath)
    const outputPath = join(dir, 'photo.jpg')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'heic',
      outputFormat: 'jpg',
      outputPath,
      settings: {
        quality: 85,
        keepAspectRatio: true,
        preserveTransparency: false,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('jpg')
    const meta = await sharp(result.outputPath!).metadata()
    expect(meta.width).toBe(1280)
    expect(meta.height).toBe(854)
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('converts HEIC to PNG', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-img-'))
    const sourcePath = join(dir, 'photo.heic')
    copyFileSync(join(FIX, 'sample.heic'), sourcePath)
    const outputPath = join(dir, 'photo.png')

    const result = await imageAdapter.convert({
      jobId: randomUUID(),
      sourcePath,
      sourceFormat: 'heic',
      outputFormat: 'png',
      outputPath,
      settings: {
        quality: 90,
        keepAspectRatio: true,
        preserveTransparency: true,
        stripMetadata: true
      }
    })

    expect(result.success).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('png')
    unlinkSync(sourcePath)
    unlinkSync(result.outputPath!)
  }, 30000)

  it('rejects unsupported image conversions', () => {
    expect(imageAdapter.supports('png', 'docx')).toBe(false)
    expect(imageAdapter.supports('heic', 'jpg')).toBe(true)
    expect(imageAdapter.supports('heic', 'heic')).toBe(false)
  })
})
