import { randomUUID } from 'crypto'
import { dbGetAll, dbRun } from './database'
import type { FormatCategory, FormatId } from '../../shared/formats'
import type { QuickConvertProfile } from '../../shared/quickConvert'

const MAX_PROFILES = 40

export function ensureQuickProfileTable(): void {
  dbRun(`
    CREATE TABLE IF NOT EXISTS quick_convert_profiles (
      id TEXT PRIMARY KEY,
      source_category TEXT NOT NULL,
      source_format TEXT NOT NULL,
      output_format TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)
  dbRun(
    `CREATE INDEX IF NOT EXISTS idx_quick_profiles_created
     ON quick_convert_profiles(created_at DESC)`
  )
}

export function saveQuickConvertProfile(entry: {
  sourceCategory: FormatCategory
  sourceFormat: FormatId
  outputFormat: FormatId
  settings?: Record<string, unknown>
}): QuickConvertProfile {
  ensureQuickProfileTable()
  const id = randomUUID()
  const settings = entry.settings ?? {}
  dbRun(
    `INSERT INTO quick_convert_profiles (
      id, source_category, source_format, output_format, settings_json, created_at
    ) VALUES (?, ?, ?, ?, ?, datetime('now'))`,
    [
      id,
      entry.sourceCategory,
      entry.sourceFormat,
      entry.outputFormat,
      JSON.stringify(settings)
    ]
  )

  // Cap stored profiles
  dbRun(
    `DELETE FROM quick_convert_profiles WHERE id NOT IN (
       SELECT id FROM quick_convert_profiles ORDER BY created_at DESC LIMIT ?
     )`,
    [MAX_PROFILES]
  )

  return {
    id,
    sourceCategory: entry.sourceCategory,
    sourceFormat: entry.sourceFormat,
    outputFormat: entry.outputFormat,
    settings,
    createdAt: new Date().toISOString()
  }
}

export function listQuickConvertProfiles(limit = 20): QuickConvertProfile[] {
  ensureQuickProfileTable()
  const rows = dbGetAll<{
    id: string
    source_category: string
    source_format: string
    output_format: string
    settings_json: string
    created_at: string
  }>(
    `SELECT * FROM quick_convert_profiles ORDER BY created_at DESC LIMIT ?`,
    [Math.min(Math.max(limit, 1), MAX_PROFILES)]
  )

  return rows.map((row) => {
    let settings: Record<string, unknown> = {}
    try {
      settings = JSON.parse(row.settings_json) as Record<string, unknown>
    } catch {
      settings = {}
    }
    return {
      id: row.id,
      sourceCategory: row.source_category as FormatCategory,
      sourceFormat: row.source_format as FormatId,
      outputFormat: row.output_format as FormatId,
      settings,
      createdAt: row.created_at
    }
  })
}
