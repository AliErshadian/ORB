import { basename, extname, join } from 'path'
import { spawn } from 'child_process'
import { tmpdir } from 'os'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync
} from 'fs'

function unpackAsar(p: string): string {
  return p.replace('app.asar', 'app.asar.unpacked')
}

/**
 * Locate LibreOffice soffice binary across platforms.
 */
export function getLibreOfficePath(): string | null {
  if (process.env.LIBREOFFICE_BIN && existsSync(process.env.LIBREOFFICE_BIN)) {
    return process.env.LIBREOFFICE_BIN
  }

  const candidates: string[] = []

  if (process.platform === 'win32') {
    candidates.push(
      join(process.env['PROGRAMFILES'] ?? 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'),
      join(
        process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)',
        'LibreOffice',
        'program',
        'soffice.exe'
      ),
      join(
        process.env.LOCALAPPDATA ?? '',
        'Programs',
        'LibreOffice',
        'program',
        'soffice.exe'
      )
    )
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/LibreOffice.app/Contents/MacOS/soffice',
      '/usr/local/bin/soffice'
    )
  } else {
    candidates.push(
      '/usr/bin/soffice',
      '/usr/bin/libreoffice',
      '/snap/bin/libreoffice'
    )
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return unpackAsar(candidate)
  }

  return null
}

export function isLibreOfficeAvailable(): boolean {
  return getLibreOfficePath() !== null
}

export interface LibreOfficeConvertOptions {
  sourcePath: string
  /** LibreOffice filter name, e.g. pdf, txt:Text, csv, odt */
  outFilter: string
  outputDir: string
  signal?: AbortSignal
  timeoutMs?: number
}

/** Map LibreOffice --convert-to filter to the file extension LO writes. */
export function expectedLibreOfficeExtension(outFilter: string): string {
  const base = outFilter.split(':')[0].trim().toLowerCase()
  switch (base) {
    case 'jpeg':
      return '.jpg'
    default:
      return `.${base}`
  }
}

/**
 * Pick the LibreOffice output that matches the source basename + expected ext.
 * Prefers exact basename match; falls back to newest matching-extension file
 * only when a single candidate exists.
 */
export function selectLibreOfficeOutput(
  outputDir: string,
  sourcePath: string,
  outFilter: string
): string | null {
  const expectedExt = expectedLibreOfficeExtension(outFilter)
  const expectedName = `${basename(sourcePath, extname(sourcePath))}${expectedExt}`
  const expectedPath = join(outputDir, expectedName)
  if (existsSync(expectedPath) && statSync(expectedPath).isFile()) {
    return expectedPath
  }

  const matches = readdirSync(outputDir)
    .map((f) => join(outputDir, f))
    .filter((p) => {
      if (!existsSync(p) || !statSync(p).isFile()) return false
      if (p === sourcePath) return false
      return extname(p).toLowerCase() === expectedExt
    })
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)

  if (matches.length === 1) return matches[0]
  if (matches.length > 1) {
    // Prefer basename-startswith match when LO mangles names slightly
    const stem = basename(sourcePath, extname(sourcePath)).toLowerCase()
    const byStem = matches.find((p) =>
      basename(p, extname(p)).toLowerCase().startsWith(stem)
    )
    return byStem ?? matches[0]
  }
  return null
}

let libreOfficeChain: Promise<void> = Promise.resolve()

function withLibreOfficeLock<T>(run: () => Promise<T>): Promise<T> {
  const next = libreOfficeChain.then(run, run)
  libreOfficeChain = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

/**
 * Run LibreOffice headless conversion into an isolated temp outdir, then
 * relocate the verified output into options.outputDir.
 * LibreOffice is single-instance, so conversions are serialized.
 */
export async function convertWithLibreOffice(
  options: LibreOfficeConvertOptions
): Promise<{ outputPath: string; stderr: string }> {
  return withLibreOfficeLock(() => convertWithLibreOfficeUnlocked(options))
}

async function convertWithLibreOfficeUnlocked(
  options: LibreOfficeConvertOptions
): Promise<{ outputPath: string; stderr: string }> {
  const soffice = getLibreOfficePath()
  if (!soffice) {
    throw new Error(
      'LibreOffice is not installed. Install LibreOffice or set LIBREOFFICE_BIN.'
    )
  }

  const workDir = mkdtempSync(join(tmpdir(), 'orb-lo-'))
  const isolatedOut = mkdtempSync(join(tmpdir(), 'orb-lo-out-'))
  const args = [
    '--headless',
    '--nologo',
    '--nofirststartwizard',
    '--norestore',
    '--convert-to',
    options.outFilter,
    '--outdir',
    isolatedOut,
    options.sourcePath
  ]

  try {
    const result = await new Promise<{ code: number | null; stderr: string; cancelled: boolean }>(
      (resolve, reject) => {
        let stderr = ''
        let cancelled = false
        const child = spawn(soffice, args, {
          windowsHide: true,
          shell: false,
          cwd: workDir
        })

        let killEscalation: ReturnType<typeof setTimeout> | undefined
        const forceKill = (): void => {
          if (!child.killed) {
            try {
              child.kill('SIGKILL')
            } catch {
              // ignore
            }
          }
        }
        const softKill = (): void => {
          if (child.killed) return
          try {
            child.kill('SIGTERM')
          } catch {
            // ignore
          }
          if (!killEscalation) killEscalation = setTimeout(forceKill, 2000)
        }

        const onAbort = (): void => {
          cancelled = true
          softKill()
        }

        if (options.signal) {
          if (options.signal.aborted) onAbort()
          else options.signal.addEventListener('abort', onAbort, { once: true })
        }

        const timer = setTimeout(softKill, options.timeoutMs ?? 120_000)

        child.stderr.on('data', (d: Buffer) => {
          stderr += d.toString('utf8')
        })
        child.stdout.on('data', (d: Buffer) => {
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
          resolve({ code, stderr, cancelled })
        })
      }
    )

    if (result.cancelled) {
      throw Object.assign(new Error('Conversion cancelled'), { code: 'CANCELLED' })
    }

    if (result.code !== 0) {
      throw new Error(
        result.stderr.trim() ||
          `LibreOffice exited with code ${result.code ?? 'unknown'}`
      )
    }

    const produced = selectLibreOfficeOutput(
      isolatedOut,
      options.sourcePath,
      options.outFilter
    )
    if (!produced) {
      throw new Error(
        result.stderr.trim() || 'LibreOffice produced no matching output file'
      )
    }

    // Relocate into the caller-requested directory (may still be renamed by adapter)
    if (!existsSync(options.outputDir)) {
      mkdirSync(options.outputDir, { recursive: true })
    }
    const destName = basename(produced)
    const dest = join(options.outputDir, destName)
    if (existsSync(dest)) {
      try {
        rmSync(dest)
      } catch {
        // rename may still succeed across volumes
      }
    }
    renameSync(produced, dest)
    return { outputPath: dest, stderr: result.stderr }
  } finally {
    try {
      rmSync(workDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
    try {
      rmSync(isolatedOut, { recursive: true, force: true })
    } catch {
      // ignore
    }
  }
}

/** Move LibreOffice output to the desired unique destination. */
export function relocateOutput(fromPath: string, toPath: string): string {
  if (fromPath === toPath) return toPath
  renameSync(fromPath, toPath)
  return toPath
}
