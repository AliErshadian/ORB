import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { FileAnalysis } from '../../../services/detection/types'
import {
  filterCompressibleFiles,
  getCompressionCapability
} from '../../../services/conversion/compression'

interface ActionSelectionPanelProps {
  files: FileAnalysis[]
  onConvert: () => void
  onCompress: () => void
  onCreateZip: () => void
  onCancel: () => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function ActionSelectionPanel({
  files,
  onConvert,
  onCompress,
  onCreateZip,
  onCancel
}: ActionSelectionPanelProps): JSX.Element {
  const { t } = useTranslation()
  const compressible = filterCompressibleFiles(files)
  const compressEnabled = compressible.length > 0
  const unsupportedReason =
    !compressEnabled && files[0]
      ? getCompressionCapability(files[0].format).reason
      : undefined

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      role="dialog"
      aria-label={t('actions.title')}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/70">
            {t('actions.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">
            {files.length === 1
              ? files[0].name
              : t('actions.fileCount', { count: files.length })}
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
          onClick={onCancel}
        >
          {t('actions.cancel')}
        </button>
      </div>

      <p className="mb-2 text-[11px] text-slate-500">{t('actions.dropMore')}</p>

      <div className="mb-3 max-h-28 space-y-1.5 overflow-auto">
        {files.map((file) => (
          <div
            key={file.path}
            className="rounded-xl border border-white/5 bg-white/5 px-2.5 py-1.5"
          >
            <div className="truncate text-xs font-medium text-slate-100">{file.name}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {file.format.toUpperCase()} · {formatBytes(file.size)}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2">
        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/20 to-violet-500/15 px-3 py-3 text-start"
          onClick={onConvert}
        >
          <div className="text-sm font-semibold text-slate-50">{t('actions.convert')}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">{t('actions.convertHint')}</div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={compressEnabled ? { scale: 1.01 } : undefined}
          whileTap={compressEnabled ? { scale: 0.99 } : undefined}
          disabled={!compressEnabled}
          className={`rounded-2xl border px-3 py-3 text-start ${
            compressEnabled
              ? 'border-emerald-400/25 bg-gradient-to-br from-emerald-500/20 to-cyan-500/10'
              : 'cursor-not-allowed border-white/5 bg-white/[0.03] opacity-50'
          }`}
          onClick={() => {
            if (compressEnabled) onCompress()
          }}
        >
          <div className="text-sm font-semibold text-slate-50">{t('actions.compress')}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {compressEnabled
              ? files.length > 1
                ? t('actions.compressBatch', { count: compressible.length })
                : t('actions.compressHint')
              : unsupportedReason ?? t('actions.unsupportedCompress')}
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/20 to-orange-500/10 px-3 py-3 text-start"
          onClick={onCreateZip}
        >
          <div className="text-sm font-semibold text-slate-50">{t('actions.createZip')}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">{t('actions.createZipHint')}</div>
        </motion.button>
      </div>
    </motion.div>
  )
}
