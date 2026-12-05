import type { FormatId } from '../../shared/formats'
import type { QuickConvertProfile } from '../../shared/quickConvert'
import { categoryOf, isConversionSupported } from '../recommendation/compatibility'

/**
 * Prefer the newest profile whose output is still valid for the detected input.
 * Exact source-format matches rank above same-category matches.
 */
export function matchQuickConvertProfile(
  sourceFormat: FormatId,
  profiles: QuickConvertProfile[]
): QuickConvertProfile | null {
  if (sourceFormat === 'unknown' || profiles.length === 0) return null

  const sorted = [...profiles].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
  )

  const exact = sorted.find(
    (p) =>
      p.sourceFormat === sourceFormat &&
      isConversionSupported(sourceFormat, p.outputFormat)
  )
  if (exact) return exact

  const category = categoryOf(sourceFormat)
  const sameCategory = sorted.find(
    (p) =>
      p.sourceCategory === category &&
      isConversionSupported(sourceFormat, p.outputFormat)
  )
  if (sameCategory) return sameCategory

  return (
    sorted.find((p) => isConversionSupported(sourceFormat, p.outputFormat)) ?? null
  )
}
