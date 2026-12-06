import type { FormatId } from '../../shared/formats'

export interface ConversionProgress {
  jobId: string
  progress: number
  stage: string
  message?: string
}

export interface ImageConversionSettings {
  quality: number
  width?: number
  height?: number
  keepAspectRatio: boolean
  preserveTransparency: boolean
  stripMetadata: boolean
  background?: string
  /** When true, PNG uses palette quantization (lossy). Default lossless zlib. */
  pngLossy?: boolean
  /** Encoder effort for WebP/AVIF (higher = slower/smaller). */
  effort?: number
}

export interface AudioConversionSettings {
  bitrateKbps: number
  sampleRate?: number
  channels?: 1 | 2
  codec?: string
}

export interface VideoConversionSettings {
  width?: number
  height?: number
  videoBitrateKbps?: number
  audioBitrateKbps?: number
  fps?: number
  videoCodec?: string
  audioCodec?: string
  /** Extract audio only into an audio container. */
  audioOnly?: boolean
}

export interface DocumentConversionSettings {
  quality: number
  pageScale: number
  maxPages: number
  /** PDF compress: strip document metadata when requested. */
  stripMetadata?: boolean
}

export interface ArchiveConversionSettings {
  compressionLevel: number
  /** Password is intentionally unsupported in Phase 7 for safety simplicity. */
}

export type AnyConversionSettings =
  | ImageConversionSettings
  | AudioConversionSettings
  | VideoConversionSettings
  | DocumentConversionSettings
  | ArchiveConversionSettings
  | Record<string, unknown>

export interface ConversionRequest {
  jobId: string
  sourcePath: string
  sourceFormat: FormatId
  outputFormat: FormatId
  outputPath: string
  settings: AnyConversionSettings
}

export interface ConversionResult {
  jobId: string
  success: boolean
  outputPath?: string
  sourceSize: number
  outputSize?: number
  durationMs: number
  error?: string
  errorCode?: string
}

export interface ConversionAdapter {
  readonly id: string
  readonly category: 'image' | 'video' | 'audio' | 'document' | 'archive'
  supports(input: FormatId, output: FormatId): boolean
  convert(
    request: ConversionRequest,
    onProgress?: (progress: ConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<ConversionResult>
}

export const DEFAULT_IMAGE_SETTINGS: ImageConversionSettings = {
  quality: 85,
  keepAspectRatio: true,
  preserveTransparency: true,
  stripMetadata: false,
  background: '#ffffff'
}

export const DEFAULT_AUDIO_SETTINGS: AudioConversionSettings = {
  bitrateKbps: 192,
  sampleRate: 44100,
  channels: 2
}

export const DEFAULT_VIDEO_SETTINGS: VideoConversionSettings = {
  videoBitrateKbps: 2500,
  audioBitrateKbps: 160,
  fps: undefined,
  audioOnly: false
}

export const DEFAULT_DOCUMENT_SETTINGS: DocumentConversionSettings = {
  quality: 85,
  pageScale: 2,
  maxPages: 50
}

export const DEFAULT_ARCHIVE_SETTINGS: ArchiveConversionSettings = {
  compressionLevel: 5
}
