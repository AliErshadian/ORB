import { EventEmitter } from 'events'
import { randomUUID } from 'crypto'
import { basename } from 'path'
import type { FormatId } from '../../shared/formats'
import type { BatchSnapshot, QueueJob } from '../../shared/jobs'
import { conversionManager } from '../conversion/manager'
import { buildOutputPath } from '../conversion/pathUtils'
import type { AnyConversionSettings, ConversionProgress, ConversionResult } from '../conversion/types'

export interface EnqueueJobInput {
  sourcePath: string
  sourceName?: string
  sourceFormat: FormatId
  outputFormat: FormatId
  outputDirectory: string
  settings?: Record<string, unknown>
}

export interface JobQueuePersistence {
  persistJob: (job: QueueJob) => void
  recordHistory: (job: QueueJob, result: ConversionResult) => void
}

/**
 * Sequential conversion job queue with pause / resume / cancel / retry.
 */
export class JobQueue extends EventEmitter {
  private jobs = new Map<string, QueueJob>()
  private order: string[] = []
  private batchId: string | null = null
  private paused = false
  private running = false
  private activeJobId: string | null = null
  private persistence: JobQueuePersistence | null = null

  setPersistence(persistence: JobQueuePersistence | null): void {
    this.persistence = persistence
  }

  getSnapshot(): BatchSnapshot {
    const jobs = this.order.map((id) => this.jobs.get(id)!).filter(Boolean)
    return {
      batchId: this.batchId,
      paused: this.paused,
      jobs,
      activeJobId: this.activeJobId,
      completed: jobs.filter((j) => j.status === 'completed').length,
      failed: jobs.filter((j) => j.status === 'failed').length,
      cancelled: jobs.filter((j) => j.status === 'cancelled').length,
      total: jobs.length
    }
  }

  enqueueBatch(inputs: EnqueueJobInput[]): BatchSnapshot {
    if (this.running || this.activeJobId) {
      throw new Error(
        'A conversion batch is already running. Cancel or wait before starting another.'
      )
    }

    const batchId = randomUUID()
    this.batchId = batchId
    this.paused = false
    this.jobs.clear()
    this.order = []
    this.activeJobId = null

    const now = new Date().toISOString()
    for (const input of inputs) {
      const id = randomUUID()
      const outputPath = buildOutputPath(
        input.sourcePath,
        input.outputFormat,
        input.outputDirectory
      )
      const job: QueueJob = {
        id,
        batchId,
        sourcePath: input.sourcePath,
        sourceName: input.sourceName ?? basename(input.sourcePath),
        sourceFormat: input.sourceFormat,
        outputFormat: input.outputFormat,
        outputPath,
        outputDirectory: input.outputDirectory,
        settings: input.settings ?? {},
        status: 'queued',
        progress: 0,
        createdAt: now,
        updatedAt: now
      }
      this.jobs.set(id, job)
      this.order.push(id)
      this.persistence?.persistJob(job)
    }

    this.emitUpdate()
    void this.pump()
    return this.getSnapshot()
  }

  pause(): BatchSnapshot {
    this.paused = true
    for (const id of this.order) {
      const job = this.jobs.get(id)
      if (job?.status === 'queued') {
        this.updateJob(id, { status: 'paused' })
      }
    }
    this.emitUpdate()
    return this.getSnapshot()
  }

  resume(): BatchSnapshot {
    this.paused = false
    for (const id of this.order) {
      const job = this.jobs.get(id)
      if (job?.status === 'paused') {
        this.updateJob(id, { status: 'queued' })
      }
    }
    this.emitUpdate()
    void this.pump()
    return this.getSnapshot()
  }

  cancel(jobId: string): BatchSnapshot {
    const job = this.jobs.get(jobId)
    if (!job) return this.getSnapshot()

    if (job.status === 'queued' || job.status === 'paused') {
      this.updateJob(jobId, {
        status: 'cancelled',
        progress: 0,
        error: 'Cancelled',
        errorCode: 'CANCELLED'
      })
    } else if (job.status === 'running') {
      conversionManager.cancel(jobId)
      // Status finalized when convert() returns
    }

    this.emitUpdate()
    void this.pump()
    return this.getSnapshot()
  }

  cancelBatch(): BatchSnapshot {
    this.paused = true
    if (this.activeJobId) {
      conversionManager.cancel(this.activeJobId)
    }
    for (const id of this.order) {
      const job = this.jobs.get(id)
      if (!job) continue
      if (job.status === 'queued' || job.status === 'paused') {
        this.updateJob(id, {
          status: 'cancelled',
          error: 'Cancelled',
          errorCode: 'CANCELLED'
        })
      }
    }
    this.emitUpdate()
    return this.getSnapshot()
  }

  retryFailed(batchId?: string): BatchSnapshot {
    const targetBatch = batchId ?? this.batchId
    for (const id of this.order) {
      const job = this.jobs.get(id)
      if (!job || job.status !== 'failed') continue
      if (targetBatch && job.batchId !== targetBatch) continue
      this.updateJob(id, {
        status: 'queued',
        progress: 0,
        error: undefined,
        errorCode: undefined,
        result: undefined,
        stage: undefined
      })
    }
    this.paused = false
    this.emitUpdate()
    void this.pump()
    return this.getSnapshot()
  }

  private async pump(): Promise<void> {
    if (this.running || this.paused) return
    this.running = true

    try {
      while (!this.paused) {
        const nextId = this.order.find((id) => this.jobs.get(id)?.status === 'queued')
        if (!nextId) break

        const job = this.jobs.get(nextId)
        if (!job) break

        this.activeJobId = nextId
        this.updateJob(nextId, { status: 'running', progress: 0.01, stage: 'starting' })
        this.emitUpdate()

        const onProgress = (progress: ConversionProgress): void => {
          if (progress.jobId !== nextId) return
          this.updateJob(nextId, {
            progress: progress.progress,
            stage: progress.stage
          })
          this.emit('job-progress', this.jobs.get(nextId))
          this.emitUpdate()
        }

        conversionManager.on('progress', onProgress)

        let result: ConversionResult
        try {
          result = await conversionManager.convert(
            {
              jobId: job.id,
              sourcePath: job.sourcePath,
              sourceFormat: job.sourceFormat,
              outputFormat: job.outputFormat,
              outputPath: job.outputPath,
              settings: job.settings as AnyConversionSettings
            },
            { emitLifecycle: false }
          )
        } finally {
          conversionManager.off('progress', onProgress)
        }

        const current = this.jobs.get(nextId)
        // If user cancelled mid-run, prefer cancelled status
        if (result.errorCode === 'CANCELLED' || current?.status === 'cancelled') {
          this.updateJob(nextId, {
            status: 'cancelled',
            error: result.error ?? 'Cancelled',
            errorCode: 'CANCELLED',
            result
          })
        } else if (result.success) {
          this.updateJob(nextId, {
            status: 'completed',
            progress: 1,
            stage: 'done',
            result,
            outputPath: result.outputPath ?? job.outputPath
          })
        } else {
          this.updateJob(nextId, {
            status: 'failed',
            error: result.error,
            errorCode: result.errorCode,
            result
          })
        }

        const finalized = this.jobs.get(nextId)!
        this.persistence?.recordHistory(finalized, result)
        this.activeJobId = null
        this.emit('job-finished', finalized)
        this.emitUpdate()
      }
    } finally {
      this.running = false
      this.activeJobId = null
      this.emitUpdate()
      this.emit('batch-idle', this.getSnapshot())
    }
  }

  private updateJob(id: string, patch: Partial<QueueJob>): void {
    const job = this.jobs.get(id)
    if (!job) return
    const next: QueueJob = {
      ...job,
      ...patch,
      updatedAt: new Date().toISOString()
    }
    this.jobs.set(id, next)
    this.persistence?.persistJob(next)
  }

  private emitUpdate(): void {
    this.emit('update', this.getSnapshot())
  }
}

export const jobQueue = new JobQueue()
