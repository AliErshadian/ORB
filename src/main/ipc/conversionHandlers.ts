import { randomUUID } from 'crypto'
import { normalize, isAbsolute, dirname, basename, extname } from 'path'
import {
  existsSync,
  statSync,
  accessSync,
  constants,
  mkdirSync,
  unlinkSync
} from 'fs'
import { BrowserWindow } from 'electron'
import { getOrbWindow } from '../window/orbWindow'
import { IpcChannels } from '../../shared/ipc'
import type { FormatId } from '../../shared/formats'
import { FORMAT_DEFINITIONS } from '../../shared/formats'
import type { IpcResult } from '../../shared/types'
import type { BatchSnapshot, BatchStartPayload } from '../../shared/jobs'
import { MAX_SELECTED_FILES } from '../../shared/limits'
import { isConversionSupported, categoryOf } from '../../services/recommendation/compatibility'
import { conversionManager } from '../../services/conversion/manager'
import { buildOutputPath } from '../../services/conversion/pathUtils'
import { jobQueue } from '../../services/queue'
import type {
  AnyConversionSettings,
  ArchiveConversionSettings,
  AudioConversionSettings,
  ConversionResult,
  DocumentConversionSettings,
  ImageConversionSettings,
  VideoConversionSettings
} from '../../services/conversion/types'
import {
  DEFAULT_ARCHIVE_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_DOCUMENT_SETTINGS,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_VIDEO_SETTINGS
} from '../../services/conversion/types'
import { getSettings } from '../storage/database'
import {
  clearHistory,
  deleteHistory,
  insertHistory,
  listHistory,
  listRecentFiles,
  touchRecentFile,
  upsertJobRow
} from '../storage/historyStore'
import { saveQuickConvertProfile } from '../storage/quickProfileStore'
import type { HistoryRecord, RecentFileRecord, QueueJob } from '../../shared/jobs'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail(error: string, code?: string): IpcResult<never> {
  return { ok: false, error, code }
}

function validateExistingFile(filePath: unknown): string | null {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.length > 4096) {
    return null
  }
  if (filePath.includes('\0')) return null
  const normalized = normalize(filePath)
  if (!isAbsolute(normalized) || !existsSync(normalized)) return null
  try {
    if (!statSync(normalized).isFile()) return null
  } catch {
    return null
  }
  return normalized
}

function validateOutputDirectory(dirPath: string): string | null {
  if (!dirPath || dirPath.includes('\0') || dirPath.length > 4096) return null
  const normalized = normalize(dirPath)
  if (!isAbsolute(normalized)) return null
  try {
    if (!existsSync(normalized)) {
      mkdirSync(normalized, { recursive: true })
    }
    accessSync(normalized, constants.W_OK)
    return normalized
  } catch {
    return null
  }
}

export interface StartConversionPayload {
  sourcePath: string
  sourceFormat: FormatId
  outputFormat: FormatId
  outputDirectory?: string
  settings?: AnyConversionSettings
}

function broadcast(channel: string, payload: unknown): void {
  const orb = getOrbWindow()
  if (orb && !orb.isDestroyed()) {
    orb.webContents.send(channel, payload)
    return
  }
  // Fallback only if orb window handle is unavailable during early lifecycle.
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }
}

/** Outputs produced by this session that may be discarded from the UI. */
const discardableOutputs = new Set<string>()

export function registerDiscardableOutput(filePath: string | undefined): void {
  if (!filePath) return
  const normalized = normalize(filePath)
  if (isAbsolute(normalized)) discardableOutputs.add(normalized)
}

export function handleConversionDiscardOutput(payload: unknown): IpcResult<boolean> {
  if (typeof payload !== 'string' || payload.length === 0 || payload.includes('\0')) {
    return fail('Invalid path', 'INVALID_ARGS')
  }
  const normalized = normalize(payload)
  if (!isAbsolute(normalized) || !discardableOutputs.has(normalized)) {
    return fail('Output is not eligible for discard', 'FORBIDDEN')
  }
  try {
    if (existsSync(normalized) && statSync(normalized).isFile()) {
      unlinkSync(normalized)
    }
    discardableOutputs.delete(normalized)
    return ok(true)
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : 'Failed to discard output',
      'DISCARD_FAILED'
    )
  }
}

let listening = false
function ensureListeners(): void {
  if (listening) return
  listening = true

  jobQueue.setPersistence({
    persistJob: (job: QueueJob) => {
      upsertJobRow({
        id: job.id,
        batchId: job.batchId,
        sourcePath: job.sourcePath,
        sourceName: job.sourceName,
        sourceFormat: job.sourceFormat,
        outputFormat: job.outputFormat,
        outputPath: job.outputPath,
        settingsJson: JSON.stringify(job.settings),
        status: job.status,
        progress: job.progress,
        errorMessage: job.error ?? null
      })
    },
    recordHistory: (job, result) => {
      // History rows are append-only attempts; never reuse job.id (retry would collide).
      insertHistory({
        id: randomUUID(),
        sourcePath: job.sourcePath,
        sourceName: job.sourceName,
        sourceFormat: job.sourceFormat,
        outputPath: result.outputPath ?? job.outputPath,
        outputFormat: job.outputFormat,
        sourceSize: result.sourceSize,
        outputSize: result.outputSize ?? null,
        status: job.status,
        errorMessage: result.error ?? job.error ?? null,
        durationMs: result.durationMs
      })
      touchRecentFile({
        path: job.sourcePath,
        name: job.sourceName,
        format: job.sourceFormat,
        size: result.sourceSize
      })
      if (job.status === 'completed' && result.success) {
        try {
          saveQuickConvertProfile({
            sourceCategory: categoryOf(job.sourceFormat),
            sourceFormat: job.sourceFormat,
            outputFormat: job.outputFormat,
            settings: job.settings
          })
        } catch {
          // non-fatal
        }
      }
    }
  })

  const lastProgressAt = new Map<string, number>()
  conversionManager.on('progress', (progress) => {
    const now = Date.now()
    const previous = lastProgressAt.get(progress.jobId) ?? 0
    const finished = progress.progress >= 0.99
    if (!finished && now - previous < 80) return
    lastProgressAt.set(progress.jobId, now)
    if (finished) lastProgressAt.delete(progress.jobId)
    broadcast(IpcChannels.CONVERSION_PROGRESS, progress)
  })
  conversionManager.on('complete', (result) => {
    if (result.success) registerDiscardableOutput(result.outputPath)
    broadcast(IpcChannels.CONVERSION_COMPLETE, result)
  })
  conversionManager.on('error', (result) => {
    broadcast(IpcChannels.CONVERSION_ERROR, result)
  })
  jobQueue.on('update', (snapshot: BatchSnapshot) => {
    broadcast(IpcChannels.CONVERSION_QUEUE_UPDATE, snapshot)
  })
}

function resolveSettings(
  sourceFormat: FormatId,
  outputFormat: FormatId,
  partial: AnyConversionSettings | undefined,
  defaultQuality: number
): AnyConversionSettings {
  const sourceCat = categoryOf(sourceFormat)
  const outputCat = categoryOf(outputFormat)

  if (sourceCat === 'image' && outputCat === 'image') {
    return {
      ...DEFAULT_IMAGE_SETTINGS,
      quality: defaultQuality,
      ...(partial as Partial<ImageConversionSettings>)
    }
  }

  if (outputCat === 'audio') {
    return {
      ...DEFAULT_AUDIO_SETTINGS,
      ...(partial as Partial<AudioConversionSettings>)
    }
  }

  if (sourceCat === 'video' || outputCat === 'video' || sourceFormat === 'gif') {
    return {
      ...DEFAULT_VIDEO_SETTINGS,
      ...(partial as Partial<VideoConversionSettings>)
    }
  }

  if (sourceCat === 'image') {
    return {
      ...DEFAULT_IMAGE_SETTINGS,
      quality: defaultQuality,
      ...(partial as Partial<ImageConversionSettings>)
    }
  }

  if (sourceCat === 'document' || outputCat === 'document') {
    return {
      ...DEFAULT_DOCUMENT_SETTINGS,
      quality: defaultQuality,
      ...(partial as Partial<DocumentConversionSettings>)
    }
  }

  if (sourceCat === 'archive' || outputCat === 'archive') {
    return {
      ...DEFAULT_ARCHIVE_SETTINGS,
      ...(partial as Partial<ArchiveConversionSettings>)
    }
  }

  return partial ?? {}
}

function normalizeFormat(format: string): FormatId {
  return (format === 'jpeg' ? 'jpg' : format) as FormatId
}

export async function handleConversionStart(
  payload: unknown
): Promise<IpcResult<{ jobId: string; result: ConversionResult }>> {
  ensureListeners()

  if (!payload || typeof payload !== 'object') {
    return fail('Invalid conversion payload', 'INVALID_ARGS')
  }

  const body = payload as StartConversionPayload
  const sourcePath = validateExistingFile(body.sourcePath)
  if (!sourcePath) return fail('Invalid source path', 'INVALID_PATH')

  if (typeof body.sourceFormat !== 'string' || typeof body.outputFormat !== 'string') {
    return fail('Invalid formats', 'INVALID_ARGS')
  }

  const sourceFormat = normalizeFormat(body.sourceFormat)
  const outputFormat = normalizeFormat(body.outputFormat)

  if (!(sourceFormat in FORMAT_DEFINITIONS) && sourceFormat !== 'unknown') {
    return fail('Unknown source format', 'INVALID_ARGS')
  }
  if (!(outputFormat in FORMAT_DEFINITIONS) && outputFormat !== 'unknown') {
    return fail('Unknown output format', 'INVALID_ARGS')
  }

  if (!isConversionSupported(sourceFormat, outputFormat)) {
    return fail(
      `Unsupported conversion: ${sourceFormat} → ${outputFormat}`,
      'UNSUPPORTED'
    )
  }

  const settings = getSettings()
  const preferredDir =
    (typeof body.outputDirectory === 'string' && body.outputDirectory) ||
    settings.defaultOutputDirectory ||
    dirname(sourcePath)

  const outputDir = validateOutputDirectory(preferredDir)
  if (!outputDir) {
    return fail('Invalid or unwritable output directory', 'INVALID_OUTPUT')
  }

  const outputPath = buildOutputPath(sourcePath, outputFormat, outputDir)
  const jobId = randomUUID()

  const resolvedSettings = resolveSettings(
    sourceFormat,
    outputFormat,
    body.settings,
    settings.defaultQuality
  )

  const result = await conversionManager.convert({
    jobId,
    sourcePath,
    sourceFormat,
    outputFormat,
    outputPath,
    settings: resolvedSettings
  })

  try {
    insertHistory({
      id: jobId,
      sourcePath,
      sourceName: basename(sourcePath),
      sourceFormat,
      outputPath: result.outputPath ?? outputPath,
      outputFormat,
      sourceSize: result.sourceSize,
      outputSize: result.outputSize ?? null,
      status: result.success ? 'completed' : result.errorCode === 'CANCELLED' ? 'cancelled' : 'failed',
      errorMessage: result.error ?? null,
      durationMs: result.durationMs
    })
    touchRecentFile({
      path: sourcePath,
      name: basename(sourcePath),
      format: sourceFormat,
      size: result.sourceSize
    })
    if (result.success) {
      registerDiscardableOutput(result.outputPath ?? outputPath)
      saveQuickConvertProfile({
        sourceCategory: categoryOf(sourceFormat),
        sourceFormat,
        outputFormat,
        settings: resolvedSettings as Record<string, unknown>
      })
    }
  } catch {
    // non-fatal
  }

  return ok({ jobId, result })
}

export function handleConversionStartBatch(
  payload: unknown
): IpcResult<BatchSnapshot> {
  ensureListeners()

  if (!payload || typeof payload !== 'object') {
    return fail('Invalid batch payload', 'INVALID_ARGS')
  }

  const body = payload as BatchStartPayload
  if (
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    body.items.length > MAX_SELECTED_FILES
  ) {
    return fail(`Batch must contain 1–${MAX_SELECTED_FILES} items`, 'INVALID_ARGS')
  }

  const settings = getSettings()
  const jobs = []

  for (const item of body.items) {
    const sourcePath = validateExistingFile(item.sourcePath)
    if (!sourcePath) {
      return fail(`Invalid source path: ${String(item.sourcePath)}`, 'INVALID_PATH')
    }
    if (typeof item.sourceFormat !== 'string' || typeof item.outputFormat !== 'string') {
      return fail('Invalid formats in batch item', 'INVALID_ARGS')
    }

    const sourceFormat = normalizeFormat(item.sourceFormat)
    const outputFormat = normalizeFormat(item.outputFormat)

    if (!isConversionSupported(sourceFormat, outputFormat)) {
      return fail(
        `Unsupported conversion: ${sourceFormat} → ${outputFormat}`,
        'UNSUPPORTED'
      )
    }

    const preferredDir =
      (typeof body.outputDirectory === 'string' && body.outputDirectory) ||
      settings.defaultOutputDirectory ||
      dirname(sourcePath)
    const outputDir = validateOutputDirectory(preferredDir)
    if (!outputDir) {
      return fail('Invalid or unwritable output directory', 'INVALID_OUTPUT')
    }

    jobs.push({
      sourcePath,
      sourceName: item.sourceName ?? basename(sourcePath),
      sourceFormat,
      outputFormat,
      outputDirectory: outputDir,
      settings: resolveSettings(
        sourceFormat,
        outputFormat,
        item.settings,
        settings.defaultQuality
      ) as Record<string, unknown>
    })
  }

  try {
    const snapshot = jobQueue.enqueueBatch(jobs)
    return ok(snapshot)
  } catch (err) {
    return fail(
      err instanceof Error ? err.message : 'Failed to start batch',
      'BATCH_BUSY'
    )
  }
}

export function handleConversionCancel(jobId: unknown): IpcResult<boolean> {
  ensureListeners()
  if (typeof jobId !== 'string' || jobId.length === 0 || jobId.length > 80) {
    return fail('Invalid job id', 'INVALID_ARGS')
  }
  // Prefer queue cancel (covers queued + running); also hit manager for single jobs
  jobQueue.cancel(jobId)
  conversionManager.cancel(jobId)
  return ok(true)
}

export function handleConversionCancelBatch(): IpcResult<BatchSnapshot> {
  ensureListeners()
  return ok(jobQueue.cancelBatch())
}

export function handleConversionPause(): IpcResult<BatchSnapshot> {
  ensureListeners()
  return ok(jobQueue.pause())
}

export function handleConversionResume(): IpcResult<BatchSnapshot> {
  ensureListeners()
  return ok(jobQueue.resume())
}

export function handleConversionRetryFailed(
  batchId?: unknown
): IpcResult<BatchSnapshot> {
  ensureListeners()
  const id = typeof batchId === 'string' && batchId.length > 0 ? batchId : undefined
  return ok(jobQueue.retryFailed(id))
}

export function handleConversionQueueStatus(): IpcResult<BatchSnapshot> {
  ensureListeners()
  return ok(jobQueue.getSnapshot())
}

export function handleHistoryList(limit?: unknown): IpcResult<HistoryRecord[]> {
  const n = typeof limit === 'number' && limit > 0 ? limit : 100
  return ok(listHistory(n))
}

export function handleHistoryClear(): IpcResult<boolean> {
  clearHistory()
  return ok(true)
}

export function handleHistoryDelete(id: unknown): IpcResult<boolean> {
  if (typeof id !== 'string' || id.length === 0 || id.length > 80) {
    return fail('Invalid history id', 'INVALID_ARGS')
  }
  return ok(deleteHistory(id))
}

export function handleRecentList(limit?: unknown): IpcResult<RecentFileRecord[]> {
  const n = typeof limit === 'number' && limit > 0 ? limit : 20
  return ok(listRecentFiles(n))
}

export function suggestOutputName(sourcePath: string, outputFormat: FormatId): string {
  return `${basename(sourcePath, extname(sourcePath))}.${outputFormat === 'jpeg' ? 'jpg' : outputFormat}`
}
