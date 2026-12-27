import { describe, expect, it } from 'vitest'
import { getCompatibleOutputs, isConversionSupported } from '../../src/services/recommendation/compatibility'
import { recommendForBatch, recommendForFile, recommendForFiles } from '../../src/services/recommendation/engine'
import type { FileAnalysis } from '../../src/services/detection/types'

function analysis(partial: Partial<FileAnalysis> & Pick<FileAnalysis, 'format' | 'category'>): FileAnalysis {
  return {
    path: 'C:\\tmp\\file',
    name: 'file',
    size: 1024,
    extensionFormat: partial.format,
    mimeFormat: partial.format,
    signatureFormat: partial.format,
    mimeType: 'application/octet-stream',
    confidence: 'high',
    extensionMismatch: false,
    warnings: [],
    analyzedAt: new Date().toISOString(),
    rawHints: {},
    ...partial
  }
}

describe('compatibility graph', () => {
  it('allows PNG → WebP / AVIF / JPG', () => {
    const outs = getCompatibleOutputs('png')
    expect(outs).toEqual(expect.arrayContaining(['webp', 'avif', 'jpg', 'png']))
  })

  it('allows HEIC → JPG / PNG / WebP', () => {
    const outs = getCompatibleOutputs('heic')
    expect(outs).toEqual(expect.arrayContaining(['jpg', 'png', 'webp', 'avif']))
    expect(isConversionSupported('heic', 'heic')).toBe(false)
  })

  it('allows MP4 → WebM / MKV', () => {
    expect(isConversionSupported('mp4', 'webm')).toBe(true)
    expect(isConversionSupported('mp4', 'mkv')).toBe(true)
  })

  it('rejects invalid pairs', () => {
    expect(isConversionSupported('mp3', 'docx')).toBe(false)
    expect(isConversionSupported('unknown', 'png')).toBe(false)
  })
})

describe('recommendForFile', () => {
  it('ranks WebP / AVIF highly for PNG with alpha', () => {
    const result = recommendForFile(
      analysis({
        format: 'png',
        category: 'image',
        name: 'logo.png',
        image: { width: 800, height: 600, hasAlpha: true }
      })
    )

    expect(result.unsupported).toBe(false)
    expect(result.recommendations.length).toBeGreaterThan(0)
    expect(result.recommendations.every((r) => isConversionSupported('png', r.format))).toBe(
      true
    )
    const topFormats = result.recommendations.slice(0, 3).map((r) => r.format)
    expect(topFormats).toEqual(expect.arrayContaining(['webp']))
  })

  it('ranks JPEG highly for HEIC photos', () => {
    const result = recommendForFile(
      analysis({
        format: 'heic',
        category: 'image',
        name: 'IMG_0001.heic',
        image: { width: 4032, height: 3024, hasAlpha: false }
      })
    )
    expect(result.unsupported).toBe(false)
    expect(result.recommendations[0]?.format).toBe('jpg')
  })

  it('recommends MP3 / FLAC for WAV', () => {
    const result = recommendForFile(
      analysis({ format: 'wav', category: 'audio', name: 'track.wav', size: 20_000_000 })
    )
    const formats = result.recommendations.map((r) => r.format)
    expect(formats).toEqual(expect.arrayContaining(['mp3', 'flac', 'aac']))
    expect(result.recommendations[0].explanation.length).toBeGreaterThan(0)
  })

  it('recommends PDF for DOCX', () => {
    const result = recommendForFile(
      analysis({ format: 'docx', category: 'document', name: 'doc.docx' })
    )
    expect(result.recommendations[0].format).toBe('pdf')
  })

  it('returns unsupported for unknown formats', () => {
    const result = recommendForFile(
      analysis({ format: 'unknown', category: 'unknown', name: 'x.bin' })
    )
    expect(result.unsupported).toBe(true)
    expect(result.recommendations).toHaveLength(0)
  })
})

describe('recommendForBatch', () => {
  it('prefers formats every file in the batch can convert to', () => {
    const results = recommendForFiles([
      analysis({
        format: 'png',
        category: 'image',
        name: 'logo.png',
        path: 'C:\\tmp\\logo.png',
        image: { width: 800, height: 600, hasAlpha: true }
      }),
      analysis({
        format: 'jpg',
        category: 'image',
        name: 'photo.jpg',
        path: 'C:\\tmp\\photo.jpg',
        image: { width: 1200, height: 800, hasAlpha: false }
      })
    ])

    const batch = recommendForBatch(results)
    expect(batch.length).toBeGreaterThan(0)
    expect(batch.every((rec) => isConversionSupported('png', rec.format))).toBe(true)
    expect(batch.every((rec) => isConversionSupported('jpg', rec.format))).toBe(true)
    expect(batch.map((rec) => rec.format)).toEqual(expect.arrayContaining(['webp']))
  })
})
