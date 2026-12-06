import { existsSync } from 'fs'
import { spawn } from 'child_process'

function unpackAsar(p: string): string {
  return p.replace('app.asar', 'app.asar.unpacked')
}

export function getSevenZipPath(): string | null {
  if (process.env.SEVEN_ZIP_BIN && existsSync(process.env.SEVEN_ZIP_BIN)) {
    return process.env.SEVEN_ZIP_BIN
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sevenBin = require('7zip-bin') as { path7za: string }
    if (sevenBin.path7za && existsSync(sevenBin.path7za)) {
      return unpackAsar(sevenBin.path7za)
    }
  } catch {
    // missing
  }

  return null
}

export function isSevenZipAvailable(): boolean {
  return getSevenZipPath() !== null
}

export interface SevenZipRunOptions {
  args: string[]
  signal?: AbortSignal
  timeoutMs?: number
  onStdout?: (chunk: string) => void
  /** Working directory for the 7-Zip process (optional). */
  cwd?: string
}

export async function runSevenZip(
  options: SevenZipRunOptions
): Promise<{ code: number | null; stdout: string; stderr: string; cancelled: boolean }> {
  const bin = getSevenZipPath()
  if (!bin) {
    throw new Error('7-Zip engine not found. Install 7zip-bin or set SEVEN_ZIP_BIN.')
  }

  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    let cancelled = false

    const child = spawn(bin, options.args, {
      windowsHide: true,
      shell: false,
      cwd: options.cwd
    })

    let killEscalation: ReturnType<typeof setTimeout> | undefined

    const forceKill = (): void => {
      if (child.killed) return
      try {
        child.kill('SIGKILL')
      } catch {
        // ignore
      }
    }

    const softKill = (): void => {
      if (child.killed) return
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
      if (!killEscalation) {
        killEscalation = setTimeout(forceKill, 2000)
      }
    }

    const onAbort = (): void => {
      cancelled = true
      softKill()
    }

    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const timer = setTimeout(() => {
      softKill()
    }, options.timeoutMs ?? 180_000)

    child.stdout.on('data', (d: Buffer) => {
      const text = d.toString('utf8')
      stdout += text
      options.onStdout?.(text)
    })
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString('utf8')
    })

    child.on('error', (err) => {
      clearTimeout(timer)
      if (killEscalation) clearTimeout(killEscalation)
      options.signal?.removeEventListener('abort', onAbort)
      reject(err)
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      if (killEscalation) clearTimeout(killEscalation)
      options.signal?.removeEventListener('abort', onAbort)
      resolve({ code, stdout, stderr, cancelled })
    })
  })
}
