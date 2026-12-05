import { basename } from 'path'
import { openSync, readSync, closeSync, fstatSync } from 'fs'
import { FORMAT_DEFINITIONS, FormatCategory, FormatId } from '../../shared/formats'
import { matchSignatures } from './signatures'
import { formatFromExtension, formatFromMime, mimeForFormat } from './extensionMime'
import type { DetectedFile, DetectionConfidence } from './types'

const HEADER_BYTES = 65536

function readFileHeader(filePath: string, maxBytes = HEADER_BYTES): Buffer {
  const fd = openSync(filePath, 'r')
  try {
    const stats = fstatSync(fd)
    const size = Math.min(stats.size, maxBytes)
    const buffer = Buffer.alloc(size)
    if (size > 0) {
      readSync(fd, buffer, 0, size, 0)
    }
    return buffer
  } finally {
    closeSync(fd)
  }
}

function categoryFor(format: FormatId): FormatCategory {
  if (format === 'unknown') return 'unknown'
  return FORMAT_DEFINITIONS[format as Exclude<FormatId, 'unknown'>]?.category ?? 'unknown'
}

function resolveFormat(args: {
  signature: FormatId | null
  mime: FormatId
  extension: FormatId
}): { format: FormatId; confidence: DetectionConfidence; warnings: string[] } {
  const warnings: string[] = []
  const { signature, mime, extension } = args

  if (signature && signature !== 'unknown') {
    if (extension !== 'unknown' && extension !== signature) {
      warnings.push(
        `Extension suggests ${extension.toUpperCase()} but file signature is ${signature.toUpperCase()}. Using signature.`
      )
    }
    if (mime !== 'unknown' && mime !== signature && !isCompatibleFamily(mime, signature)) {
      warnings.push(
        `Reported MIME suggests ${mime.toUpperCase()} but signature is ${signature.toUpperCase()}.`
      )
    }
    return { format: signature, confidence: 'high', warnings }
  }

  if (mime !== 'unknown' && extension !== 'unknown') {
    if (mime === extension || isCompatibleFamily(mime, extension)) {
      return { format: mime, confidence: 'medium', warnings }
    }
    warnings.push(
      `MIME (${mime}) and extension (${extension}) disagree. Preferring MIME.`
    )
    return { format: mime, confidence: 'low', warnings }
  }

  if (mime !== 'unknown') {
    return { format: mime, confidence: 'medium', warnings }
  }

  if (extension !== 'unknown') {
    warnings.push('No reliable file signature found; falling back to extension.')
    return { format: extension, confidence: 'low', warnings }
  }

  return { format: 'unknown', confidence: 'none', warnings: ['Unable to detect file format.'] }
}

function isCompatibleFamily(a: FormatId, b: FormatId): boolean {
  const pairs: Array<[FormatId, FormatId]> = [
    ['jpg', 'jpeg'],
    ['jpeg', 'jpg'],
    ['mp4', 'm4a'],
    ['m4a', 'mp4'],
    ['mp4', 'mov'],
    ['mov', 'mp4'],
    ['mkv', 'webm'],
    ['webm', 'mkv']
  ]
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x))
}

function looksLikeSvg(buffer: Buffer): boolean {
  const head = buffer.toString('utf8', 0, Math.min(buffer.length, 2048)).trim()
  if (head.startsWith('<?xml') || head.startsWith('<svg') || head.includes('<svg')) {
    return /<svg[\s>]/i.test(head)
  }
  return false
}

function looksLikeText(buffer: Buffer): boolean {
  if (buffer.length === 0) return true
  let suspicious = 0
  const sample = Math.min(buffer.length, 2048)
  for (let i = 0; i < sample; i++) {
    const b = buffer[i]
    if (b === 0) return false
    if (b < 7 || (b > 14 && b < 32 && b !== 9 && b !== 10 && b !== 13)) {
      suspicious += 1
    }
  }
  return suspicious / sample < 0.05
}

function looksLikeCsv(buffer: Buffer): boolean {
  if (!looksLikeText(buffer)) return false
  const text = buffer.toString('utf8', 0, Math.min(buffer.length, 4096))
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 8)
  if (lines.length < 2) return false
  const commaCounts = lines.map((l) => (l.match(/,/g) ?? []).length)
  const first = commaCounts[0]
  return first > 0 && commaCounts.every((c) => c === first)
}

/**
 * Detect the actual format of a local file using signature, MIME hint, and extension.
 */
export function detectFile(
  filePath: string,
  options?: { mimeHint?: string; size?: number; name?: string }
): DetectedFile {
  const name = options?.name ?? basename(filePath)
  let size = options?.size ?? 0
  let header: Buffer

  try {
    header = readFileHeader(filePath)
    if (!options?.size) {
      const fd = openSync(filePath, 'r')
      try {
        size = fstatSync(fd).size
      } finally {
        closeSync(fd)
      }
    }
  } catch (error) {
    return {
      path: filePath,
      name,
      size,
      extensionFormat: formatFromExtension(filePath),
      mimeFormat: formatFromMime(options?.mimeHint),
      signatureFormat: 'unknown',
      format: 'unknown',
      category: 'unknown',
      mimeType: 'application/octet-stream',
      confidence: 'none',
      extensionMismatch: false,
      warnings: [
        `Failed to read file: ${error instanceof Error ? error.message : 'unknown error'}`
      ]
    }
  }

  let signature = matchSignatures(header)

  // Textual formats without strong binary signatures
  if (!signature || signature === 'unknown') {
    if (looksLikeSvg(header)) signature = 'svg'
    else if (looksLikeCsv(header) && formatFromExtension(filePath) === 'csv') signature = 'csv'
    else if (looksLikeText(header) && formatFromExtension(filePath) === 'txt') signature = 'txt'
  }

  const extensionFormat = formatFromExtension(filePath)
  const mimeFormat = formatFromMime(options?.mimeHint)
  const resolved = resolveFormat({
    signature: signature ?? 'unknown',
    mime: mimeFormat,
    extension: extensionFormat
  })

  return {
    path: filePath,
    name,
    size,
    extensionFormat,
    mimeFormat,
    signatureFormat: signature ?? 'unknown',
    format: resolved.format,
    category: categoryFor(resolved.format),
    mimeType: mimeForFormat(resolved.format),
    confidence: resolved.confidence,
    extensionMismatch:
      extensionFormat !== 'unknown' &&
      resolved.format !== 'unknown' &&
      extensionFormat !== resolved.format &&
      !isCompatibleFamily(extensionFormat, resolved.format),
    warnings: resolved.warnings
  }
}

export function detectFiles(
  paths: string[],
  mimeHints?: Array<string | undefined>
): DetectedFile[] {
  return paths.map((path, index) =>
    detectFile(path, { mimeHint: mimeHints?.[index] })
  )
}
