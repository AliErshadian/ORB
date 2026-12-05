import initSqlJs, { Database as SqlDatabase, SqlValue } from 'sql.js'
import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import {
  AppSettings,
  DEFAULT_SETTINGS,
  WindowPosition
} from '../../shared/types'

let db: SqlDatabase | null = null
let dbPath = ''
let persistTimer: ReturnType<typeof setTimeout> | null = null

function getDbPath(): string {
  const userData = app.getPath('userData')
  if (!existsSync(userData)) {
    mkdirSync(userData, { recursive: true })
  }
  return join(userData, 'orb.db')
}

function schedulePersist(): void {
  if (!db) return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistDatabase()
  }, 250)
}

function persistDatabase(): void {
  if (!db || !dbPath) return
  const data = db.export()
  writeFileSync(dbPath, Buffer.from(data))
}

function exec(sql: string): void {
  if (!db) throw new Error('Database not initialized')
  db.run(sql)
  schedulePersist()
}

export function dbRun(sql: string, params: SqlValue[] = []): void {
  if (!db) throw new Error('Database not initialized')
  db.run(sql, params)
  schedulePersist()
}

export function dbGetAll<T extends Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = []
): T[] {
  if (!db) throw new Error('Database not initialized')
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

function run(sql: string, params: SqlValue[] = []): void {
  dbRun(sql, params)
}

function getAll<T extends Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = []
): T[] {
  return dbGetAll<T>(sql, params)
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer
}

function resolveWasmPath(): string {
  const candidates = [
    join(process.resourcesPath ?? '', 'sql-wasm.wasm'),
    join(app.getAppPath(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    join(app.getAppPath().replace('app.asar', 'app.asar.unpacked'), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    join(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    join(__dirname.replace('app.asar', 'app.asar.unpacked'), '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error(
    'sql.js wasm binary not found. Ensure sql.js is installed (node_modules/sql.js/dist/sql-wasm.wasm).'
  )
}

export async function initDatabase(): Promise<SqlDatabase> {
  if (db) return db

  dbPath = getDbPath()
  const wasmPath = resolveWasmPath()
  const wasmFile = readFileSync(wasmPath)
  // sql.js typings inherit Emscripten's Module shape; wasmBinary is valid at runtime
  const SQL = await initSqlJs({
    wasmBinary: toArrayBuffer(wasmFile)
  } as object)

  if (existsSync(dbPath)) {
    db = new SQL.Database(new Uint8Array(readFileSync(dbPath)))
  } else {
    db = new SQL.Database()
  }

  exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversion_history (
      id TEXT PRIMARY KEY,
      source_path TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_format TEXT NOT NULL,
      output_path TEXT,
      output_format TEXT,
      source_size INTEGER,
      output_size INTEGER,
      status TEXT NOT NULL,
      error_message TEXT,
      duration_ms INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS conversion_jobs (
      id TEXT PRIMARY KEY,
      batch_id TEXT,
      source_path TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_format TEXT NOT NULL,
      output_format TEXT NOT NULL,
      output_path TEXT,
      settings_json TEXT,
      status TEXT NOT NULL,
      progress REAL NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recent_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      format TEXT,
      size INTEGER,
      last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quick_convert_profiles (
      id TEXT PRIMARY KEY,
      source_category TEXT NOT NULL,
      source_format TEXT NOT NULL,
      output_format TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_history_created ON conversion_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON conversion_jobs(status);
    CREATE INDEX IF NOT EXISTS idx_recent_last_used ON recent_files(last_used_at DESC);
    CREATE INDEX IF NOT EXISTS idx_quick_profiles_created ON quick_convert_profiles(created_at DESC);
  `)

  seedDefaultSettings()
  persistDatabase()
  return db
}

function seedDefaultSettings(): void {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    run(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`, [
      key,
      JSON.stringify(value)
    ])
  }
}

export function getDatabase(): SqlDatabase {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.')
  }
  return db
}

export function closeDatabase(): void {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  if (db) {
    persistDatabase()
    db.close()
    db = null
  }
}

export function getSettings(): AppSettings {
  const rows = getAll<{ key: string; value: string }>('SELECT key, value FROM settings')
  const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS }
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value)
    } catch {
      // Keep default on corrupt value
    }
  }
  return settings as unknown as AppSettings
}

export function setSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K]
): void {
  run(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = excluded.updated_at`,
    [key, JSON.stringify(value)]
  )
}

export function setSettings(partial: Partial<AppSettings>): AppSettings {
  for (const [key, value] of Object.entries(partial)) {
    if (value !== undefined) {
      run(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`,
        [key, JSON.stringify(value)]
      )
    }
  }
  return getSettings()
}

export function resetSettings(): AppSettings {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    run(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
      [key, JSON.stringify(value)]
    )
  }
  return getSettings()
}

export function saveWindowPosition(position: WindowPosition): void {
  setSetting('windowPosition', position)
}

export function getWindowPosition(): WindowPosition | null {
  return getSettings().windowPosition
}
