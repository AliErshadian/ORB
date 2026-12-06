import { useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { ConversionResult } from '../../../services/conversion/types'
import { compressionProducesLargerFile } from '../../../services/conversion/compression'

interface CompressionResultPanelProps {
  fileName: string
  result: ConversionResult
  onOpenFile: () => void
  onOpenFolder: () => void
  onCompressAnother: () => void
  onDiscard: () => void
  onDone: () => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export function CompressionResultPanel({
  fileName,
  result,
  onOpenFile,
  onOpenFolder,
  onCompressAnother,
  onDiscard,
  onDone
}: CompressionResultPanelProps): JSX.Element {
  const { t } = useTranslation()
  const initiallyLarger = compressionProducesLargerFile(
    result.sourceSize,
    result.outputSize
  )
  const [kept, setKept] = useState(false)
  const showLargerPrompt = initiallyLarger && !kept
  const saved =
    result.outputSize != null ? result.sourceSize - result.outputSize : null
  const pct =
    saved != null && result.sourceSize > 0
      ? (saved / result.sourceSize) * 100
      : null

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 rounded-2xl border border-emerald-400/20 bg-slate-950/90 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
    >
      <div className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">
        {t('compression.resultTitle')}
      </div>
      <div className="truncate text-sm font-medium text-slate-50">{fileName}</div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.originalSize')}</div>
          <div className="text-slate-200">{formatBytes(result.sourceSize)}</div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.compressedSize')}</div>
          <div className="text-slate-200">
            {result.outputSize != null ? formatBytes(result.outputSize) : '—'}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.saved')}</div>
          <div className={saved != null && saved > 0 ? 'text-emerald-300' : 'text-slate-200'}>
            {saved == null ? '—' : formatBytes(Math.abs(saved))}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.change')}</div>
          <div className={pct != null && pct > 0 ? 'text-emerald-300' : 'text-amber-200'}>
            {pct == null ? '—' : `${pct > 0 ? '−' : '+'}${Math.abs(pct).toFixed(1)}%`}
          </div>
        </div>
      </div>

      {result.outputPath && (
        <div className="mt-2 truncate text-[10px] text-slate-500" title={result.outputPath}>
          {result.outputPath}
        </div>
      )}

      {showLargerPrompt && (
        <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-2 text-[11px] text-amber-100">
          <div className="font-medium">{t('compression.largerWarning')}</div>
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              className="flex-1 rounded-lg bg-emerald-500/25 px-2 py-1.5 text-emerald-100"
              onClick={() => setKept(true)}
            >
              {t('compression.keep')}
            </button>
            <button
              type="button"
              className="flex-1 rounded-lg bg-rose-500/20 px-2 py-1.5 text-rose-100"
              onClick={onDiscard}
            >
              {t('compression.discard')}
            </button>
          </div>
        </div>
      )}

      {!showLargerPrompt && (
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
            onClick={onCompressAnother}
          >
            {t('compression.compressAnother')}
          </button>
          <button
            type="button"
            className="w-full px-3 py-1 text-xs text-slate-500 hover:text-slate-300"
            onClick={onDone}
          >
            {t('success.done')}
          </button>
        </div>
      )}
    </motion.div>
  )
}
