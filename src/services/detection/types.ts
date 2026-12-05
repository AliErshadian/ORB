import type { FormatCategory, FormatId } from '../../shared/formats'

export type DetectionConfidence = 'high' | 'medium' | 'low' | 'none'

export interface DetectedFile {
  path: string
  name: string
  size: number
  extensionFormat: FormatId
  mimeFormat: FormatId
  signatureFormat: FormatId
  /** Authoritative format after combining signals. */
  format: FormatId
  category: FormatCategory
  mimeType: string
  confidence: DetectionConfidence
  extensionMismatch: boolean
  warnings: string[]
}

export interface ImageMetadata {
  width?: number
  height?: number
  hasAlpha?: boolean
  space?: string
}

export interface MediaMetadata {
  durationSeconds?: number
  videoCodec?: string
  audioCodec?: string
  width?: number
  height?: number
  bitrate?: number
  sampleRate?: number
  channels?: number
}

export interface DocumentMetadata {
  pageCount?: number
  title?: string
  author?: string
  encrypted?: boolean
}

export interface FileAnalysis extends DetectedFile {
  analyzedAt: string
  image?: ImageMetadata
  media?: MediaMetadata
  document?: DocumentMetadata
  rawHints: Record<string, unknown>
}
