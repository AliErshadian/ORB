import { existsSync, mkdirSync, statSync } from 'fs'
import {
  assertSafeArchiveMembers,
  type ArchiveListEntry
} from '../archiveSafety'
import { assertSafeExtractedTree } from '../pathUtils'

/** Cap compressed RAR size before extract (DoS guard). */
export const RAR_MAX_ARCHIVE_BYTES = 512 * 1024 * 1024

function assertRarArchiveSize(sourcePath: string): void {
  const size = statSync(sourcePath).size
  if (size > RAR_MAX_ARCHIVE_BYTES) {
    throw new Error(`RAR archive exceeds size limit (${RAR_MAX_ARCHIVE_BYTES} bytes)`)
  }
}

function headersToEntries(
  headers: Array<{
    name: string
    unpSize: number
    flags: { directory: boolean; encrypted: boolean }
  }>
): ArchiveListEntry[] {
  return headers.map((h) => ({
    path: h.name,
    size: h.unpSize,
    isDirectory: Boolean(h.flags.directory),
    encrypted: Boolean(h.flags.encrypted),
    attributes: h.flags.directory ? 'D' : ''
  }))
}

/**
 * List RAR members and enforce the same safety caps as 7-Zip archives.
 * Bundled `7za` cannot read RAR — uses `node-unrar-js` (WASM unrar).
 */
export async function listRarMembers(sourcePath: string): Promise<ArchiveListEntry[]> {
  assertRarArchiveSize(sourcePath)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const unrar = require('node-unrar-js') as typeof import('node-unrar-js')
  const extractor = await unrar.createExtractorFromFile({ filepath: sourcePath })
  const list = extractor.getFileList()
  if (list.arcHeader.flags.headerEncrypted) {
    throw new Error('Password-protected archive entries are not supported')
  }
  if (list.arcHeader.flags.volume) {
    throw new Error('Multi-volume RAR archives are not supported')
  }
  const headers = [...list.fileHeaders]
  // Drain any remaining iterator state (library requires full traversal).
  return headersToEntries(headers)
}

/**
 * Extract a RAR archive into `targetDir` with Zip-Slip / bomb guards.
 */
export async function extractRarArchive(
  sourcePath: string,
  targetDir: string,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted) {
    throw Object.assign(new Error('cancelled'), { code: 'CANCELLED' })
  }
  assertRarArchiveSize(sourcePath)
  if (!existsSync(targetDir)) mkdirSync(targetDir, { recursive: true })

  const members = await listRarMembers(sourcePath)
  assertSafeArchiveMembers(members)

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const unrar = require('node-unrar-js') as typeof import('node-unrar-js')
  const extractor = await unrar.createExtractorFromFile({
    filepath: sourcePath,
    targetPath: targetDir,
    filenameTransform: (filename: string) => {
      const raw = filename.replace(/\\/g, '/')
      if (
        !raw ||
        raw.startsWith('/') ||
        /^[a-zA-Z]:[\\/]/.test(filename) ||
        raw.split('/').includes('..')
      ) {
        throw new Error(`Unsafe archive entry escapes extraction root: ${filename}`)
      }
      return filename
    }
  })

  if (signal?.aborted) {
    throw Object.assign(new Error('cancelled'), { code: 'CANCELLED' })
  }

  // Must fully consume the iterator to free native/WASM resources.
  const extracted = extractor.extract({
    files: (header) => !header.flags.directory && !header.flags.encrypted
  })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  for (const _file of extracted.files) {
    if (signal?.aborted) {
      throw Object.assign(new Error('cancelled'), { code: 'CANCELLED' })
    }
  }

  assertSafeExtractedTree(targetDir)
}
