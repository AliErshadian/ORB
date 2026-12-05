import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { RecentFileRecord } from '@shared/jobs'

interface RecentFilesPanelProps {
  onClose: () => void
  onSelect: (path: string) => void
}

export function RecentFilesPanel({
  onClose,
  onSelect
}: RecentFilesPanelProps): JSX.Element {
  const { t, i18n } = useTranslation()
  const [rows, setRows] = useState<RecentFileRecord[]>([])
  const [missing, setMissing] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [busyPath, setBusyPath] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load(): Promise<void> {
      setLoading(true)
      const result = await window.orb.recent.list(20)
      if (cancelled) return
      if (!result.ok) {
        setRows([])
        setLoading(false)
        return
      }
      setRows(result.data)
      // Probe each path individually — batch detect rejects the whole list if one is missing.
      const miss: Record<string, boolean> = {}
      await Promise.all(
        result.data.map(async (row) => {
          const detected = await window.orb.files.detect([row.path])
          if (!detected.ok || detected.data.length === 0) {
            miss[row.path] = true
          }
        })
      )
      if (!cancelled) {
        setMissing(miss)
        setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <motion.div
      className="no-drag absolute inset-x-3 bottom-3 top-16 z-40 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/88 p-3 text-slate-100 shadow-2xl backdrop-blur-xl"
      data-no-move
      dir={i18n.dir()}
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.97 }}
      role="dialog"
      aria-label={t('quickActions.recentTitle')}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-wide">
            {t('quickActions.recentTitle')}
          </h2>
          <p className="text-[10px] text-slate-400">{t('quickActions.recentHint')}</p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-white/10 px-2 py-1 text-[10px] uppercase tracking-wider text-slate-300 hover:border-cyan-300/40"
          onClick={onClose}
        >
          {t('quickActions.close')}
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {loading && (
          <p className="py-6 text-center text-xs text-slate-400">
            {t('history.loading')}
          </p>
        )}
        {!loading && rows.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-400">
            {t('quickActions.recentEmpty')}
          </p>
        )}
        {rows.map((row) => {
          const gone = missing[row.path]
          return (
            <button
              key={row.id}
              type="button"
              disabled={gone || busyPath === row.path}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/5 px-2.5 py-2 text-left hover:border-cyan-300/30 disabled:cursor-not-allowed disabled:opacity-45"
              onClick={() => {
                setBusyPath(row.path)
                onSelect(row.path)
              }}
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium">{row.name}</span>
                <span className="block truncate text-[10px] text-slate-400">
                  {gone
                    ? t('quickActions.missingFile')
                    : `${(row.format ?? '—').toUpperCase()} · ${row.lastUsedAt}`}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </motion.div>
  )
}
