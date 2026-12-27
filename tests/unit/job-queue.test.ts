import { describe, expect, it, vi, beforeEach } from 'vitest'
import { JobQueue } from '../../src/services/queue/jobQueue'
import type { ConversionResult } from '../../src/services/conversion/types'

vi.mock('../../src/services/conversion/manager', () => {
  const { EventEmitter } = require('events')
  const emitter = new EventEmitter()
  return {
    conversionManager: {
      on: emitter.on.bind(emitter),
      off: emitter.off.bind(emitter),
      convert: vi.fn(async ({ jobId }: { jobId: string }): Promise<ConversionResult> => ({
        jobId,
        success: true,
        outputPath: `C:\\out\\${jobId}.webp`,
        sourceSize: 1000,
        outputSize: 400,
        durationMs: 12
      })),
      cancel: vi.fn(() => true),
      cancelAll: vi.fn(() => 0),
      activeJobCount: vi.fn(() => 0)
    }
  }
})

describe('JobQueue', () => {
  let queue: JobQueue

  beforeEach(() => {
    queue = new JobQueue({ concurrency: 1 })
  })

  it('enqueues a batch and processes jobs to completion', async () => {
    const updates: number[] = []
    queue.on('update', (snap) => updates.push(snap.completed))

    const snapshot = queue.enqueueBatch([
      {
        sourcePath: 'C:\\in\\a.png',
        sourceName: 'a.png',
        sourceFormat: 'png',
        outputFormat: 'webp',
        outputDirectory: 'C:\\out'
      },
      {
        sourcePath: 'C:\\in\\b.png',
        sourceName: 'b.png',
        sourceFormat: 'png',
        outputFormat: 'webp',
        outputDirectory: 'C:\\out'
      }
    ])

    expect(snapshot.total).toBe(2)
    expect(snapshot.jobs.every((j) => j.status === 'queued' || j.status === 'running')).toBe(
      true
    )

    await new Promise<void>((resolve) => {
      queue.on('batch-idle', () => resolve())
    })

    const final = queue.getSnapshot()
    expect(final.completed).toBe(2)
    expect(final.failed).toBe(0)
    expect(final.jobs.every((j) => j.status === 'completed')).toBe(true)
    expect(updates.length).toBeGreaterThan(0)
  })

  it('pauses queued jobs and resumes them', async () => {
    // Slow convert for first job
    const { conversionManager } = await import('../../src/services/conversion/manager')
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    ;(conversionManager.convert as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async ({ jobId }: { jobId: string }) => {
        await gate
        return {
          jobId,
          success: true,
          outputPath: `C:\\out\\${jobId}.webp`,
          sourceSize: 100,
          outputSize: 50,
          durationMs: 5
        }
      }
    )
    ;(conversionManager.convert as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ jobId }: { jobId: string }) => ({
        jobId,
        success: true,
        outputPath: `C:\\out\\${jobId}.webp`,
        sourceSize: 100,
        outputSize: 50,
        durationMs: 5
      })
    )

    queue.enqueueBatch([
      {
        sourcePath: 'C:\\in\\1.png',
        sourceFormat: 'png',
        outputFormat: 'jpg',
        outputDirectory: 'C:\\out'
      },
      {
        sourcePath: 'C:\\in\\2.png',
        sourceFormat: 'png',
        outputFormat: 'jpg',
        outputDirectory: 'C:\\out'
      }
    ])

    // Let first job start
    await new Promise((r) => setTimeout(r, 20))
    const paused = queue.pause()
    expect(paused.paused).toBe(true)
    // Pause only stops starting the next job — the active conversion keeps running.
    expect(paused.jobs.some((j) => j.status === 'running')).toBe(true)
    expect(paused.jobs.some((j) => j.status === 'paused')).toBe(true)
    expect(conversionManager.cancel).not.toHaveBeenCalled()

    release()
    await new Promise((r) => setTimeout(r, 20))

    const resumed = queue.resume()
    expect(resumed.paused).toBe(false)

    await new Promise<void>((resolve) => {
      queue.on('batch-idle', () => resolve())
    })

    expect(queue.getSnapshot().completed).toBe(2)
  })

  it('cancels the whole batch', async () => {
    queue.enqueueBatch([
      {
        sourcePath: 'C:\\in\\x.png',
        sourceFormat: 'png',
        outputFormat: 'png',
        outputDirectory: 'C:\\out'
      },
      {
        sourcePath: 'C:\\in\\y.png',
        sourceFormat: 'png',
        outputFormat: 'png',
        outputDirectory: 'C:\\out'
      }
    ])

    const snap = queue.cancelBatch()
    expect(snap.jobs.every((j) => j.status === 'cancelled' || j.status === 'running')).toBe(
      true
    )
  })

  it('rejects enqueueBatch while a batch is running', async () => {
    const { conversionManager } = await import('../../src/services/conversion/manager')
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    ;(conversionManager.convert as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async ({ jobId }: { jobId: string }) => {
        await gate
        return {
          jobId,
          success: true,
          outputPath: `C:\\out\\${jobId}.webp`,
          sourceSize: 100,
          outputSize: 50,
          durationMs: 5
        }
      }
    )

    queue.enqueueBatch([
      {
        sourcePath: 'C:\\in\\busy.png',
        sourceFormat: 'png',
        outputFormat: 'webp',
        outputDirectory: 'C:\\out'
      }
    ])
    await new Promise((r) => setTimeout(r, 20))

    expect(() =>
      queue.enqueueBatch([
        {
          sourcePath: 'C:\\in\\other.png',
          sourceFormat: 'png',
          outputFormat: 'webp',
          outputDirectory: 'C:\\out'
        }
      ])
    ).toThrow(/already running/i)

    release()
    await new Promise<void>((resolve) => {
      queue.on('batch-idle', () => resolve())
    })
  })

  it('runs multiple jobs at the same time when concurrency allows', async () => {
    const { conversionManager } = await import('../../src/services/conversion/manager')
    let started = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    ;(conversionManager.convert as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ jobId }: { jobId: string }) => {
        started += 1
        await gate
        return {
          jobId,
          success: true,
          outputPath: `C:\\out\\${jobId}.webp`,
          sourceSize: 100,
          outputSize: 50,
          durationMs: 5
        }
      }
    )

    const parallel = new JobQueue({ concurrency: 2 })
    parallel.enqueueBatch([
      {
        sourcePath: 'C:\\in\\a.png',
        sourceFormat: 'png',
        outputFormat: 'webp',
        outputDirectory: 'C:\\out'
      },
      {
        sourcePath: 'C:\\in\\b.png',
        sourceFormat: 'png',
        outputFormat: 'webp',
        outputDirectory: 'C:\\out'
      }
    ])

    await new Promise((r) => setTimeout(r, 30))
    expect(started).toBe(2)
    expect(parallel.getSnapshot().jobs.filter((j) => j.status === 'running')).toHaveLength(2)

    release()
    await new Promise<void>((resolve) => {
      parallel.on('batch-idle', () => resolve())
    })
    expect(parallel.getSnapshot().completed).toBe(2)
  })
})
