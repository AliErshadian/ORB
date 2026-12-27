export { detectFile, detectFiles } from './detectFile'
export { analyzeFile, analyzeFiles } from './analyzeFile'
export {
  expandDroppedPaths,
  mimeHintsForExpandedPaths,
  MAX_DROP_FILES,
  MAX_DROP_INPUTS
} from './expandDroppedPaths'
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
