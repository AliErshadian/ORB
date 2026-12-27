import type { FormatId } from '../../shared/formats'

export interface SignatureRule {
  format: FormatId
  /** Offset into the file where the magic bytes begin. */
  offset: number
  /** Exact byte sequence to match. */
  bytes: number[]
  /** Optional ASCII mask string — 'x' means compare, ' ' means skip. */
  mask?: string
  /** Soft priority when multiple signatures match (higher wins). */
  priority?: number
}

/**
 * File signature / magic-byte rules.
 * Never trust extensions alone — these are the primary authority.
 */
export const SIGNATURE_RULES: SignatureRule[] = [
  // Images
  { format: 'png', offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], priority: 100 },
  { format: 'jpg', offset: 0, bytes: [0xff, 0xd8, 0xff], priority: 100 },
  { format: 'gif', offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], priority: 100 }, // GIF87a
  { format: 'gif', offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], priority: 100 }, // GIF89a
  { format: 'webp', offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], priority: 50 }, // RIFF....WEBP checked below
  { format: 'bmp', offset: 0, bytes: [0x42, 0x4d], priority: 90 },
  { format: 'tiff', offset: 0, bytes: [0x49, 0x49, 0x2a, 0x00], priority: 90 }, // little endian
  { format: 'tiff', offset: 0, bytes: [0x4d, 0x4d, 0x00, 0x2a], priority: 90 }, // big endian
  { format: 'avif', offset: 4, bytes: [0x66, 0x74, 0x79, 0x70], priority: 40 }, // ....ftyp (ISO BMFF)

  // Audio / video containers
  { format: 'wav', offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], priority: 40 },
  { format: 'avi', offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], priority: 40 },
  { format: 'flac', offset: 0, bytes: [0x66, 0x4c, 0x61, 0x43], priority: 100 },
  { format: 'ogg', offset: 0, bytes: [0x4f, 0x67, 0x67, 0x53], priority: 100 },
  { format: 'mp3', offset: 0, bytes: [0x49, 0x44, 0x33], priority: 90 }, // ID3
  { format: 'mp3', offset: 0, bytes: [0xff, 0xfb], priority: 70 },
  { format: 'mp3', offset: 0, bytes: [0xff, 0xfa], priority: 70 },
  { format: 'mp3', offset: 0, bytes: [0xff, 0xf3], priority: 70 },
  { format: 'mp3', offset: 0, bytes: [0xff, 0xf2], priority: 70 },

  // ZIP-based (docx/xlsx/pptx/odt also start with PK)
  { format: 'zip', offset: 0, bytes: [0x50, 0x4b, 0x03, 0x04], priority: 60 },
  { format: 'zip', offset: 0, bytes: [0x50, 0x4b, 0x05, 0x06], priority: 55 },
  { format: '7z', offset: 0, bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], priority: 100 },
  { format: 'gz', offset: 0, bytes: [0x1f, 0x8b], priority: 100 },
  // RAR 1.5–4.x / RAR 5 share the "Rar!" magic prefix
  { format: 'rar', offset: 0, bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07], priority: 100 },
  { format: 'pdf', offset: 0, bytes: [0x25, 0x50, 0x44, 0x46], priority: 100 }, // %PDF

  // Matroska / WebM
  { format: 'mkv', offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3], priority: 80 },
  { format: 'webm', offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3], priority: 70 }
]

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1'
])

function fourCc(buffer: Buffer, offset: number): string {
  return buffer.toString('ascii', offset, offset + 4).replace(/\0/g, ' ').trim().toLowerCase()
}

function readFtypBrands(buffer: Buffer): string[] {
  if (buffer.length < 12 || buffer.toString('ascii', 4, 8) !== 'ftyp') return []
  const brands: string[] = []
  const major = fourCc(buffer, 8)
  if (major) brands.push(major)

  const boxSize = buffer.length >= 4 ? buffer.readUInt32BE(0) : 0
  const declaredEnd = boxSize >= 16 ? boxSize : 64
  const end = Math.min(buffer.length, declaredEnd, 256)
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    const brand = fourCc(buffer, offset)
    if (brand) brands.push(brand)
  }
  return brands
}

export interface SecondaryCheckContext {
  buffer: Buffer
  matchedFormat: FormatId
}

/**
 * Disambiguate containers that share magic bytes (RIFF, ISO BMFF, ZIP, EBML).
 */
export function refineSignatureMatch(ctx: SecondaryCheckContext): FormatId {
  const { buffer, matchedFormat } = ctx

  // RIFF family: WEBP / WAVE / AVI
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46
  ) {
    const form = buffer.toString('ascii', 8, 12)
    if (form === 'WEBP') return 'webp'
    if (form === 'WAVE') return 'wav'
    if (form === 'AVI ') return 'avi'
  }

  // ISO BMFF: ftyp brands
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brands = readFtypBrands(buffer)
    const brand = brands[0] ?? ''
    const blob = brands.join(' ')

    if (brands.includes('avif') || brands.includes('avis')) return 'avif'
    if (brands.some((b) => HEIC_BRANDS.has(b))) return 'heic'
    if (blob.includes('webm')) return 'webm'
    if (brands.includes('qt') || blob.includes('havc') || brand === 'qt') {
      return 'mov'
    }
    if (
      brands.includes('m4a') ||
      blob.includes('mp4a') ||
      brand.startsWith('m4a')
    ) {
      return 'm4a'
    }
    if (
      blob.includes('isom') ||
      blob.includes('iso2') ||
      blob.includes('mp41') ||
      blob.includes('mp42') ||
      blob.includes('avc1') ||
      brand === 'mp4'
    ) {
      return 'mp4'
    }
    // Unrecognized ISO BMFF: treat as MP4 rather than the ftyp rule label (avif).
    return 'mp4'
  }

  // ZIP-based Office / ODT
  if (
    matchedFormat === 'zip' &&
    buffer.length > 30
  ) {
    const head = buffer.toString('utf8', 0, Math.min(buffer.length, 512))
    if (head.includes('word/')) return 'docx'
    if (head.includes('xl/')) return 'xlsx'
    if (head.includes('ppt/')) return 'pptx'
    if (head.includes('mimetype') && head.includes('opendocument.text')) return 'odt'
    // Deeper check: scan for [Content_Types].xml marker
    const ascii = buffer.toString('latin1', 0, Math.min(buffer.length, 4096))
    if (ascii.includes('word/')) return 'docx'
    if (ascii.includes('xl/')) return 'xlsx'
    if (ascii.includes('ppt/')) return 'pptx'
    if (ascii.includes('opendocument.text')) return 'odt'
  }

  // EBML: WebM vs Matroska — look for DocType
  if (
    (matchedFormat === 'mkv' || matchedFormat === 'webm') &&
    buffer.length > 64
  ) {
    const ascii = buffer.toString('ascii', 0, Math.min(buffer.length, 256))
    if (ascii.includes('webm')) return 'webm'
    if (ascii.includes('matroska')) return 'mkv'
  }

  return matchedFormat
}

export function matchSignatures(buffer: Buffer): FormatId | null {
  let best: { format: FormatId; priority: number } | null = null

  for (const rule of SIGNATURE_RULES) {
    if (buffer.length < rule.offset + rule.bytes.length) continue

    let matched = true
    for (let i = 0; i < rule.bytes.length; i++) {
      const maskChar = rule.mask?.[i]
      if (maskChar === ' ') continue
      if (buffer[rule.offset + i] !== rule.bytes[i]) {
        matched = false
        break
      }
    }

    if (!matched) continue
    const priority = rule.priority ?? 50
    if (!best || priority > best.priority) {
      best = { format: rule.format, priority }
    }
  }

  if (!best) return null
  return refineSignatureMatch({ buffer, matchedFormat: best.format })
}
