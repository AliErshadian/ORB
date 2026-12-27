import { describe, expect, it } from 'vitest'
import { matchSignatures, refineSignatureMatch } from '../../src/services/detection/signatures'
import { formatFromExtension, formatFromMime } from '../../src/services/detection/extensionMime'
import { detectFile } from '../../src/services/detection/detectFile'
import { writeFileSync, unlinkSync, mkdtempSync, copyFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

describe('matchSignatures', () => {
  it('detects PNG magic bytes', () => {
    const buf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0
    ])
    expect(matchSignatures(buf)).toBe('png')
  })

  it('detects JPEG magic bytes', () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    expect(matchSignatures(buf)).toBe('jpg')
  })

  it('detects PDF magic bytes', () => {
    const buf = Buffer.from('%PDF-1.7\n...', 'ascii')
    expect(matchSignatures(buf)).toBe('pdf')
  })

  it('detects RAR magic bytes', () => {
    const buf = Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00, 0xcf])
    expect(matchSignatures(buf)).toBe('rar')
  })

  it('detects FLAC magic bytes', () => {
    const buf = Buffer.from('fLaC........', 'ascii')
    expect(matchSignatures(buf)).toBe('flac')
  })

  it('returns null for unknown binary', () => {
    const buf = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05])
    expect(matchSignatures(buf)).toBeNull()
  })
})

describe('refineSignatureMatch', () => {
  it('disambiguates RIFF WEBP', () => {
    const buf = Buffer.alloc(16)
    buf.write('RIFF', 0)
    buf.writeUInt32LE(100, 4)
    buf.write('WEBP', 8)
    expect(refineSignatureMatch({ buffer: buf, matchedFormat: 'webp' })).toBe('webp')
  })

  it('disambiguates RIFF WAVE', () => {
    const buf = Buffer.alloc(16)
    buf.write('RIFF', 0)
    buf.writeUInt32LE(100, 4)
    buf.write('WAVE', 8)
    expect(refineSignatureMatch({ buffer: buf, matchedFormat: 'wav' })).toBe('wav')
  })

  it('detects ftyp avif brand', () => {
    const buf = Buffer.alloc(24)
    buf.writeUInt32BE(24, 0)
    buf.write('ftyp', 4)
    buf.write('avif', 8)
    expect(refineSignatureMatch({ buffer: buf, matchedFormat: 'avif' })).toBe('avif')
  })

  it('detects ftyp heic brand', () => {
    const buf = Buffer.alloc(24)
    buf.writeUInt32BE(24, 0)
    buf.write('ftyp', 4)
    buf.write('heic', 8)
    expect(refineSignatureMatch({ buffer: buf, matchedFormat: 'avif' })).toBe('heic')
    expect(matchSignatures(buf)).toBe('heic')
  })

  it('detects HEIF mif1 major brand with heic compatible brand', () => {
    const buf = Buffer.alloc(32)
    buf.writeUInt32BE(32, 0)
    buf.write('ftyp', 4)
    buf.write('mif1', 8)
    buf.write('mif1', 16)
    buf.write('heic', 20)
    buf.write('hevc', 24)
    expect(matchSignatures(buf)).toBe('heic')
  })

  it('does not classify AVIF as HEIC when both mif1 and avif brands are present', () => {
    const buf = Buffer.alloc(32)
    buf.writeUInt32BE(32, 0)
    buf.write('ftyp', 4)
    buf.write('avif', 8)
    buf.write('mif1', 16)
    buf.write('avif', 20)
    expect(matchSignatures(buf)).toBe('avif')
  })
})

describe('extension and mime maps', () => {
  it('maps common extensions', () => {
    expect(formatFromExtension('photo.PNG')).toBe('png')
    expect(formatFromExtension('clip.mp4')).toBe('mp4')
    expect(formatFromExtension('notes.docx')).toBe('docx')
    expect(formatFromExtension('IMG_1234.HEIC')).toBe('heic')
    expect(formatFromExtension('photo.heif')).toBe('heic')
  })

  it('maps MIME types', () => {
    expect(formatFromMime('image/png')).toBe('png')
    expect(formatFromMime('image/heic')).toBe('heic')
    expect(formatFromMime('audio/mpeg; charset=binary')).toBe('mp3')
  })
})

describe('detectFile integration', () => {
  it('detects a real HEIC fixture from signature', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-detect-'))
    const path = join(dir, 'photo.heic')
    copyFileSync(join(__dirname, '..', 'fixtures', 'sample.heic'), path)

    try {
      const result = detectFile(path)
      expect(result.format).toBe('heic')
      expect(result.category).toBe('image')
      expect(result.confidence).toBe('high')
    } finally {
      unlinkSync(path)
    }
  })

  it('trusts PNG signature over wrong extension', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-detect-'))
    const path = join(dir, 'disguised.jpg')
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00
    ])
    writeFileSync(path, png)

    try {
      const result = detectFile(path)
      expect(result.format).toBe('png')
      expect(result.extensionMismatch).toBe(true)
      expect(result.confidence).toBe('high')
      expect(result.category).toBe('image')
    } finally {
      unlinkSync(path)
    }
  })
})
