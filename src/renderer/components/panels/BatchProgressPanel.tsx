import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { BatchSnapshot, QueueJob } from '../../../shared/jobs'

const VISIBLE_JOBS = 12
const STATUS_RANK: Record<QueueJob['status'], number> = {
  running: 0,
  failed: 1,
  paused: 2,
  queued: 3,
  cancelled: 4,
  completed: 5
}

interface BatchProgressPanelProps {
  snapshot: BatchSnapshot
  onPause: () => void
  onResume: () => void
  onCancelBatch: () => void
  onRetryFailed: () => void
  onDone: () => void
}

export function BatchProgressPanel({
  snapshot,
  onPause,
  onResume,
  onCancelBatch,
  onRetryFailed,
  onDone
}: BatchProgressPanelProps): JSX.Element {
  const { t } = useTranslation()
  const done =
    snapshot.total > 0 &&
    snapshot.completed + snapshot.failed + snapshot.cancelled === snapshot.total
  const overall =
    snapshot.total === 0
      ? 0
      : snapshot.jobs.reduce((sum, job) => sum + (job.status === 'completed' ? 1 : job.progress), 0) /
        snapshot.total
  const visibleJobs = useMemo(() => {
    return [...snapshot.jobs]
      .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
      .slice(0, VISIBLE_JOBS)
  }, [snapshot.jobs])
  const hiddenCount = Math.max(0, snapshot.jobs.length - visibleJobs.length)

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/70">
            {t('batch.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">
            {t('batch.done', { completed: snapshot.completed, total: snapshot.total })}
            {snapshot.failed > 0
              ? ` · ${t('batch.failed', { count: snapshot.failed })}`
              : ''}
          </div>
        </div>
        {snapshot.paused && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] uppercase text-amber-200">
            {t('batch.paused')}
          </span>
        )}
      </div>

      <div className="mb-3 h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
          animate={{ width: `${Math.round(overall * 100)}%` }}
        />
      </div>

      <div className="mb-3 max-h-40 space-y-1.5 overflow-auto">
        {visibleJobs.map((job) => (
          <div
            key={job.id}
            className="rounded-lg border border-white/5 bg-white/5 px-2 py-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate text-[11px] text-slate-200">{job.sourceName}</div>
              <span
                className={`shrink-0 text-[10px] uppercase ${
                  job.status === 'completed'
                    ? 'text-emerald-300'
                    : job.status === 'failed'
                      ? 'text-rose-300'
                      : job.status === 'running'
                        ? 'text-cyan-300'
                        : 'text-slate-500'
                }`}
              >
                {t(`batch.status.${job.status}`)}
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-cyan-400/80"
                style={{ width: `${Math.round(job.progress * 100)}%` }}
              />
            </div>
            {job.error && (
              <div className="mt-0.5 truncate text-[10px] text-rose-300/80">{job.error}</div>
            )}
          </div>
        ))}
        {hiddenCount > 0 && (
          <div className="px-1 py-1 text-center text-[10px] text-slate-400">
            {t('batch.moreJobs', { count: hiddenCount })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {!done && !snapshot.paused && (
          <button
            type="button"
            className="rounded-xl border border-white/10 px-2 py-2 text-xs text-slate-200 hover:bg-white/5"
            onClick={onPause}
          >
            {t('batch.pause')}
          </button>
        )}
        {!done && snapshot.paused && (
          <button
            type="button"
            className="rounded-xl border border-white/10 px-2 py-2 text-xs text-slate-200 hover:bg-white/5"
            onClick={onResume}
          >
            {t('batch.resume')}
          </button>
        )}
        {!done && (
          <button
            type="button"
            className="rounded-xl border border-rose-400/20 px-2 py-2 text-xs text-rose-200 hover:bg-rose-500/10"
            onClick={onCancelBatch}
          >
            {t('batch.cancelAll')}
          </button>
        )}
        {done && snapshot.failed > 0 && (
          <button
            type="button"
            className="rounded-xl border border-white/10 px-2 py-2 text-xs text-slate-200 hover:bg-white/5"
            onClick={onRetryFailed}
          >
            {t('batch.retryFailed')}
          </button>
        )}
        {done && (
          <button
            type="button"
            className="col-span-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-2 py-2 text-xs font-medium text-white"
            onClick={onDone}
          >
            {t('batch.finished')}
          </button>
        )}
      </div>
    </motion.div>
  )
}
