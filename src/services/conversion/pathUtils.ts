import { basename, dirname, extname, join, resolve, sep } from 'path'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'fs'
import { tmpdir } from 'os'
import type { FormatId } from '../../shared/formats'

const DEFAULT_EXTRACT_BYTE_LIMIT = 2 * 1024 * 1024 * 1024
const DEFAULT_EXTRACT_FILE_LIMIT = 50_000

function isPathInside(root: string, candidate: string): boolean {
  const normalizedRoot = resolve(root).toLowerCase()
  const normalizedCandidate = resolve(candidate).toLowerCase()
  return (
    normalizedCandidate === normalizedRoot ||
    normalizedCandidate.startsWith(normalizedRoot.endsWith(sep) ? normalizedRoot : normalizedRoot + sep)
  )
}

/**
 * Walk an extraction tree and reject Zip-Slip / traversal escapes plus oversized payloads.
 */
export function assertSafeExtractedTree(
  rootDir: string,
  options?: { maxTotalBytes?: number; maxFiles?: number }
): void {
  const maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_EXTRACT_BYTE_LIMIT
  const maxFiles = options?.maxFiles ?? DEFAULT_EXTRACT_FILE_LIMIT
  const root = realpathSync(rootDir)
  let totalBytes = 0
  let fileCount = 0
  const stack = [root]

  while (stack.length > 0) {
    const current = stack.pop()!
    for (const name of readdirSync(current)) {
      const full = join(current, name)
      const linkStat = lstatSync(full)
      if (linkStat.isSymbolicLink()) {
        throw new Error(`Unsafe archive entry uses a symbolic link: ${name}`)
      }
      const real = realpathSync(full)
      if (!isPathInside(root, real)) {
        throw new Error(`Unsafe archive entry escaped extraction root: ${name}`)
      }
      const st = statSync(real)
      if (st.isDirectory()) {
        stack.push(real)
      } else if (st.isFile()) {
        fileCount += 1
        if (fileCount > maxFiles) {
          throw new Error('Archive extraction exceeded file count limit')
        }
        totalBytes += st.size
        if (totalBytes > maxTotalBytes) {
          throw new Error('Archive extraction exceeded size limit')
        }
      }
    }
  }
}

export function ensureParentDir(filePath: string): void {
  const dir = dirname(filePath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

export function uniqueOutputPath(desired: string): string {
  if (!existsSync(desired)) return desired
  const dir = dirname(desired)
  const ext = extname(desired)
  const base = basename(desired, ext)
  let i = 1
  while (i < 1000) {
    const candidate = join(dir, `${base} (${i})${ext}`)
    if (!existsSync(candidate)) return candidate
    i += 1
  }
  return join(dir, `${base}-${Date.now()}${ext}`)
}

const reservedOutputPaths = new Set<string>()

function outputPathKey(filePath: string): string {
  const normalized = resolve(filePath)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function isOutputPathTaken(filePath: string): boolean {
  return existsSync(filePath) || reservedOutputPaths.has(outputPathKey(filePath))
}

/**
 * Reserve a collision-safe output path for a parallel job.
 * Call releaseOutputPath when the conversion finishes or fails.
 */
export function claimOutputPath(desired: string): string {
  const dir = dirname(desired)
  const ext = extname(desired)
  const base = basename(desired, ext)

  let candidate = desired
  if (isOutputPathTaken(candidate)) {
    candidate = join(dir, `${base}-${Date.now()}${ext}`)
    for (let i = 1; i < 1000; i++) {
      const next = join(dir, `${base} (${i})${ext}`)
      if (!isOutputPathTaken(next)) {
        candidate = next
        break
      }
    }
  }

  reservedOutputPaths.add(outputPathKey(candidate))
  return candidate
}

export function releaseOutputPath(filePath: string): void {
  reservedOutputPaths.delete(outputPathKey(filePath))
}

export async function withClaimedOutputPath<T>(
  desired: string,
  run: (outputPath: string) => Promise<T>
): Promise<T> {
  const outputPath = claimOutputPath(desired)
  try {
    return await run(outputPath)
  } finally {
    releaseOutputPath(outputPath)
  }
}

export function buildOutputPath(
  sourcePath: string,
  outputFormat: FormatId,
  outputDirectory?: string
): string {
  const dir = outputDirectory && outputDirectory.length > 0 ? outputDirectory : dirname(sourcePath)
  const base = basename(sourcePath, extname(sourcePath))
  const ext = outputFormat === 'jpeg' ? '.jpg' : `.${outputFormat}`
  return join(dir, `${base}${ext}`)
}

export function makeTempDirSafe(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}
