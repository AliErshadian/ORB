import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { FileAnalysis } from '../../../services/detection/types'

interface DetectionPanelProps {
  files: FileAnalysis[]
  onClear: () => void
  onContinue: () => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function DetectionPanel({
  files,
  onClear,
  onContinue
}: DetectionPanelProps): JSX.Element {
  const { t } = useTranslation()
  const primary = files[0]

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/80 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/70">
            {t('detection.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">
            {files.length === 1
              ? primary.name
              : t('detection.files', { count: files.length })}
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
          onClick={onClear}
        >
          {t('detection.clear')}
        </button>
      </div>

      <div className="space-y-2">
        {files.map((file) => (
          <div
            key={file.path}
            className="rounded-xl border border-white/5 bg-white/5 px-2.5 py-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-100">
                  {file.name}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {file.format.toUpperCase()} · {file.category} · {formatBytes(file.size)}
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                  file.confidence === 'high'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : file.confidence === 'medium'
                      ? 'bg-cyan-500/15 text-cyan-300'
                      : file.confidence === 'low'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {file.confidence}
              </span>
            </div>

            {file.image?.width && file.image?.height && (
              <div className="mt-1 text-[11px] text-slate-400">
                {file.image.width}×{file.image.height}
                {file.image.hasAlpha ? ' · alpha' : ''}
              </div>
            )}

            {file.extensionMismatch && (
              <div className="mt-1 text-[11px] text-amber-300/90">
                {t('detection.mismatch')}
              </div>
            )}

            {file.warnings.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {file.warnings.map((warning) => (
                  <li key={warning} className="text-[10px] leading-snug text-slate-500">
                    {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-500/90 to-indigo-500/90 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-cyan-500/20 transition hover:from-cyan-400 hover:to-indigo-400"
        onClick={onContinue}
      >
        {t('detection.continue')}
      </button>
    </motion.div>
  )
}
