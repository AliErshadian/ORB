import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { ConversionResult } from '../../../services/conversion/types'

interface SuccessPanelProps {
  fileName: string
  result: ConversionResult
  onOpenFile: () => void
  onOpenFolder: () => void
  onConvertAgain: () => void
  onClear: () => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export function SuccessPanel({
  fileName,
  result,
  onOpenFile,
  onOpenFolder,
  onConvertAgain,
  onClear
}: SuccessPanelProps): JSX.Element {
  const { t } = useTranslation()
  const reduction =
    result.outputSize != null && result.sourceSize > 0
      ? ((result.sourceSize - result.outputSize) / result.sourceSize) * 100
      : null

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 rounded-2xl border border-emerald-400/20 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
    >
      <div className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">
        {t('success.title')}
      </div>
      <div className="truncate text-sm font-medium text-slate-50">{fileName}</div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('success.output')}</div>
          <div className="text-slate-200">
            {result.outputSize != null ? formatBytes(result.outputSize) : '—'}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('success.change')}</div>
          <div className={reduction != null && reduction > 0 ? 'text-emerald-300' : 'text-slate-200'}>
            {reduction == null
              ? '—'
              : `${reduction > 0 ? '−' : '+'}${Math.abs(reduction).toFixed(1)}%`}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <button
          type="button"
          className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2 text-sm font-medium text-white"
          onClick={onOpenFile}
        >
          {t('success.openFile')}
        </button>
        <button
          type="button"
          className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
          onClick={onOpenFolder}
        >
          {t('success.openFolder')}
        </button>
        <button
          type="button"
          className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
          onClick={onConvertAgain}
        >
          {t('success.convertAgain')}
        </button>
        <button
          type="button"
          className="w-full px-3 py-1 text-xs text-slate-500 hover:text-slate-300"
          onClick={onClear}
        >
          {t('success.done')}
        </button>
      </div>
    </motion.div>
  )
}
