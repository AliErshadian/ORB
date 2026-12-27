import { existsSync, readdirSync, statSync } from 'fs'
import { extname, isAbsolute, join, normalize } from 'path'
import { MAX_SELECTED_FILES } from '../../shared/limits'
import { collectSupportedExtensions } from '../../shared/quickConvert'

export const MAX_DROP_FILES = MAX_SELECTED_FILES
export const MAX_DROP_INPUTS = MAX_SELECTED_FILES

function safeAbsolutePath(item: unknown): string | null {
  if (typeof item !== 'string' || item.length === 0 || item.length > 4096) return null
  if (item.includes('\0')) return null
  const normalized = normalize(item)
  if (!isAbsolute(normalized)) return null
  return normalized
}

function pathKey(filePath: string): string {
  return process.platform === 'win32' ? filePath.toLowerCase() : filePath
}

/**
 * Turn a drop/picker path list into readable files.
 * Directories contribute top-level supported files only (same as Open Folder).
 * Invalid or missing entries are skipped so one bad path cannot cancel the batch.
 */
export function expandDroppedPaths(
  paths: unknown,
  maxFiles = MAX_DROP_FILES
): string[] | null {
  if (!Array.isArray(paths) || paths.length === 0 || paths.length > MAX_DROP_INPUTS) {
    return null
  }

  const allowed = new Set(collectSupportedExtensions())
  const files: string[] = []
  const seen = new Set<string>()

  const addFile = (filePath: string): void => {
    if (files.length >= maxFiles) return
    const key = pathKey(filePath)
    if (seen.has(key)) return
    seen.add(key)
    files.push(filePath)
  }

  for (const item of paths) {
    if (files.length >= maxFiles) break
    const normalized = safeAbsolutePath(item)
    if (!normalized || !existsSync(normalized)) continue

    let stats
    try {
      stats = statSync(normalized)
    } catch {
      continue
    }

    if (stats.isFile()) {
      addFile(normalized)
      continue
    }

    if (!stats.isDirectory()) continue

    let entries: string[]
    try {
      entries = readdirSync(normalized)
    } catch {
      continue
    }

    for (const name of entries) {
      if (files.length >= maxFiles) break
      const full = join(normalized, name)
      let child
      try {
        child = statSync(full)
      } catch {
        continue
      }
      if (!child.isFile()) continue
      if (!allowed.has(extname(name).toLowerCase())) continue
      addFile(full)
    }
  }

  return files.length > 0 ? files : null
}

export function mimeHintsForExpandedPaths(
  originalPaths: unknown,
  expanded: string[],
  mimeHints: unknown
): Array<string | undefined> | undefined {
  if (!Array.isArray(originalPaths) || !Array.isArray(mimeHints)) return undefined
  if (originalPaths.length !== expanded.length) return undefined

  const aligned = originalPaths.every((item, index) => {
    const normalized = safeAbsolutePath(item)
    return normalized != null && pathKey(normalized) === pathKey(expanded[index])
  })
  if (!aligned) return undefined

  return mimeHints.map((hint) => (typeof hint === 'string' ? hint : undefined))
}
