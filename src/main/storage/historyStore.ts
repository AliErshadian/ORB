import { basename } from 'path'
import { dbGetAll, dbRun } from './database'
import type { HistoryRecord, RecentFileRecord } from '../../shared/jobs'

export function insertHistory(entry: {
  id: string
  sourcePath: string
  sourceName: string
  sourceFormat: string
  outputPath?: string | null
  outputFormat?: string | null
  sourceSize?: number | null
  outputSize?: number | null
  status: string
  errorMessage?: string | null
  durationMs?: number | null
}): void {
  dbRun(
    `INSERT INTO conversion_history (
      id, source_path, source_name, source_format, output_path, output_format,
      source_size, output_size, status, error_message, duration_ms, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      entry.id,
      entry.sourcePath,
      entry.sourceName,
      entry.sourceFormat,
      entry.outputPath ?? null,
      entry.outputFormat ?? null,
      entry.sourceSize ?? null,
      entry.outputSize ?? null,
      entry.status,
      entry.errorMessage ?? null,
      entry.durationMs ?? null
    ]
  )
}

export function listHistory(limit = 100): HistoryRecord[] {
  const rows = dbGetAll<{
    id: string
    source_path: string
    source_name: string
    source_format: string
    output_path: string | null
    output_format: string | null
    source_size: number | null
    output_size: number | null
    status: string
    error_message: string | null
    duration_ms: number | null
    created_at: string
    completed_at: string | null
  }>(
    `SELECT * FROM conversion_history ORDER BY created_at DESC LIMIT ?`,
    [Math.min(Math.max(limit, 1), 500)]
  )

  return rows.map((row) => ({
    id: row.id,
    sourcePath: row.source_path,
    sourceName: row.source_name,
    sourceFormat: row.source_format,
    outputPath: row.output_path,
    outputFormat: row.output_format,
    sourceSize: row.source_size,
    outputSize: row.output_size,
    status: row.status,
    errorMessage: row.error_message,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
    completedAt: row.completed_at
  }))
}

export function clearHistory(): void {
  dbRun(`DELETE FROM conversion_history`)
}

export function deleteHistory(id: string): boolean {
  dbRun(`DELETE FROM conversion_history WHERE id = ?`, [id])
  return true
}

/**
 * After an unexpected app exit, any `running` rows are no longer active.
 * Mark them failed so history/UI do not show phantom in-flight work.
 */
export function markInterruptedJobsFailed(): number {
  const rows = dbGetAll<{ id: string }>(
    `SELECT id FROM conversion_jobs WHERE status = 'running'`
  )
  if (rows.length === 0) return 0
  dbRun(
    `UPDATE conversion_jobs
     SET status = 'failed',
         error_message = 'Interrupted by application restart',
         updated_at = datetime('now')
     WHERE status = 'running'`
  )
  return rows.length
}

export function upsertJobRow(job: {
  id: string
  batchId: string
  sourcePath: string
  sourceName: string
  sourceFormat: string
  outputFormat: string
  outputPath?: string | null
  settingsJson?: string | null
  status: string
  progress: number
  errorMessage?: string | null
}): void {
  dbRun(
    `INSERT INTO conversion_jobs (
      id, batch_id, source_path, source_name, source_format, output_format,
      output_path, settings_json, status, progress, error_message, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      status = excluded.status,
      progress = excluded.progress,
      output_path = excluded.output_path,
      error_message = excluded.error_message,
      updated_at = datetime('now')`,
    [
      job.id,
      job.batchId,
      job.sourcePath,
      job.sourceName,
      job.sourceFormat,
      job.outputFormat,
      job.outputPath ?? null,
      job.settingsJson ?? null,
      job.status,
      job.progress,
      job.errorMessage ?? null
    ]
  )
}

export function listFailedJobs(batchId?: string): Array<{
  id: string
  batchId: string
  sourcePath: string
  sourceName: string
  sourceFormat: string
  outputFormat: string
  outputPath: string | null
  settingsJson: string | null
  status: string
}> {
  const rows = batchId
    ? dbGetAll<{
        id: string
        batch_id: string
        source_path: string
        source_name: string
        source_format: string
        output_format: string
        output_path: string | null
        settings_json: string | null
        status: string
      }>(
        `SELECT * FROM conversion_jobs WHERE status = 'failed' AND batch_id = ? ORDER BY created_at ASC`,
        [batchId]
      )
    : dbGetAll<{
        id: string
        batch_id: string
        source_path: string
        source_name: string
        source_format: string
        output_format: string
        output_path: string | null
        settings_json: string | null
        status: string
      }>(
        `SELECT * FROM conversion_jobs WHERE status = 'failed' ORDER BY created_at ASC LIMIT 100`
      )

  return rows.map((row) => ({
    id: row.id,
    batchId: row.batch_id,
    sourcePath: row.source_path,
    sourceName: row.source_name,
    sourceFormat: row.source_format,
    outputFormat: row.output_format,
    outputPath: row.output_path,
    settingsJson: row.settings_json,
    status: row.status
  }))
}

export function touchRecentFile(entry: {
  path: string
  name?: string
  format?: string
  size?: number
}): void {
  dbRun(
    `INSERT INTO recent_files (path, name, format, size, last_used_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(path) DO UPDATE SET
       name = excluded.name,
       format = excluded.format,
       size = excluded.size,
       last_used_at = datetime('now')`,
    [
      entry.path,
      entry.name ?? basename(entry.path),
      entry.format ?? null,
      entry.size ?? null
    ]
  )

  // Keep only the 50 most recent
  dbRun(
    `DELETE FROM recent_files WHERE id NOT IN (
       SELECT id FROM recent_files ORDER BY last_used_at DESC LIMIT 50
     )`
  )
}

export function listRecentFiles(limit = 20): RecentFileRecord[] {
  const rows = dbGetAll<{
    id: number
    path: string
    name: string
    format: string | null
    size: number | null
    last_used_at: string
  }>(
    `SELECT * FROM recent_files ORDER BY last_used_at DESC LIMIT ?`,
    [Math.min(Math.max(limit, 1), 50)]
  )

  return rows.map((row) => ({
    id: row.id,
    path: row.path,
    name: row.name,
    format: row.format,
    size: row.size,
    lastUsedAt: row.last_used_at
  }))
}
