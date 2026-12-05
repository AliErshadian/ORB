import { isAbsolute, normalize, sep } from 'path'

const DEFAULT_MAX_FILES = 50_000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024 * 1024

export interface ArchiveListEntry {
  path: string
  size: number
  isDirectory: boolean
  encrypted: boolean
  attributes: string
}

/**
 * Parse `7z l -slt` technical listing into entries.
 */
export function parseSevenZipTechnicalListing(stdout: string): ArchiveListEntry[] {
  const blocks = stdout.split(/\r?\n\r?\n/)
  const entries: ArchiveListEntry[] = []

  for (const block of blocks) {
    const pathMatch = /^Path = (.+)$/m.exec(block)
    if (!pathMatch) continue
    // Skip archive header blocks that are the archive itself without Size/Attributes pairings of members
    const sizeMatch = /^Size = (\d+)$/m.exec(block)
    const attrMatch = /^Attributes = (.+)$/m.exec(block)
    const encMatch = /^Encrypted = (.+)$/m.exec(block)
    if (!sizeMatch && !attrMatch) continue

    const path = pathMatch[1].trim()
    if (!path || path === '.') continue

    const attributes = (attrMatch?.[1] ?? '').trim()
    const isDirectory =
      attributes.startsWith('D') || path.endsWith('/') || path.endsWith('\\')
    const size = sizeMatch ? Number(sizeMatch[1]) : 0
    const encrypted = (encMatch?.[1] ?? '').trim() === '+'

    entries.push({
      path,
      size: Number.isFinite(size) ? size : 0,
      isDirectory,
      encrypted,
      attributes
    })
  }

  return entries
}

/**
 * Reject traversal, absolute paths, links, bombs, and encrypted members before extract.
 */
export function assertSafeArchiveMembers(
  entries: ArchiveListEntry[],
  options?: { maxFiles?: number; maxTotalBytes?: number }
): void {
  const maxFiles = options?.maxFiles ?? DEFAULT_MAX_FILES
  const maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_MAX_BYTES

  let fileCount = 0
  let totalBytes = 0

  for (const entry of entries) {
    const raw = entry.path.replace(/\\/g, '/')
    if (!raw || raw === '.') continue

    if (entry.encrypted) {
      throw new Error('Password-protected archive entries are not supported')
    }

    if (isAbsolute(entry.path) || /^[a-zA-Z]:[\\/]/.test(entry.path) || raw.startsWith('/')) {
      throw new Error(`Unsafe archive entry uses an absolute path: ${entry.path}`)
    }

    const normalized = normalize(raw)
    const parts = normalized.split(/[/\\]/).filter(Boolean)
    if (parts.some((p) => p === '..')) {
      throw new Error(`Unsafe archive entry escapes extraction root: ${entry.path}`)
    }

    // Soft reject link-like attributes (7-Zip uses 'L' in some listings)
    if (/l/i.test(entry.attributes) && !entry.isDirectory) {
      throw new Error(`Unsafe archive entry appears to be a link: ${entry.path}`)
    }

    if (entry.isDirectory) continue

    fileCount += 1
    if (fileCount > maxFiles) {
      throw new Error('Archive listing exceeded file count limit')
    }
    totalBytes += Math.max(0, entry.size)
    if (totalBytes > maxTotalBytes) {
      throw new Error('Archive listing exceeded expanded size limit')
    }
  }
}

/** True when a relative archive path would escape `root` after join. */
export function archivePathEscapesRoot(memberPath: string): boolean {
  const raw = memberPath.replace(/\\/g, '/')
  if (!raw || isAbsolute(memberPath) || raw.startsWith('/') || /^[a-zA-Z]:/.test(memberPath)) {
    return true
  }
  const normalized = normalize(raw)
  return normalized.split(sep).includes('..') || normalized.split('/').includes('..')
}
