import type { FormatId } from '../../shared/formats'
import { categoryOf, isConversionSupported } from '../recommendation/compatibility'
import type { FileAnalysis } from '../detection/types'
import type {
  AnyConversionSettings,
  ArchiveConversionSettings,
  AudioConversionSettings,
  DocumentConversionSettings,
  ImageConversionSettings,
  VideoConversionSettings
} from './types'
import {
  DEFAULT_ARCHIVE_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_DOCUMENT_SETTINGS,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_VIDEO_SETTINGS
} from './types'

export type CompressionPreset = 'recommended' | 'balanced' | 'maximum'
export type CompressionMode = 'lossless' | 'lossy' | 'mixed'

export interface CompressionCapability {
  supported: boolean
  mode: CompressionMode
  reason?: string
  /** True when re-encoding may reduce perceptual quality. */
  reencodeWarning?: boolean
}

/** Formats with a real same-format compression/re-encode path. */
const COMPRESSIBLE = new Set<FormatId>([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'avif',
  'tiff',
  'gif',
  'mp3',
  'aac',
  'ogg',
  'm4a',
  'flac',
  'wav',
  'mp4',
  'mov',
  'mkv',
  'webm',
  'avi',
  'zip',
  '7z',
  'tar',
  'pdf'
])

const UNSUPPORTED_REASONS: Partial<Record<FormatId, string>> = {
  docx: 'No safe same-format optimizer for Office documents',
  xlsx: 'No safe same-format optimizer for spreadsheets',
  pptx: 'No safe same-format optimizer for presentations',
  odt: 'No safe same-format optimizer for OpenDocument text',
  csv: 'CSV is already plain text; recompression is not meaningful',
  txt: 'Plain text has no same-format compression path',
  svg: 'SVG is not re-encoded as SVG by the image engine',
  bmp: 'BMP is input-only; Sharp cannot write BMP',
  heic: 'HEIC is input-only; convert to JPG, PNG, or WebP instead',
  rar: 'RAR is extract-only; creating RAR is unsupported',
  gz: 'Single-stream GZIP recompress is not offered'
}

/** Normalize jpeg → jpg for same-format output paths. */
export function compressOutputFormat(format: FormatId): FormatId {
  return format === 'jpeg' ? 'jpg' : format
}

export function isCompressible(format: FormatId): boolean {
  if (!COMPRESSIBLE.has(format) && format !== 'jpeg') return false
  const out = compressOutputFormat(format)
  return isConversionSupported(format, out)
}

export function getCompressionCapability(format: FormatId): CompressionCapability {
  const normalized = format === 'jpeg' ? 'jpg' : format
  if (!isCompressible(format)) {
    return {
      supported: false,
      mode: 'lossy',
      reason: UNSUPPORTED_REASONS[normalized] ?? UNSUPPORTED_REASONS[format] ?? 'Compression is not supported for this format'
    }
  }

  const category = categoryOf(format)
  switch (category) {
    case 'image':
      if (normalized === 'png') {
        return { supported: true, mode: 'mixed' }
      }
      if (normalized === 'tiff' || normalized === 'gif') {
        return { supported: true, mode: 'lossless' }
      }
      return { supported: true, mode: 'lossy' }
    case 'audio':
      if (normalized === 'flac' || normalized === 'wav') {
        return {
          supported: true,
          mode: 'lossless',
          reencodeWarning: true
        }
      }
      return { supported: true, mode: 'lossy', reencodeWarning: true }
    case 'video':
      return { supported: true, mode: 'lossy', reencodeWarning: true }
    case 'archive':
      return { supported: true, mode: 'lossless' }
    case 'document':
      if (normalized === 'pdf') {
        return { supported: true, mode: 'mixed' }
      }
      return {
        supported: false,
        mode: 'lossy',
        reason: UNSUPPORTED_REASONS[normalized] ?? 'Unsupported'
      }
    default:
      return {
        supported: false,
        mode: 'lossy',
        reason: 'Unknown category'
      }
  }
}

export function filterCompressibleFiles(files: FileAnalysis[]): FileAnalysis[] {
  return files.filter((f) => isCompressible(f.format))
}

export function compressionProducesLargerFile(
  sourceSize: number,
  outputSize: number | undefined
): boolean {
  if (outputSize == null) return false
  return outputSize >= sourceSize
}

export interface CompressSettingsOverrides {
  quality?: number
  pngLossy?: boolean
  effort?: number
  stripMetadata?: boolean
  /** PDF: downsample embedded images (0 = off, else scale 0.25–1). */
  pageScale?: number
  bitrateKbps?: number
  videoBitrateKbps?: number
  audioBitrateKbps?: number
  width?: number
  height?: number
  compressionLevel?: number
}

export function buildCompressSettings(
  format: FormatId,
  preset: CompressionPreset,
  overrides: CompressSettingsOverrides = {}
): AnyConversionSettings {
  const category = categoryOf(format)
  const normalized = format === 'jpeg' ? 'jpg' : format

  if (category === 'image') {
    const qualityByPreset = { recommended: 82, balanced: 70, maximum: 55 }[preset]
    const effortByPreset = { recommended: 4, balanced: 5, maximum: 6 }[preset]
    const settings: ImageConversionSettings = {
      ...DEFAULT_IMAGE_SETTINGS,
      quality: overrides.quality ?? qualityByPreset,
      preserveTransparency: true,
      stripMetadata: overrides.stripMetadata ?? preset !== 'recommended',
      pngLossy: overrides.pngLossy ?? false,
      effort: overrides.effort ?? effortByPreset
    }
    if (normalized === 'png' && !settings.pngLossy) {
      // Lossless: map preset to zlib compressionLevel via inverted quality
      settings.quality =
        overrides.quality ??
        ({ recommended: 40, balanced: 25, maximum: 10 }[preset] as number)
    }
    return settings
  }

  if (category === 'audio') {
    const bitrateByPreset = { recommended: 160, balanced: 128, maximum: 96 }[preset]
    const settings: AudioConversionSettings = {
      ...DEFAULT_AUDIO_SETTINGS,
      bitrateKbps: overrides.bitrateKbps ?? bitrateByPreset
    }
    return settings
  }

  if (category === 'video') {
    const videoBr = { recommended: 2000, balanced: 1200, maximum: 800 }[preset]
    const audioBr = { recommended: 128, balanced: 96, maximum: 64 }[preset]
    const settings: VideoConversionSettings = {
      ...DEFAULT_VIDEO_SETTINGS,
      videoBitrateKbps: overrides.videoBitrateKbps ?? videoBr,
      audioBitrateKbps: overrides.audioBitrateKbps ?? audioBr,
      audioOnly: false
    }
    if (preset === 'maximum') {
      // Soft downscale hint — adapters treat as optional max dimension
      settings.width = overrides.width ?? 1280
    } else if (overrides.width) {
      settings.width = overrides.width
    }
    if (overrides.height) settings.height = overrides.height
    return settings
  }

  if (category === 'archive') {
    const level = { recommended: 5, balanced: 7, maximum: 9 }[preset]
    const settings: ArchiveConversionSettings = {
      ...DEFAULT_ARCHIVE_SETTINGS,
      compressionLevel: overrides.compressionLevel ?? level
    }
    return settings
  }

  if (category === 'document' && normalized === 'pdf') {
    const scale = {
      recommended: 2,
      balanced: 1.5,
      maximum: 1
    }[preset]
    const settings: DocumentConversionSettings = {
      ...DEFAULT_DOCUMENT_SETTINGS,
      quality: overrides.quality ?? ({ recommended: 85, balanced: 70, maximum: 55 }[preset] as number),
      pageScale: overrides.pageScale ?? scale,
      maxPages: 500,
      // Extended fields consumed by pdfCompress (cast via document settings bag)
      stripMetadata: overrides.stripMetadata ?? preset !== 'recommended'
    } as DocumentConversionSettings & { stripMetadata?: boolean }
    return settings
  }

  return { ...DEFAULT_IMAGE_SETTINGS }
}

export interface BatchCompressOptions {
  preset: CompressionPreset
  quality: number
  pngLossy: boolean
  stripMetadata: boolean
}

/** Build same-format compress settings for one file in a mixed batch. */
export function buildCompressSettingsForFile(
  format: FormatId,
  options: BatchCompressOptions
): AnyConversionSettings {
  const normalized = compressOutputFormat(format)
  const losslessPng = normalized === 'png' && !options.pngLossy
  return buildCompressSettings(format, options.preset, {
    quality: losslessPng ? undefined : options.quality,
    pngLossy: options.pngLossy,
    stripMetadata: options.stripMetadata
  })
}
