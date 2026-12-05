import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { HistoryRecord } from '../../../shared/jobs'

interface HistoryPanelProps {
  onClose: () => void
}

function formatBytes(size: number | null): string {
  if (size == null) return '—'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export function HistoryPanel({ onClose }: HistoryPanelProps): JSX.Element {
  const { t } = useTranslation()
  const [items, setItems] = useState<HistoryRecord[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = async (): Promise<void> => {
    setLoading(true)
    const result = await window.orb.history.list(50)
    if (result.ok) setItems(result.data)
    setLoading(false)
  }

  useEffect(() => {
    void refresh()
  }, [])

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/90 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-violet-300/70">
            {t('history.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">{t('history.subtitle')}</div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
            onClick={() => void refresh()}
          >
            {t('history.refresh')}
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
            onClick={onClose}
          >
            {t('history.close')}
          </button>
        </div>
      </div>

      {loading && (
        <div className="py-6 text-center text-xs text-slate-500">{t('history.loading')}</div>
      )}

      {!loading && items.length === 0 && (
        <div className="py-6 text-center text-xs text-slate-500">{t('history.empty')}</div>
      )}

      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-white/5 bg-white/5 px-2.5 py-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-100">
                  {item.sourceName}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {item.sourceFormat.toUpperCase()}
                  {item.outputFormat ? ` → ${item.outputFormat.toUpperCase()}` : ''}
                  {' · '}
                  {formatBytes(item.outputSize ?? item.sourceSize)}
                </div>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase ${
                  item.status === 'completed'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : item.status === 'failed'
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-slate-500/20 text-slate-300'
                }`}
              >
                {item.status}
              </span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {item.outputPath && item.status === 'completed' && (
                <>
                  <button
                    type="button"
                    className="rounded-md px-1.5 py-0.5 text-[10px] text-cyan-300 hover:bg-white/5"
                    onClick={() => void window.orb.app.openPath(item.outputPath!)}
                  >
                    {t('history.open')}
                  </button>
                  <button
                    type="button"
                    className="rounded-md px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/5"
                    onClick={() => void window.orb.app.showItemInFolder(item.outputPath!)}
                  >
                    {t('history.folder')}
                  </button>
                </>
              )}
              <button
                type="button"
                className="rounded-md px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-white/5"
                onClick={async () => {
                  await window.orb.history.delete(item.id)
                  void refresh()
                }}
              >
                {t('history.delete')}
              </button>
            </div>
          </div>
        ))}
      </div>

      {items.length > 0 && (
        <button
          type="button"
          className="mt-3 w-full rounded-xl border border-rose-400/20 px-3 py-2 text-xs text-rose-200 hover:bg-rose-500/10"
          onClick={async () => {
            await window.orb.history.clear()
            void refresh()
          }}
        >
          {t('history.clear')}
        </button>
      )}
    </motion.div>
  )
}
