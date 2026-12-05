import { normalize, isAbsolute } from 'path'
import { existsSync, statSync } from 'fs'
import { detectFiles, analyzeFiles } from '../../services/detection'
import type { IpcResult } from '../../shared/types'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail(error: string, code?: string): IpcResult<never> {
  return { ok: false, error, code }
}

function validateFilePaths(paths: unknown): string[] | null {
  if (!Array.isArray(paths) || paths.length === 0 || paths.length > 100) {
    return null
  }

  const validated: string[] = []
  for (const item of paths) {
    if (typeof item !== 'string' || item.length === 0 || item.length > 4096) return null
    if (item.includes('\0')) return null
    const normalized = normalize(item)
    if (!isAbsolute(normalized)) return null
    if (!existsSync(normalized)) return null
    try {
      if (!statSync(normalized).isFile()) return null
    } catch {
      return null
    }
    validated.push(normalized)
  }
  return validated
}

export function handleFilesDetect(
  paths: unknown,
  mimeHints?: unknown
): IpcResult<ReturnType<typeof detectFiles>> {
  const validPaths = validateFilePaths(paths)
  if (!validPaths) {
    return fail('Invalid file path list', 'INVALID_PATH')
  }

  const hints = Array.isArray(mimeHints)
    ? mimeHints.map((h) => (typeof h === 'string' ? h : undefined))
    : undefined

  try {
    return ok(detectFiles(validPaths, hints))
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : 'Detection failed',
      'DETECT_FAILED'
    )
  }
}

export async function handleFilesAnalyze(
  paths: unknown,
  mimeHints?: unknown
): Promise<IpcResult<Awaited<ReturnType<typeof analyzeFiles>>>> {
  const validPaths = validateFilePaths(paths)
  if (!validPaths) {
    return fail('Invalid file path list', 'INVALID_PATH')
  }

  const hints = Array.isArray(mimeHints)
    ? mimeHints.map((h) => (typeof h === 'string' ? h : undefined))
    : undefined

  try {
    const results = await analyzeFiles(validPaths, hints)
    return ok(results)
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : 'Analysis failed',
      'ANALYZE_FAILED'
    )
  }
}
