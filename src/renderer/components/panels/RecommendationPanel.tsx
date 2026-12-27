import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import {
  recommendForBatch,
  type FormatRecommendation,
  type RecommendationResult
} from '../../../services/recommendation'
import type { FormatId } from '@shared/formats'

interface RecommendationPanelProps {
  results: RecommendationResult[]
  selectedFormat: FormatId | null
  onSelect: (format: FormatId) => void
  onBack: () => void
  onClear: () => void
}

export function RecommendationPanel({
  results,
  selectedFormat,
  onSelect,
  onBack,
  onClear
}: RecommendationPanelProps): JSX.Element {
  const { t } = useTranslation()
  const primary = results[0]
  const recs = recommendForBatch(results)
  const isBatch = results.length > 1
  const formats = new Set(results.map((result) => result.source.format))
  const mixedFormats = formats.size > 1

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-violet-300/70">
            {t('recommendations.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">
            {isBatch
              ? t('actions.fileCount', { count: results.length })
              : (primary?.source.name ?? 'File')}
          </div>
          <div className="text-[11px] text-slate-400">
            {isBatch
              ? mixedFormats
                ? t('recommendations.mixedFormats')
                : t('recommendations.detectedAs', {
                    format: primary?.source.format.toUpperCase()
                  })
              : t('recommendations.detectedAs', {
                  format: primary?.source.format.toUpperCase()
                })}
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
            onClick={onBack}
          >
            {t('recommendations.back')}
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
            onClick={onClear}
          >
            {t('recommendations.clear')}
          </button>
        </div>
      </div>

      {recs.length === 0 ? (
        <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-3 text-xs text-amber-100">
          {t('recommendations.unsupported')}
        </div>
      ) : (
        <div className="space-y-1.5">
          {recs.map((rec, index) => (
            <RecommendationRow
              key={rec.format}
              rec={rec}
              rank={index + 1}
              selected={selectedFormat === rec.format}
              onSelect={() => onSelect(rec.format)}
              topLabel={t('recommendations.top')}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        disabled={!selectedFormat}
        className="mt-3 w-full rounded-xl bg-gradient-to-r from-violet-500/90 to-cyan-500/90 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-violet-500/20 transition enabled:hover:from-violet-400 enabled:hover:to-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
        onClick={() => selectedFormat && onSelect(selectedFormat)}
      >
        {selectedFormat
          ? t('recommendations.configure', { format: selectedFormat.toUpperCase() })
          : t('recommendations.selectFormat')}
      </button>
    </motion.div>
  )
}

function RecommendationRow({
  rec,
  rank,
  selected,
  onSelect,
  topLabel
}: {
  rec: FormatRecommendation
  rank: number
  selected: boolean
  onSelect: () => void
  topLabel: string
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-xl border px-2.5 py-2 text-start transition ${
        selected
          ? 'border-cyan-400/40 bg-cyan-400/10 shadow-inner'
          : 'border-white/5 bg-white/5 hover:border-white/15 hover:bg-white/8'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/10 text-[10px] text-slate-300">
            {rank}
          </span>
          <span className="text-sm font-medium text-slate-50">{rec.label}</span>
          {rec.recommended && rank <= 3 && (
            <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-violet-200">
              {topLabel}
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-500">{Math.round(rec.score)}</span>
      </div>
      <p className="mt-1 text-[11px] leading-snug text-slate-400">{rec.explanation}</p>
      {rec.tags.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {rec.tags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-slate-400"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </button>
  )
}
