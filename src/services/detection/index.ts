export { detectFile, detectFiles } from './detectFile'
export { analyzeFile, analyzeFiles } from './analyzeFile'
export { matchSignatures, refineSignatureMatch, SIGNATURE_RULES } from './signatures'
export { formatFromExtension, formatFromMime, mimeForFormat } from './extensionMime'
export type {
  DetectedFile,
  DetectionConfidence,
  FileAnalysis,
  ImageMetadata,
  MediaMetadata,
  DocumentMetadata
} from './types'
