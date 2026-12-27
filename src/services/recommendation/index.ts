export {
  getCompatibleOutputs,
  isConversionSupported,
  assertValidConversion,
  categoryOf
} from './compatibility'
export { scoreCandidate, rankRecommendations } from './ranking'
export type { RankedRecommendation, RecommendationReason } from './ranking'
export { recommendForFile, recommendForFiles, recommendForBatch } from './engine'
export type { FormatRecommendation, RecommendationResult } from './engine'
