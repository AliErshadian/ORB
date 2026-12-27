import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  linkSync,
  copyFileSync
} from 'fs'
import { basename, dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'path'
import { tmpdir } from 'os'
import { mkdtempSync } from 'fs'
import { getSevenZipPath, runSevenZip } from './engines/sevenZip'
import { claimOutputPath, releaseOutputPath } from './pathUtils'
import { getSevenZipThreadArgs } from './resourceProfile'
import {
  ZIP_AES256_SUPPORTED,
  type ZipCompressionLevel
} from '../../shared/zipArchive'

export type { ZipCompressionLevel }
export { ZIP_AES256_SUPPORTED }

export interface ZipSourceItem {
  path: string
  name: string
  isDirectory: boolean
  size: number
}

export interface ZipCreateOptions {
  sources: ZipSourceItem[]
  outputDirectory: string
  archiveFileName: string
  compression: ZipCompressionLevel
  preserveStructure: boolean
  /** Plain password; when set, ZIP uses AES-256 via 7-Zip (`-mem=AES256`). */
  password?: string
  signal?: AbortSignal
  onProgress?: (progress: number, stage: string, message?: string) => void
}

export interface ZipCreateResult {
  success: boolean
  outputPath?: string
  sourceTotalSize: number
  outputSize?: number
  fileCount: number
  error?: string
  errorCode?: string
  cancelled?: boolean
}

export interface ZipPlanEntry {
  /** Absolute filesystem path to add. */
  absolutePath: string
  /** Path stored inside the ZIP (posix separators). */
  archivePath: string
  isDirectory: boolean
  size: number
}

const MX: Record<ZipCompressionLevel, number> = {
  store: 0,
  fast: 1,
  normal: 5,
  maximum: 9
}

export function compressionLevelToMx(level: ZipCompressionLevel): number {
  return MX[level] ?? 5
}

export function sanitizeArchiveFileName(name: string): string {
  const trimmed = name.trim().replace(/[<>:"|?*\u0000-\u001f]/g, '_')
  const base = trimmed || 'archive.zip'
  return extname(base).toLowerCase() === '.zip' ? base : `${base}.zip`
}

function toPosix(p: string): string {
  return p.split(sep).join('/')
}

/** Reject null bytes, relative, traversal, and symlink sources. */
export function assertSafeSourcePath(filePath: string): string {
  if (!filePath || filePath.includes('\0') || filePath.length > 4096) {
    throw new Error('Invalid source path')
  }
  const normalized = normalize(filePath)
  if (!isAbsolute(normalized) || !existsSync(normalized)) {
    throw new Error(`Source path does not exist: ${filePath}`)
  }
  const link = lstatSync(normalized)
  if (link.isSymbolicLink()) {
    throw new Error(`Symbolic links are not allowed: ${filePath}`)
  }
  return realpathSync(normalized)
}

export function uniqueArchiveEntryName(desired: string, used: Set<string>): string {
  const posix = toPosix(desired).replace(/^\/+/, '')
  if (!posix || posix.split('/').includes('..')) {
    throw new Error(`Unsafe archive entry name: ${desired}`)
  }
  if (!used.has(posix.toLowerCase())) {
    used.add(posix.toLowerCase())
    return posix
  }
  const dir = posix.includes('/') ? posix.slice(0, posix.lastIndexOf('/')) : ''
  const base = posix.includes('/') ? posix.slice(posix.lastIndexOf('/') + 1) : posix
  const ext = extname(base)
  const stem = basename(base, ext)
  let i = 1
  while (true) {
    const candidate = dir ? `${dir}/${stem} (${i})${ext}` : `${stem} (${i})${ext}`
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase())
      return candidate
    }
    i += 1
  }
}

function longestCommonDirectory(paths: string[]): string | null {
  if (paths.length === 0) return null
  const resolved = paths.map((p) => resolve(p))
  const parts = resolved.map((p) => p.split(/[/\\]/).filter((s) => s.length > 0))
  if (parts.some((p) => p.length === 0)) return null
  // Different Windows drives
  if (process.platform === 'win32') {
    const drives = new Set(parts.map((p) => p[0].toLowerCase()))
    if (drives.size > 1) return null
  }
  const minLen = Math.min(...parts.map((p) => p.length))
  const common: string[] = []
  for (let i = 0; i < minLen; i++) {
    const token = parts[0][i]
    if (parts.every((p) => p[i].toLowerCase() === token.toLowerCase())) {
      common.push(token)
    } else break
  }
  if (common.length === 0) return null
  if (process.platform === 'win32') {
    return common[0].endsWith(':') ? `${common[0]}\\${common.slice(1).join('\\')}` : common.join('\\')
  }
  return `/${common.join('/')}`
}

function walkFilesSafe(
  rootDir: string,
  onFile: (abs: string, relPosix: string, size: number) => void
): void {
  const root = assertSafeSourcePath(rootDir)
  const stack: Array<{ abs: string; rel: string }> = [{ abs: root, rel: '' }]
  while (stack.length > 0) {
    const current = stack.pop()!
    let entries: string[]
    try {
      entries = readdirSync(current.abs)
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        throw new Error(`Permission denied reading ${current.abs}`)
      }
      throw error
    }
    for (const name of entries) {
      const abs = join(current.abs, name)
      const rel = current.rel ? `${current.rel}/${name}` : name
      let st
      try {
        st = lstatSync(abs)
      } catch (error) {
        const err = error as NodeJS.ErrnoException
        if (err.code === 'EACCES' || err.code === 'EPERM') {
          throw new Error(`Permission denied reading ${abs}`)
        }
        throw error
      }
      if (st.isSymbolicLink()) {
        throw new Error(`Symbolic links are not allowed: ${abs}`)
      }
      if (st.isDirectory()) {
        stack.push({ abs, rel })
      } else if (st.isFile()) {
        onFile(abs, toPosix(rel), st.size)
      }
    }
  }
}

export function directoryByteSize(dirPath: string): number {
  let total = 0
  walkFilesSafe(dirPath, (_abs, _rel, size) => {
    total += size
  })
  return total
}

/**
 * Build archive entry plan from selected files/folders.
 */
export interface ZipPlan {
  entries: ZipPlanEntry[]
  /** Empty directory paths stored in the archive (posix). */
  emptyDirs: string[]
  commonRoot: string | null
  fileCount: number
  totalSize: number
}

export function planZipEntries(
  sources: ZipSourceItem[],
  preserveStructure: boolean
): ZipPlan {
  if (sources.length === 0) {
    throw new Error('No files or folders selected')
  }

  const normalizedSources = sources.map((s) => {
    const path = assertSafeSourcePath(s.path)
    const st = statSync(path)
    return {
      path,
      name: basename(path),
      isDirectory: st.isDirectory(),
      size: st.isDirectory() ? directoryByteSize(path) : st.size
    }
  })

  const used = new Set<string>()
  const entries: ZipPlanEntry[] = []
  const emptyDirs: string[] = []
  let totalSize = 0
  let fileCount = 0

  if (preserveStructure) {
    const anchors = normalizedSources.map((s) => dirname(s.path))
    const commonRoot = longestCommonDirectory(anchors)
    if (commonRoot) {
      for (const src of normalizedSources) {
        const rel = toPosix(relative(commonRoot, src.path))
        if (!rel || rel.startsWith('..')) {
          throw new Error(`Could not place ${src.path} under a shared folder root`)
        }
        if (src.isDirectory) {
          let added = 0
          walkFilesSafe(src.path, (abs, innerRel, size) => {
            const archivePath = uniqueArchiveEntryName(
              innerRel ? `${rel}/${innerRel}` : rel,
              used
            )
            entries.push({ absolutePath: abs, archivePath, isDirectory: false, size })
            totalSize += size
            fileCount += 1
            added += 1
          })
          if (added === 0) {
            emptyDirs.push(uniqueArchiveEntryName(rel, used))
          }
        } else {
          const archivePath = uniqueArchiveEntryName(rel, used)
          entries.push({
            absolutePath: src.path,
            archivePath,
            isDirectory: false,
            size: src.size
          })
          totalSize += src.size
          fileCount += 1
        }
      }
      return { entries, emptyDirs, commonRoot, fileCount, totalSize }
    }
  }

  // Flatten or no common root: unique top-level names
  for (const src of normalizedSources) {
    if (src.isDirectory) {
      if (preserveStructure) {
        const top = uniqueArchiveEntryName(src.name, used)
        let added = 0
        walkFilesSafe(src.path, (abs, innerRel, size) => {
          const archivePath = innerRel ? `${top}/${innerRel}` : top
          used.add(archivePath.toLowerCase())
          entries.push({ absolutePath: abs, archivePath, isDirectory: false, size })
          totalSize += size
          fileCount += 1
          added += 1
        })
        if (added === 0) {
          emptyDirs.push(top)
        }
      } else {
        let added = 0
        walkFilesSafe(src.path, (abs, _innerRel, size) => {
          const archivePath = uniqueArchiveEntryName(basename(abs), used)
          entries.push({ absolutePath: abs, archivePath, isDirectory: false, size })
          totalSize += size
          fileCount += 1
          added += 1
        })
        if (added === 0) {
          emptyDirs.push(uniqueArchiveEntryName(src.name, used))
        }
      }
    } else {
      const archivePath = uniqueArchiveEntryName(src.name, used)
      entries.push({
        absolutePath: src.path,
        archivePath,
        isDirectory: false,
        size: src.size
      })
      totalSize += src.size
      fileCount += 1
    }
  }

  return { entries, emptyDirs, commonRoot: null, fileCount, totalSize }
}

function redactSecrets(text: string): string {
  return text.replace(/-p[^\s"']*/gi, '-p***')
}

function stageEntries(entries: ZipPlanEntry[], emptyDirs: string[]): string {
  const staging = mkdtempSync(join(tmpdir(), 'orb-zip-stage-'))
  for (const dir of emptyDirs) {
    mkdirSync(join(staging, ...dir.split('/')), { recursive: true })
  }
  for (const entry of entries) {
    const dest = join(staging, ...entry.archivePath.split('/'))
    mkdirSync(dirname(dest), { recursive: true })
    try {
      try {
        linkSync(entry.absolutePath, dest)
      } catch {
        copyFileSync(entry.absolutePath, dest)
      }
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      if (err.code === 'ENOSPC') {
        throw Object.assign(new Error('Disk full while preparing archive staging'), {
          code: 'DISK_FULL'
        })
      }
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        throw Object.assign(new Error('Permission denied while preparing archive staging'), {
          code: 'PERMISSION'
        })
      }
      throw error
    }
  }
  return staging
}

/**
 * Create a ZIP archive with 7-Zip. Never modifies source files.
 */
export async function createZipArchive(options: ZipCreateOptions): Promise<ZipCreateResult> {
  const sourceTotalSize = options.sources.reduce((sum, s) => sum + Math.max(0, s.size), 0)
  if (!getSevenZipPath()) {
    return {
      success: false,
      sourceTotalSize,
      fileCount: 0,
      error: '7-Zip engine is missing',
      errorCode: 'MISSING_ENGINE'
    }
  }

  let staging: string | null = null
  let tempOut: string | null = null
  let claimedOutput: string | null = null

  try {
    if (options.signal?.aborted) {
      return {
        success: false,
        sourceTotalSize,
        fileCount: 0,
        cancelled: true,
        error: 'Cancelled',
        errorCode: 'CANCELLED'
      }
    }

    options.onProgress?.(0.05, 'planning', 'Planning archive entries')
    const plan = planZipEntries(options.sources, options.preserveStructure)
    if (plan.fileCount === 0 && plan.emptyDirs.length === 0) {
      return {
        success: false,
        sourceTotalSize,
        fileCount: 0,
        error: 'Nothing to archive (empty selection)',
        errorCode: 'EMPTY'
      }
    }

    const archiveName = sanitizeArchiveFileName(options.archiveFileName)
    const desired = join(options.outputDirectory, archiveName)
    const outputPath = claimOutputPath(desired)
    claimedOutput = outputPath
    mkdirSync(dirname(outputPath), { recursive: true })
    tempOut = join(dirname(outputPath), `.orb-partial-${Date.now()}-${basename(outputPath)}`)

    options.onProgress?.(0.15, 'staging', 'Preparing files')
    staging = stageEntries(plan.entries, plan.emptyDirs)

    if (options.signal?.aborted) {
      throw Object.assign(new Error('Cancelled'), { code: 'CANCELLED' })
    }

    const mx = compressionLevelToMx(options.compression)
    options.onProgress?.(0.35, 'compressing', 'Creating ZIP archive')

    const topEntries = readdirSync(staging)
    if (topEntries.length === 0) {
      throw new Error('Nothing to archive after staging')
    }
    const createArgs = ['a', '-tzip', tempOut, ...topEntries, `-mx=${mx}`, '-y', '-r', ...getSevenZipThreadArgs()]
    if (options.password) {
      createArgs.push(`-p${options.password}`, '-mem=AES256')
    }
    const created = await runSevenZip({
      args: createArgs,
      signal: options.signal,
      timeoutMs: 30 * 60_000,
      cwd: staging
    })

    if (created.cancelled || options.signal?.aborted) {
      throw Object.assign(new Error('Cancelled'), { code: 'CANCELLED' })
    }
    if (created.code !== 0 || !existsSync(tempOut)) {
      const detail = redactSecrets((created.stderr || created.stdout || '').trim())
      if (/ENOSPC|No space|disk full/i.test(detail)) {
        throw Object.assign(new Error('Disk full while creating archive'), { code: 'DISK_FULL' })
      }
      throw new Error(detail || 'ZIP creation failed')
    }

    options.onProgress?.(0.85, 'verifying', 'Verifying archive')
    const testArgs = ['t', tempOut, '-y']
    if (options.password) {
      testArgs.push(`-p${options.password}`)
    }
    const tested = await runSevenZip({
      args: testArgs,
      signal: options.signal,
      timeoutMs: 10 * 60_000
    })
    if (tested.cancelled || options.signal?.aborted) {
      throw Object.assign(new Error('Cancelled'), { code: 'CANCELLED' })
    }
    if (tested.code !== 0) {
      throw new Error('ZIP integrity check failed')
    }

    renameSync(tempOut, outputPath)
    tempOut = null
    const outputSize = statSync(outputPath).size

    options.onProgress?.(1, 'done', 'Complete')
    return {
      success: true,
      outputPath,
      sourceTotalSize: plan.totalSize || sourceTotalSize,
      outputSize,
      fileCount: plan.fileCount
    }
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { code?: string }
    let code = typeof err?.code === 'string' ? err.code : 'ZIP_FAILED'
    if (code === 'ENOSPC') code = 'DISK_FULL'
    if (code === 'EACCES' || code === 'EPERM') code = 'PERMISSION'
    if (tempOut && existsSync(tempOut)) {
      try {
        unlinkSync(tempOut)
      } catch {
        // ignore
      }
    }
    const message = redactSecrets(
      error instanceof Error ? error.message : 'ZIP creation failed'
    )
    return {
      success: false,
      sourceTotalSize,
      fileCount: 0,
      cancelled: code === 'CANCELLED',
      error: message,
      errorCode:
        code === 'CANCELLED' || code === 'DISK_FULL' || code === 'PERMISSION'
          ? code
          : 'ZIP_FAILED'
    }
  } finally {
    if (claimedOutput) releaseOutputPath(claimedOutput)
    if (staging && existsSync(staging)) {
      try {
        rmSync(staging, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }
}
