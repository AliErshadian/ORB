import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

interface ProgressPanelProps {
  fileName: string
  progress: number
  stage: string
  onCancel: () => void
}

export function ProgressPanel({
  fileName,
  progress,
  stage,
  onCancel
}: ProgressPanelProps): JSX.Element {
  const { t } = useTranslation()
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100)

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
    >
      <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/70">
        {t('progress.title')}
      </div>
      <div className="truncate text-sm font-medium text-slate-50">{fileName}</div>
      <div className="mt-1 text-[11px] capitalize text-slate-400">{stage || '…'}</div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ ease: 'easeOut', duration: 0.25 }}
        />
      </div>
      <div className="mt-1 text-end text-[11px] text-slate-400">{pct}%</div>

      <button
        type="button"
        className="mt-2 w-full rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
        onClick={onCancel}
      >
        {t('progress.cancel')}
      </button>
    </motion.div>
  )
}
