import { describe, expect, it } from 'vitest'
import {
  buildCompressSettings,
  buildCompressSettingsForFile,
  compressOutputFormat,
  compressionProducesLargerFile,
  filterCompressibleFiles,
  getCompressionCapability,
  isCompressible
} from '../../src/services/conversion/compression'
import type { FileAnalysis } from '../../src/services/detection/types'
import type { FormatId } from '../../src/shared/formats'

function fakeFile(format: FormatId, size = 1000): FileAnalysis {
  return {
    path: `C:\\tmp\\a.${format}`,
    name: `a.${format}`,
    size,
    extensionFormat: format,
    mimeFormat: format,
    signatureFormat: format,
    format,
    category: 'unknown',
    mimeType: 'application/octet-stream',
    confidence: 'high',
    extensionMismatch: false,
    warnings: [],
    analyzedAt: new Date().toISOString(),
    rawHints: {}
  }
}

describe('compression eligibility', () => {
  it('supports same-format image/audio/video/archive/pdf', () => {
    for (const format of [
      'jpg',
      'png',
      'webp',
      'avif',
      'mp3',
      'mp4',
      'zip',
      '7z',
      'pdf'
    ] as FormatId[]) {
      expect(isCompressible(format)).toBe(true)
      expect(getCompressionCapability(format).supported).toBe(true)
    }
  })

  it('rejects office, text, svg, bmp, rar, gz', () => {
    for (const format of [
      'docx',
      'xlsx',
      'pptx',
      'txt',
      'csv',
      'svg',
      'bmp',
      'heic',
      'rar',
      'gz'
    ] as FormatId[]) {
      expect(isCompressible(format)).toBe(false)
      expect(getCompressionCapability(format).supported).toBe(false)
      expect(getCompressionCapability(format).reason).toBeTruthy()
    }
  })

  it('normalizes jpeg output to jpg', () => {
    expect(compressOutputFormat('jpeg')).toBe('jpg')
    expect(isCompressible('jpeg')).toBe(true)
  })

  it('filters compressible files in a multi-file drop', () => {
    const files = [
      fakeFile('png'),
      fakeFile('docx'),
      fakeFile('mp3'),
      fakeFile('rar')
    ]
    const eligible = filterCompressibleFiles(files)
    expect(eligible.map((f) => f.format)).toEqual(['png', 'mp3'])
  })

  it('detects larger compressed outputs', () => {
    expect(compressionProducesLargerFile(100, 120)).toBe(true)
    expect(compressionProducesLargerFile(100, 100)).toBe(true)
    expect(compressionProducesLargerFile(100, 80)).toBe(false)
  })
})

describe('compression presets', () => {
  it('builds image settings with quality ladders', () => {
    const recommended = buildCompressSettings('jpg', 'recommended') as {
      quality: number
    }
    const maximum = buildCompressSettings('jpg', 'maximum') as { quality: number }
    expect(recommended.quality).toBeGreaterThan(maximum.quality)
  })

  it('keeps PNG lossless unless pngLossy override', () => {
    const lossless = buildCompressSettings('png', 'balanced') as {
      pngLossy?: boolean
    }
    expect(lossless.pngLossy).toBe(false)
    const lossy = buildCompressSettings('png', 'balanced', { pngLossy: true }) as {
      pngLossy?: boolean
    }
    expect(lossy.pngLossy).toBe(true)
  })

  it('builds archive compression levels', () => {
    const max = buildCompressSettings('zip', 'maximum') as {
      compressionLevel: number
    }
    expect(max.compressionLevel).toBe(9)
  })

  it('keeps PNG lossless mapping when a mixed batch uses JPEG quality', () => {
    const png = buildCompressSettingsForFile('png', {
      preset: 'recommended',
      quality: 82,
      pngLossy: false,
      stripMetadata: false
    }) as { quality: number; pngLossy?: boolean }
    const jpg = buildCompressSettingsForFile('jpg', {
      preset: 'recommended',
      quality: 82,
      pngLossy: false,
      stripMetadata: false
    }) as { quality: number }
    expect(png.pngLossy).toBe(false)
    expect(png.quality).toBe(40)
    expect(jpg.quality).toBe(82)
  })

  it('builds pdf settings with optional metadata strip', () => {
    const settings = buildCompressSettings('pdf', 'maximum') as {
      stripMetadata?: boolean
      quality: number
    }
    expect(settings.stripMetadata).toBe(true)
    expect(settings.quality).toBeLessThan(90)
  })
})
