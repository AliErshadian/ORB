import { detectFile } from './detectFile'
import type { DetectedFile, FileAnalysis, ImageMetadata } from './types'

/**
 * Phase 3 analysis: detection + lightweight intrinsic metadata.
 * Image dimensions via header parsing (no Sharp dependency yet).
 * Rich media/document metadata arrives with engine adapters in later phases.
 */
export async function analyzeFile(
  filePath: string,
  options?: { mimeHint?: string; name?: string; size?: number }
): Promise<FileAnalysis> {
  const detected = detectFile(filePath, options)
  const analysis: FileAnalysis = {
    ...detected,
    analyzedAt: new Date().toISOString(),
    rawHints: {}
  }

  if (detected.category === 'image') {
    analysis.image = await probeImageMetadata(detected)
  }

  if (detected.format === 'svg') {
    analysis.image = {
      ...(analysis.image ?? {}),
      hasAlpha: true
    }
    analysis.rawHints.svg = true
  }

  if (detected.category === 'audio' || detected.category === 'video') {
    try {
      const { probeMedia } = await import('../conversion/ffmpeg/probe')
      analysis.media = await probeMedia(detected.path)
      if (analysis.media) {
        analysis.rawHints.ffprobe = true
      }
    } catch {
      // FFprobe optional during analysis
    }
  }

  return analysis
}

export async function analyzeFiles(
  paths: string[],
  mimeHints?: Array<string | undefined>
): Promise<FileAnalysis[]> {
  const results: FileAnalysis[] = []
  for (let i = 0; i < paths.length; i++) {
    results.push(await analyzeFile(paths[i], { mimeHint: mimeHints?.[i] }))
  }
  return results
}

async function probeImageMetadata(detected: DetectedFile): Promise<ImageMetadata | undefined> {
  try {
    if (detected.format === 'heic') {
      const sharp = (await import('sharp')).default
      const meta = await sharp(detected.path).metadata()
      return {
        width: meta.width,
        height: meta.height,
        hasAlpha: meta.hasAlpha,
        space: meta.space
      }
    }

    const { openSync, readSync, closeSync } = await import('fs')
    const fd = openSync(detected.path, 'r')
    try {
      const buf = Buffer.alloc(Math.min(detected.size, 262144))
      const bytesRead = readSync(fd, buf, 0, buf.length, 0)
      const slice = buf.subarray(0, bytesRead)

      if (detected.format === 'png') return parsePng(slice)
      if (detected.format === 'jpg' || detected.format === 'jpeg') return parseJpeg(slice)
      if (detected.format === 'gif') return parseGif(slice)
      if (detected.format === 'bmp') return parseBmp(slice)
      if (detected.format === 'webp') return parseWebp(slice)
      return undefined
    } finally {
      closeSync(fd)
    }
  } catch {
    return undefined
  }
}

function parsePng(buf: Buffer): ImageMetadata | undefined {
  if (buf.length < 24) return undefined
  // IHDR chunk starts at byte 8; width/height at 16/20
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return undefined
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  const colorType = buf[25]
  return {
    width,
    height,
    hasAlpha: colorType === 4 || colorType === 6
  }
}

function parseGif(buf: Buffer): ImageMetadata | undefined {
  if (buf.length < 10) return undefined
  return {
    width: buf.readUInt16LE(6),
    height: buf.readUInt16LE(8),
    hasAlpha: true
  }
}

function parseBmp(buf: Buffer): ImageMetadata | undefined {
  if (buf.length < 26) return undefined
  return {
    width: buf.readInt32LE(18),
    height: Math.abs(buf.readInt32LE(22)),
    hasAlpha: false
  }
}

function parseJpeg(buf: Buffer): ImageMetadata | undefined {
  let offset = 2
  while (offset < buf.length - 8) {
    if (buf[offset] !== 0xff) break
    const marker = buf[offset + 1]
    const length = buf.readUInt16BE(offset + 2)
    // SOF0 / SOF2
    if (marker === 0xc0 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
        hasAlpha: false
      }
    }
    offset += 2 + length
  }
  return undefined
}

function parseWebp(buf: Buffer): ImageMetadata | undefined {
  if (buf.length < 30 || buf.toString('ascii', 8, 12) !== 'WEBP') return undefined
  const chunk = buf.toString('ascii', 12, 16)
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + buf[24] + (buf[25] << 8) + (buf[26] << 16)
    const height = 1 + buf[27] + (buf[28] << 8) + (buf[29] << 16)
    const flags = buf[20]
    return { width, height, hasAlpha: (flags & 0x10) !== 0 }
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    // Lossy bitstream frame tag + start code then 14-bit dimensions
    const width = buf.readUInt16LE(26) & 0x3fff
    const height = buf.readUInt16LE(28) & 0x3fff
    return { width, height, hasAlpha: false }
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >> 14) & 0x3fff) + 1
    return { width, height, hasAlpha: ((bits >> 28) & 1) === 1 }
  }
  return undefined
}
