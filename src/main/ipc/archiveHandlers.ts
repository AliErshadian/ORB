import { randomUUID } from 'crypto'
import { basename, dirname, isAbsolute, join, normalize } from 'path'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  accessSync,
  constants,
  realpathSync,
  statSync
} from 'fs'
import { BrowserWindow } from 'electron'
import { getOrbWindow } from '../window/orbWindow'
import { IpcChannels } from '../../shared/ipc'
import type { IpcResult } from '../../shared/types'
import {
  createZipArchive,
  directoryByteSize,
  sanitizeArchiveFileName,
  type ZipCompressionLevel,
  type ZipCreateResult,
  type ZipSourceItem
} from '../../services/conversion/zipCreate'
import { insertHistory, touchRecentFile } from '../storage/historyStore'
import { registerDiscardableOutput } from './conversionHandlers'
import { getSettings } from '../storage/database'
import { MAX_SELECTED_FILES } from '../../shared/limits'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail(error: string, code?: string): IpcResult<never> {
  return { ok: false, error, code }
}

function broadcast(channel: string, payload: unknown): void {
  const orb = getOrbWindow()
  if (orb && !orb.isDestroyed()) {
    orb.webContents.send(channel, payload)
    return
  }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function validateOutputDirectory(dirPath: string): string | null {
  if (!dirPath || dirPath.includes('\0') || dirPath.length > 4096) return null
  const normalized = normalize(dirPath)
  if (!isAbsolute(normalized)) return null
  try {
    if (!existsSync(normalized)) mkdirSync(normalized, { recursive: true })
    accessSync(normalized, constants.W_OK)
    return normalized
  } catch {
    return null
  }
}

export interface ResolvedZipSource {
  path: string
  name: string
  isDirectory: boolean
  size: number
}

/** Resolve and validate mixed file/folder paths for ZIP creation. */
export function handleArchiveResolveSources(payload: unknown): IpcResult<ResolvedZipSource[]> {
  if (!Array.isArray(payload) || payload.length === 0 || payload.length > MAX_SELECTED_FILES) {
    return fail('Invalid source list', 'INVALID_ARGS')
  }
  const out: ResolvedZipSource[] = []
  for (const item of payload) {
    if (typeof item !== 'string' || item.length === 0 || item.length > 4096 || item.includes('\0')) {
      return fail('Invalid path in source list', 'INVALID_PATH')
    }
    const normalized = normalize(item)
    if (!isAbsolute(normalized) || !existsSync(normalized)) {
      return fail(`Missing path: ${item}`, 'INVALID_PATH')
    }
    try {
      const link = lstatSync(normalized)
      if (link.isSymbolicLink()) {
        return fail(`Symbolic links are not allowed: ${item}`, 'UNSAFE_PATH')
      }
      const real = realpathSync(normalized)
      const st = statSync(real)
      if (st.isDirectory()) {
        out.push({
          path: real,
          name: basename(real),
          isDirectory: true,
          size: directoryByteSize(real)
        })
      } else if (st.isFile()) {
        out.push({
          path: real,
          name: basename(real),
          isDirectory: false,
          size: st.size
        })
      }
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        return fail(`Permission denied: ${item}`, 'PERMISSION')
      }
      return fail(error instanceof Error ? error.message : 'Failed to resolve path', 'RESOLVE_FAILED')
    }
  }
  return ok(out)
}

const activeZipJobs = new Map<string, AbortController>()

export interface CreateZipPayload {
  sources: string[]
  outputDirectory?: string
  archiveFileName?: string
  compression?: ZipCompressionLevel
  preserveStructure?: boolean
  password?: string
}

export async function handleArchiveCreateZip(
  payload: unknown
): Promise<IpcResult<{ jobId: string; result: ZipCreateResult }>> {
  if (!payload || typeof payload !== 'object') {
    return fail('Invalid payload', 'INVALID_ARGS')
  }
  const body = payload as CreateZipPayload
  const resolved = handleArchiveResolveSources(body.sources)
  if (!resolved.ok) return resolved

  const settings = getSettings()
  const preferredDir =
    (typeof body.outputDirectory === 'string' && body.outputDirectory) ||
    settings.defaultOutputDirectory ||
    (resolved.data[0] ? dirname(resolved.data[0].path) : '')

  const outputDir = validateOutputDirectory(preferredDir)
  if (!outputDir) {
    return fail('Invalid or unwritable output directory', 'INVALID_OUTPUT')
  }

  const compression = (['store', 'fast', 'normal', 'maximum'] as const).includes(
    body.compression as ZipCompressionLevel
  )
    ? (body.compression as ZipCompressionLevel)
    : 'normal'

  const password =
    typeof body.password === 'string' && body.password.length > 0 ? body.password : undefined
  if (password && password.length > 256) {
    return fail('Password is too long', 'INVALID_ARGS')
  }

  const sources: ZipSourceItem[] = resolved.data
  const jobId = randomUUID()
  const controller = new AbortController()
  activeZipJobs.set(jobId, controller)

  broadcast(IpcChannels.CONVERSION_PROGRESS, {
    jobId,
    progress: 0,
    stage: 'starting',
    message: 'Starting ZIP creation'
  })

  try {
    const result = await createZipArchive({
      sources,
      outputDirectory: outputDir,
      archiveFileName: sanitizeArchiveFileName(body.archiveFileName ?? 'archive.zip'),
      compression,
      preserveStructure: body.preserveStructure !== false,
      password,
      signal: controller.signal,
      onProgress: (progress, stage, message) => {
        broadcast(IpcChannels.CONVERSION_PROGRESS, { jobId, progress, stage, message })
      }
    })

    if (result.success && result.outputPath) {
      registerDiscardableOutput(result.outputPath)
      try {
        insertHistory({
          id: jobId,
          sourcePath: sources[0]?.path ?? result.outputPath,
          sourceName: sources.length === 1 ? sources[0].name : `${sources.length} items`,
          sourceFormat: 'zip',
          outputPath: result.outputPath,
          outputFormat: 'zip',
          sourceSize: result.sourceTotalSize,
          outputSize: result.outputSize ?? null,
          status: 'completed',
          errorMessage: null,
          durationMs: 0
        })
        for (const src of sources.slice(0, 20)) {
          if (src.isDirectory) continue
          touchRecentFile({
            path: src.path,
            name: src.name,
            format: 'unknown',
            size: src.size
          })
        }
      } catch {
        // non-fatal
      }
      broadcast(IpcChannels.CONVERSION_COMPLETE, {
        jobId,
        success: true,
        outputPath: result.outputPath,
        sourceSize: result.sourceTotalSize,
        outputSize: result.outputSize,
        durationMs: 0
      })
    } else if (result.cancelled) {
      broadcast(IpcChannels.CONVERSION_ERROR, {
        jobId,
        success: false,
        sourceSize: result.sourceTotalSize,
        durationMs: 0,
        error: 'Cancelled',
        errorCode: 'CANCELLED'
      })
    } else {
      broadcast(IpcChannels.CONVERSION_ERROR, {
        jobId,
        success: false,
        sourceSize: result.sourceTotalSize,
        durationMs: 0,
        error: result.error,
        errorCode: result.errorCode
      })
    }

    return ok({ jobId, result })
  } finally {
    activeZipJobs.delete(jobId)
  }
}

export function handleArchiveCancelZip(jobId: unknown): IpcResult<boolean> {
  if (typeof jobId !== 'string' || !jobId) return fail('Invalid job id', 'INVALID_ARGS')
  const controller = activeZipJobs.get(jobId)
  if (!controller) return ok(false)
  controller.abort()
  return ok(true)
}

/** Default output suggestion next to first source. */
export function suggestZipOutputDir(sources: ResolvedZipSource[]): string {
  if (sources.length === 0) return ''
  return sources[0].isDirectory ? sources[0].path : dirname(sources[0].path)
}

export function joinZipOutput(dir: string, name: string): string {
  return join(dir, sanitizeArchiveFileName(name))
}
