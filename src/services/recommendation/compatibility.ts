import type { FormatId, FormatCategory } from '../../shared/formats'
import { FORMAT_DEFINITIONS } from '../../shared/formats'

/**
 * Directed conversion compatibility graph.
 * Only technically valid edges are listed — the recommender never invents others.
 */
const COMPATIBILITY: Partial<Record<FormatId, FormatId[]>> = {
  // Images
  // BMP is accepted as input; Sharp does not encode BMP, so it is not listed as output.
  png: ['webp', 'avif', 'jpg', 'png', 'tiff', 'gif'],
  jpg: ['webp', 'avif', 'png', 'jpg', 'tiff'],
  jpeg: ['webp', 'avif', 'png', 'jpg', 'tiff'],
  webp: ['png', 'jpg', 'avif', 'webp', 'tiff'],
  avif: ['png', 'jpg', 'webp', 'avif'],
  heic: ['jpg', 'png', 'webp', 'avif', 'tiff'],
  tiff: ['png', 'jpg', 'webp', 'avif', 'tiff'],
  bmp: ['png', 'jpg', 'webp', 'tiff'],
  gif: ['png', 'webp', 'jpg', 'gif', 'mp4'],
  svg: ['png', 'jpg', 'webp', 'avif'],

  // Video
  mp4: ['webm', 'mkv', 'mp4', 'mov', 'avi', 'mp3', 'aac', 'wav'],
  mov: ['mp4', 'webm', 'mkv', 'mov', 'mp3', 'aac', 'wav'],
  mkv: ['mp4', 'webm', 'mkv', 'avi', 'mp3', 'aac', 'wav'],
  webm: ['mp4', 'mkv', 'webm', 'mp3', 'ogg', 'wav'],
  avi: ['mp4', 'mkv', 'webm', 'avi', 'mp3', 'wav'],

  // Audio
  wav: ['mp3', 'flac', 'aac', 'ogg', 'm4a', 'wav'],
  mp3: ['wav', 'flac', 'aac', 'ogg', 'm4a', 'mp3'],
  flac: ['mp3', 'wav', 'aac', 'ogg', 'm4a', 'flac'],
  aac: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'],
  ogg: ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg'],
  m4a: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'],

  // Documents
  pdf: ['png', 'jpg', 'txt', 'pdf'],
  docx: ['pdf', 'txt', 'odt', 'docx'],
  odt: ['pdf', 'txt', 'docx', 'odt'],
  txt: ['pdf', 'txt'],
  xlsx: ['csv', 'pdf', 'xlsx'],
  csv: ['xlsx', 'txt', 'csv', 'pdf'],
  pptx: ['pdf', 'png', 'pptx'],

  // Archives
  zip: ['7z', 'tar', 'zip'],
  '7z': ['zip', 'tar', '7z'],
  tar: ['zip', '7z', 'gz', 'tar'],
  gz: ['zip', 'tar', 'gz'],
  // RAR is extract-only (creation requires proprietary RAR tools)
  rar: ['zip', '7z', 'tar']
}

export function getCompatibleOutputs(input: FormatId): FormatId[] {
  if (input === 'unknown') return []
  const list = COMPATIBILITY[input] ?? []
  // Deduplicate while preserving order
  return [...new Set(list)]
}

export function isConversionSupported(input: FormatId, output: FormatId): boolean {
  if (input === 'unknown' || output === 'unknown') return false
  return getCompatibleOutputs(input).includes(output)
}

export function categoryOf(format: FormatId): FormatCategory {
  if (format === 'unknown') return 'unknown'
  return FORMAT_DEFINITIONS[format as Exclude<FormatId, 'unknown'>]?.category ?? 'unknown'
}

export function assertValidConversion(input: FormatId, output: FormatId): void {
  if (!isConversionSupported(input, output)) {
    throw new Error(
      `Unsupported conversion: ${input.toUpperCase()} → ${output.toUpperCase()}`
    )
  }
}
