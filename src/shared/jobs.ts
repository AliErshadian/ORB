import type { FormatId } from './formats'

export type JobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface QueueJob {
  id: string
  batchId: string
  sourcePath: string
  sourceName: string
  sourceFormat: FormatId
  outputFormat: FormatId
  outputPath: string
  outputDirectory: string
  settings: Record<string, unknown>
  status: JobStatus
  progress: number
  stage?: string
  error?: string
  errorCode?: string
  result?: {
    success: boolean
    outputPath?: string
    sourceSize: number
    outputSize?: number
    durationMs: number
    error?: string
    errorCode?: string
  }
  createdAt: string
  updatedAt: string
}

export interface BatchSnapshot {
  batchId: string | null
  paused: boolean
  jobs: QueueJob[]
  activeJobId: string | null
  completed: number
  failed: number
  cancelled: number
  total: number
}

export interface HistoryRecord {
  id: string
  sourcePath: string
  sourceName: string
  sourceFormat: string
  outputPath: string | null
  outputFormat: string | null
  sourceSize: number | null
  outputSize: number | null
  status: string
  errorMessage: string | null
  durationMs: number | null
  createdAt: string
  completedAt: string | null
}

export interface RecentFileRecord {
  id: number
  path: string
  name: string
  format: string | null
  size: number | null
  lastUsedAt: string
}

export interface BatchStartItem {
  sourcePath: string
  sourceFormat: FormatId
  sourceName?: string
  outputFormat: FormatId
  settings?: Record<string, unknown>
}

export interface BatchStartPayload {
  items: BatchStartItem[]
  outputDirectory?: string
}
