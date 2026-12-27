import { detectFiles, analyzeFiles } from '../../services/detection'
import {
  expandDroppedPaths,
  mimeHintsForExpandedPaths
} from '../../services/detection/expandDroppedPaths'
import type { IpcResult } from '../../shared/types'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail(error: string, code?: string): IpcResult<never> {
  return { ok: false, error, code }
}

function resolveAnalyzePaths(paths: unknown): string[] | null {
  return expandDroppedPaths(paths)
}

export function handleFilesDetect(
  paths: unknown,
  mimeHints?: unknown
): IpcResult<ReturnType<typeof detectFiles>> {
  const validPaths = resolveAnalyzePaths(paths)
  if (!validPaths) {
    return fail('No readable files were dropped.', 'INVALID_PATH')
  }

  const hints = mimeHintsForExpandedPaths(paths, validPaths, mimeHints)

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
  const validPaths = resolveAnalyzePaths(paths)
  if (!validPaths) {
    return fail('No readable files were dropped.', 'INVALID_PATH')
  }

  const hints = mimeHintsForExpandedPaths(paths, validPaths, mimeHints)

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
