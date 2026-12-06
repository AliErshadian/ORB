import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

export interface ZipResultSummary {
  outputPath: string
  sourceTotalSize: number
  outputSize: number
  fileCount: number
}

function archiveBaseName(filePath: string): string {
  const parts = filePath.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || filePath
}

interface CreateZipResultPanelProps {
  result: ZipResultSummary
  onOpenZip: () => void
  onOpenFolder: () => void
  onCreateAnother: () => void
  onDone: () => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export function CreateZipResultPanel({
  result,
  onOpenZip,
  onOpenFolder,
  onCreateAnother,
  onDone
}: CreateZipResultPanelProps): JSX.Element {
  const { t } = useTranslation()
  const archiveName = archiveBaseName(result.outputPath)
  const saved = result.sourceTotalSize - result.outputSize
  const larger = result.outputSize > result.sourceTotalSize
  const pct =
    result.sourceTotalSize > 0 ? (saved / result.sourceTotalSize) * 100 : null

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 rounded-2xl border border-amber-400/20 bg-slate-950/90 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
    >
      <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300/80">
        {t('zip.resultTitle')}
      </div>
      <div className="truncate text-sm font-medium text-slate-50">{archiveName}</div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('zip.originalSize')}</div>
          <div className="text-slate-200">{formatBytes(result.sourceTotalSize)}</div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('zip.archiveSize')}</div>
          <div className="text-slate-200">{formatBytes(result.outputSize)}</div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('zip.reduction')}</div>
          <div className={!larger && saved > 0 ? 'text-emerald-300' : 'text-amber-200'}>
            {pct == null
              ? '—'
              : larger
                ? `+${formatBytes(Math.abs(saved))} (+${Math.abs(pct).toFixed(1)}%)`
                : saved > 0
                  ? `−${formatBytes(saved)} (−${pct.toFixed(1)}%)`
                  : t('zip.noReduction')}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('zip.fileCount')}</div>
          <div className="text-slate-200">{result.fileCount}</div>
        </div>
      </div>

      <div className="mt-2 truncate text-[10px] text-slate-500" title={result.outputPath}>
        {result.outputPath}
      </div>

      {larger && (
        <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-2 text-[11px] text-amber-100">
          {t('zip.largerNote')}
        </div>
      )}

      <div className="mt-3 space-y-1.5">
        <button
          type="button"
          className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-sm font-medium text-white"
          onClick={onOpenZip}
        >
          {t('zip.openZip')}
        </button>
        <button
          type="button"
          className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
          onClick={onOpenFolder}
        >
          {t('zip.openFolder')}
        </button>
        <button
          type="button"
          className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"
          onClick={onCreateAnother}
        >
          {t('zip.createAnother')}
        </button>
        <button
          type="button"
          className="w-full px-3 py-1 text-xs text-slate-500 hover:text-slate-300"
          onClick={onDone}
        >
          {t('success.done')}
        </button>
      </div>
    </motion.div>
  )
}
