import { spawn, ChildProcessWithoutNullStreams } from 'child_process'
import { getFfmpegPath, getFfprobePath } from './paths'

export interface RunProcessOptions {
  args: string[]
  signal?: AbortSignal
  onStderr?: (chunk: string) => void
  timeoutMs?: number
}

export interface RunProcessResult {
  code: number | null
  stdout: string
  stderr: string
  cancelled: boolean
  timedOut: boolean
}

function runBinary(
  binaryPath: string,
  options: RunProcessOptions
): Promise<RunProcessResult> {
  return new Promise((resolve, reject) => {
    let cancelled = false
    let timedOut = false
    let settled = false

    const child: ChildProcessWithoutNullStreams = spawn(binaryPath, options.args, {
      windowsHide: true,
      shell: false
    })

    let stdout = ''
    let stderr = ''
    const maxCapture = 256 * 1024

    const finish = (result: RunProcessResult): void => {
      if (settled) return
      settled = true
      resolve(result)
    }

    child.stdout.on('data', (data: Buffer) => {
      if (stdout.length < maxCapture) {
        stdout += data.toString('utf8')
        if (stdout.length > maxCapture) stdout = stdout.slice(-maxCapture)
      }
    })

    child.stderr.on('data', (data: Buffer) => {
      const text = data.toString('utf8')
      stderr += text
      if (stderr.length > maxCapture) stderr = stderr.slice(-maxCapture)
      options.onStderr?.(text)
    })

    const onAbort = (): void => {
      cancelled = true
      if (!child.killed) {
        child.kill('SIGTERM')
        setTimeout(() => {
          if (!child.killed) child.kill('SIGKILL')
        }, 2000)
      }
    }

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort()
      } else {
        options.signal.addEventListener('abort', onAbort, { once: true })
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let killEscalation: ReturnType<typeof setTimeout> | undefined
    if (options.timeoutMs && options.timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true
        if (!child.killed) {
          child.kill('SIGTERM')
          killEscalation = setTimeout(() => {
            if (!child.killed) child.kill('SIGKILL')
          }, 2000)
        }
      }, options.timeoutMs)
    }

    child.on('error', (error) => {
      if (timer) clearTimeout(timer)
      if (killEscalation) clearTimeout(killEscalation)
      options.signal?.removeEventListener('abort', onAbort)
      reject(error)
    })

    child.on('close', (code) => {
      if (timer) clearTimeout(timer)
      if (killEscalation) clearTimeout(killEscalation)
      options.signal?.removeEventListener('abort', onAbort)
      finish({ code, stdout, stderr, cancelled, timedOut })
    })
  })
}

/** Run ffmpeg with an argument array (never shell-interpolated). */
export async function runFfmpeg(options: RunProcessOptions): Promise<RunProcessResult> {
  const path = getFfmpegPath()
  if (!path) {
    throw new Error('FFmpeg binary not available')
  }
  return runBinary(path, options)
}

/** Run ffprobe with an argument array. */
export async function runFfprobe(options: RunProcessOptions): Promise<RunProcessResult> {
  const path = getFfprobePath()
  if (!path) {
    throw new Error('FFprobe binary not available')
  }
  return runBinary(path, options)
}

/**
 * Parse ffmpeg progress lines (`out_time_ms=...`) into 0–1 ratio when duration is known.
 */
export function parseFfmpegProgress(stderrChunk: string, durationSeconds?: number): number | null {
  if (!durationSeconds || durationSeconds <= 0) return null
  const match = /out_time_ms=(\d+)/.exec(stderrChunk)
  if (!match) {
    const timeMatch = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderrChunk)
    if (!timeMatch) return null
    const hours = Number(timeMatch[1])
    const minutes = Number(timeMatch[2])
    const seconds = Number(timeMatch[3])
    const current = hours * 3600 + minutes * 60 + seconds
    return Math.min(0.99, Math.max(0, current / durationSeconds))
  }
  const currentSec = Number(match[1]) / 1_000_000
  return Math.min(0.99, Math.max(0, currentSec / durationSeconds))
}
