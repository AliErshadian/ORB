import { extname } from 'path'
import { FORMAT_DEFINITIONS, FormatId, normalizeFormatId } from '../../shared/formats'

const EXTENSION_MAP = new Map<string, FormatId>()
const MIME_MAP = new Map<string, FormatId>()

for (const def of Object.values(FORMAT_DEFINITIONS)) {
  for (const ext of def.extensions) {
    EXTENSION_MAP.set(ext.toLowerCase(), normalizeFormatId(def.id))
  }
  for (const mime of def.mimeTypes) {
    MIME_MAP.set(mime.toLowerCase(), normalizeFormatId(def.id))
  }
}

export function formatFromExtension(filePath: string): FormatId {
  const ext = extname(filePath).toLowerCase()
  return EXTENSION_MAP.get(ext) ?? 'unknown'
}

export function formatFromMime(mimeType: string | undefined | null): FormatId {
  if (!mimeType) return 'unknown'
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  return MIME_MAP.get(normalized) ?? 'unknown'
}

export function mimeForFormat(format: FormatId): string {
  if (format === 'unknown') return 'application/octet-stream'
  const key = format === 'jpg' ? 'jpg' : format
  const def = FORMAT_DEFINITIONS[key as Exclude<FormatId, 'unknown'>]
  return def?.mimeTypes[0] ?? 'application/octet-stream'
}
