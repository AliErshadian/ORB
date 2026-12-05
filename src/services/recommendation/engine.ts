import type { FormatId } from '../../shared/formats'
import { FORMAT_DEFINITIONS } from '../../shared/formats'
import type { FileAnalysis } from '../detection/types'
import { getCompatibleOutputs, isConversionSupported } from './compatibility'
import { rankRecommendations, type RankedRecommendation } from './ranking'

export interface FormatRecommendation extends RankedRecommendation {
  label: string
  explanation: string
  recommended: boolean
}

export interface RecommendationResult {
  source: FileAnalysis
  recommendations: FormatRecommendation[]
  unsupported: boolean
}

function labelFor(format: FormatId): string {
  if (format === 'unknown') return 'Unknown'
  const key = format === 'jpeg' ? 'jpg' : format
  return FORMAT_DEFINITIONS[key as Exclude<FormatId, 'unknown'>]?.label ?? format.toUpperCase()
}

/**
 * Build ranked, explained output recommendations for a detected file.
 * Never suggests unsupported conversions.
 */
export function recommendForFile(analysis: FileAnalysis): RecommendationResult {
  if (analysis.format === 'unknown' || analysis.category === 'unknown') {
    return {
      source: analysis,
      recommendations: [],
      unsupported: true
    }
  }

  const candidates = getCompatibleOutputs(analysis.format).filter((output) =>
    isConversionSupported(analysis.format, output)
  )

  const ranked = rankRecommendations(analysis, candidates)

  const recommendations: FormatRecommendation[] = ranked.map((item, index) => ({
    ...item,
    label: labelFor(item.format),
    explanation: item.reasons[0]?.message ?? `Convert to ${labelFor(item.format)}`,
    recommended: index < 3
  }))

  return {
    source: analysis,
    recommendations,
    unsupported: recommendations.length === 0
  }
}

export function recommendForFiles(analyses: FileAnalysis[]): RecommendationResult[] {
  return analyses.map(recommendForFile)
}
