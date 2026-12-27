/** Canonical format identifiers used across detection, recommendation, and conversion. */

export type FormatCategory =
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'archive'
  | 'unknown'

export type FormatId =
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp'
  | 'avif'
  | 'heic'
  | 'tiff'
  | 'bmp'
  | 'gif'
  | 'svg'
  | 'mp4'
  | 'mov'
  | 'mkv'
  | 'webm'
  | 'avi'
  | 'mp3'
  | 'wav'
  | 'flac'
  | 'aac'
  | 'ogg'
  | 'm4a'
  | 'pdf'
  | 'docx'
  | 'odt'
  | 'txt'
  | 'xlsx'
  | 'csv'
  | 'pptx'
  | 'zip'
  | '7z'
  | 'tar'
  | 'gz'
  | 'rar'
  | 'unknown'

export interface FormatDefinition {
  id: FormatId
  category: FormatCategory
  label: string
  mimeTypes: string[]
  extensions: string[]
}

export const FORMAT_DEFINITIONS: Record<Exclude<FormatId, 'unknown'>, FormatDefinition> = {
  png: {
    id: 'png',
    category: 'image',
    label: 'PNG',
    mimeTypes: ['image/png'],
    extensions: ['.png']
  },
  jpg: {
    id: 'jpg',
    category: 'image',
    label: 'JPG',
    mimeTypes: ['image/jpeg'],
    extensions: ['.jpg', '.jpeg']
  },
  jpeg: {
    id: 'jpeg',
    category: 'image',
    label: 'JPEG',
    mimeTypes: ['image/jpeg'],
    extensions: ['.jpeg', '.jpg']
  },
  webp: {
    id: 'webp',
    category: 'image',
    label: 'WebP',
    mimeTypes: ['image/webp'],
    extensions: ['.webp']
  },
  avif: {
    id: 'avif',
    category: 'image',
    label: 'AVIF',
    mimeTypes: ['image/avif'],
    extensions: ['.avif']
  },
  heic: {
    id: 'heic',
    category: 'image',
    label: 'HEIC',
    mimeTypes: [
      'image/heic',
      'image/heif',
      'image/heic-sequence',
      'image/heif-sequence'
    ],
    extensions: ['.heic', '.heif', '.hif']
  },
  tiff: {
    id: 'tiff',
    category: 'image',
    label: 'TIFF',
    mimeTypes: ['image/tiff'],
    extensions: ['.tif', '.tiff']
  },
  bmp: {
    id: 'bmp',
    category: 'image',
    label: 'BMP',
    mimeTypes: ['image/bmp', 'image/x-bmp'],
    extensions: ['.bmp']
  },
  gif: {
    id: 'gif',
    category: 'image',
    label: 'GIF',
    mimeTypes: ['image/gif'],
    extensions: ['.gif']
  },
  svg: {
    id: 'svg',
    category: 'image',
    label: 'SVG',
    mimeTypes: ['image/svg+xml'],
    extensions: ['.svg']
  },
  mp4: {
    id: 'mp4',
    category: 'video',
    label: 'MP4',
    mimeTypes: ['video/mp4'],
    extensions: ['.mp4', '.m4v']
  },
  mov: {
    id: 'mov',
    category: 'video',
    label: 'MOV',
    mimeTypes: ['video/quicktime'],
    extensions: ['.mov']
  },
  mkv: {
    id: 'mkv',
    category: 'video',
    label: 'MKV',
    mimeTypes: ['video/x-matroska'],
    extensions: ['.mkv']
  },
  webm: {
    id: 'webm',
    category: 'video',
    label: 'WebM',
    mimeTypes: ['video/webm'],
    extensions: ['.webm']
  },
  avi: {
    id: 'avi',
    category: 'video',
    label: 'AVI',
    mimeTypes: ['video/x-msvideo', 'video/avi'],
    extensions: ['.avi']
  },
  mp3: {
    id: 'mp3',
    category: 'audio',
    label: 'MP3',
    mimeTypes: ['audio/mpeg', 'audio/mp3'],
    extensions: ['.mp3']
  },
  wav: {
    id: 'wav',
    category: 'audio',
    label: 'WAV',
    mimeTypes: ['audio/wav', 'audio/x-wav', 'audio/wave'],
    extensions: ['.wav']
  },
  flac: {
    id: 'flac',
    category: 'audio',
    label: 'FLAC',
    mimeTypes: ['audio/flac', 'audio/x-flac'],
    extensions: ['.flac']
  },
  aac: {
    id: 'aac',
    category: 'audio',
    label: 'AAC',
    mimeTypes: ['audio/aac'],
    extensions: ['.aac']
  },
  ogg: {
    id: 'ogg',
    category: 'audio',
    label: 'OGG',
    mimeTypes: ['audio/ogg', 'application/ogg'],
    extensions: ['.ogg', '.oga']
  },
  m4a: {
    id: 'm4a',
    category: 'audio',
    label: 'M4A',
    mimeTypes: ['audio/mp4', 'audio/x-m4a'],
    extensions: ['.m4a']
  },
  pdf: {
    id: 'pdf',
    category: 'document',
    label: 'PDF',
    mimeTypes: ['application/pdf'],
    extensions: ['.pdf']
  },
  docx: {
    id: 'docx',
    category: 'document',
    label: 'DOCX',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ],
    extensions: ['.docx']
  },
  odt: {
    id: 'odt',
    category: 'document',
    label: 'ODT',
    mimeTypes: ['application/vnd.oasis.opendocument.text'],
    extensions: ['.odt']
  },
  txt: {
    id: 'txt',
    category: 'document',
    label: 'TXT',
    mimeTypes: ['text/plain'],
    extensions: ['.txt']
  },
  xlsx: {
    id: 'xlsx',
    category: 'document',
    label: 'XLSX',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ],
    extensions: ['.xlsx']
  },
  csv: {
    id: 'csv',
    category: 'document',
    label: 'CSV',
    mimeTypes: ['text/csv', 'application/csv'],
    extensions: ['.csv']
  },
  pptx: {
    id: 'pptx',
    category: 'document',
    label: 'PPTX',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ],
    extensions: ['.pptx']
  },
  zip: {
    id: 'zip',
    category: 'archive',
    label: 'ZIP',
    mimeTypes: ['application/zip', 'application/x-zip-compressed'],
    extensions: ['.zip']
  },
  '7z': {
    id: '7z',
    category: 'archive',
    label: '7Z',
    mimeTypes: ['application/x-7z-compressed'],
    extensions: ['.7z']
  },
  tar: {
    id: 'tar',
    category: 'archive',
    label: 'TAR',
    mimeTypes: ['application/x-tar'],
    extensions: ['.tar']
  },
  gz: {
    id: 'gz',
    category: 'archive',
    label: 'GZ',
    mimeTypes: ['application/gzip', 'application/x-gzip'],
    extensions: ['.gz']
  },
  rar: {
    id: 'rar',
    category: 'archive',
    label: 'RAR',
    mimeTypes: ['application/vnd.rar', 'application/x-rar-compressed'],
    extensions: ['.rar']
  }
}

export function normalizeFormatId(id: string): FormatId {
  const lower = id.toLowerCase()
  if (lower === 'jpeg') return 'jpg'
  if (lower === 'heif' || lower === 'hif') return 'heic'
  if (lower in FORMAT_DEFINITIONS) {
    return lower as FormatId
  }
  return 'unknown'
}
