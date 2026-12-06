import { contextBridge, ipcRenderer, IpcRendererEvent, webUtils } from 'electron'
import {
  IpcChannels,
  ALLOWED_INVOKE_CHANNELS,
  ALLOWED_PUSH_CHANNELS
} from '../shared/ipc'
import type { AppSettings, IpcResult } from '../shared/types'
import type { DetectedFile, FileAnalysis } from '../services/detection/types'
import type {
  AnyConversionSettings,
  ConversionResult
} from '../services/conversion/types'
import type { FormatId } from '../shared/formats'
import type {
  BatchSnapshot,
  BatchStartPayload,
  HistoryRecord,
  RecentFileRecord
} from '../shared/jobs'
import type { QuickConvertProfile } from '../shared/quickConvert'

function assertInvokeChannel(channel: string): void {
  if (!ALLOWED_INVOKE_CHANNELS.has(channel)) {
    throw new Error(`Blocked IPC invoke channel: ${channel}`)
  }
}

function assertPushChannel(channel: string): void {
  if (!ALLOWED_PUSH_CHANNELS.has(channel)) {
    throw new Error(`Blocked IPC push channel: ${channel}`)
  }
}

async function invoke<T>(channel: string, ...args: unknown[]): Promise<IpcResult<T>> {
  assertInvokeChannel(channel)
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<T>>
}

export interface OrbApi {
  window: {
    getBounds: () => Promise<IpcResult<Electron.Rectangle>>
    setBounds: (bounds: Partial<Electron.Rectangle>) => Promise<IpcResult<Electron.Rectangle>>
    setSize: (mode: 'compact' | 'expanded') => Promise<IpcResult<boolean>>
    minimize: () => Promise<IpcResult<boolean>>
    hide: () => Promise<IpcResult<boolean>>
    show: () => Promise<IpcResult<boolean>>
    close: () => Promise<IpcResult<boolean>>
    resetPosition: () => Promise<IpcResult<boolean>>
    setAlwaysOnTop: (enabled: boolean) => Promise<IpcResult<boolean>>
    startDrag: () => Promise<IpcResult<boolean>>
    endDrag: () => Promise<IpcResult<boolean>>
    getWorkArea: () => Promise<
      IpcResult<Electron.Rectangle & { windowBounds?: Electron.Rectangle }>
    >
  }
  settings: {
    get: () => Promise<IpcResult<AppSettings>>
    set: (partial: Partial<AppSettings>) => Promise<IpcResult<AppSettings>>
    reset: () => Promise<IpcResult<AppSettings>>
  }
  app: {
    getVersion: () => Promise<IpcResult<string>>
    getPlatform: () => Promise<
      IpcResult<{
        platform: NodeJS.Platform
        arch: string
        version: string
        isWayland: boolean
      }>
    >
    quit: () => Promise<IpcResult<boolean>>
    openPath: (filePath: string) => Promise<IpcResult<boolean>>
    openFolder: (dirPath: string) => Promise<IpcResult<boolean>>
    showItemInFolder: (filePath: string) => Promise<IpcResult<boolean>>
  }
  files: {
    getPathForFile: (file: File) => string
    detect: (
      paths: string[],
      mimeHints?: Array<string | undefined>
    ) => Promise<IpcResult<DetectedFile[]>>
    analyze: (
      paths: string[],
      mimeHints?: Array<string | undefined>
    ) => Promise<IpcResult<FileAnalysis[]>>
  }
  conversion: {
    start: (payload: {
      sourcePath: string
      sourceFormat: FormatId
      outputFormat: FormatId
      outputDirectory?: string
      settings?: AnyConversionSettings
    }) => Promise<IpcResult<{ jobId: string; result: ConversionResult }>>
    startBatch: (payload: BatchStartPayload) => Promise<IpcResult<BatchSnapshot>>
    cancel: (jobId: string) => Promise<IpcResult<boolean>>
    cancelBatch: () => Promise<IpcResult<BatchSnapshot>>
    pause: () => Promise<IpcResult<BatchSnapshot>>
    resume: () => Promise<IpcResult<BatchSnapshot>>
    retryFailed: (batchId?: string) => Promise<IpcResult<BatchSnapshot>>
    queueStatus: () => Promise<IpcResult<BatchSnapshot>>
    discardOutput: (filePath: string) => Promise<IpcResult<boolean>>
  }
  history: {
    list: (limit?: number) => Promise<IpcResult<HistoryRecord[]>>
    clear: () => Promise<IpcResult<boolean>>
    delete: (id: string) => Promise<IpcResult<boolean>>
  }
  recent: {
    list: (limit?: number) => Promise<IpcResult<RecentFileRecord[]>>
  }
  dialog: {
    pickDirectory: () => Promise<IpcResult<string | null>>
    pickFiles: () => Promise<IpcResult<string[]>>
    pickFolderFiles: () => Promise<
      IpcResult<{ folderPath: string; files: string[]; truncated: boolean } | null>
    >
    pickZipSources: () => Promise<IpcResult<string[]>>
  }
  archive: {
    resolveSources: (paths: string[]) => Promise<
      IpcResult<
        Array<{ path: string; name: string; isDirectory: boolean; size: number }>
      >
    >
    createZip: (payload: {
      sources: string[]
      outputDirectory?: string
      archiveFileName?: string
      compression?: 'store' | 'fast' | 'normal' | 'maximum'
      preserveStructure?: boolean
      password?: string
    }) => Promise<
      IpcResult<{
        jobId: string
        result: {
          success: boolean
          outputPath?: string
          sourceTotalSize: number
          outputSize?: number
          fileCount: number
          error?: string
          errorCode?: string
          cancelled?: boolean
        }
      }>
    >
    cancelZip: (jobId: string) => Promise<IpcResult<boolean>>
  }
  quickProfile: {
    list: (limit?: number) => Promise<IpcResult<QuickConvertProfile[]>>
  }
  notify: (title: string, body: string) => Promise<IpcResult<boolean>>
  on: (channel: string, listener: (...args: unknown[]) => void) => () => void
}

const api: OrbApi = {
  window: {
    getBounds: () => invoke(IpcChannels.WINDOW_GET_BOUNDS),
    setBounds: (bounds) => invoke(IpcChannels.WINDOW_SET_BOUNDS, bounds),
    setSize: (mode) => invoke(IpcChannels.WINDOW_SET_SIZE, mode),
    minimize: () => invoke(IpcChannels.WINDOW_MINIMIZE),
    hide: () => invoke(IpcChannels.WINDOW_HIDE),
    show: () => invoke(IpcChannels.WINDOW_SHOW),
    close: () => invoke(IpcChannels.WINDOW_CLOSE),
    resetPosition: () => invoke(IpcChannels.WINDOW_RESET_POSITION),
    setAlwaysOnTop: (enabled) => invoke(IpcChannels.WINDOW_SET_ALWAYS_ON_TOP, enabled),
    startDrag: () => invoke(IpcChannels.WINDOW_START_DRAG),
    endDrag: () => invoke(IpcChannels.WINDOW_END_DRAG),
    getWorkArea: () => invoke(IpcChannels.WINDOW_GET_WORK_AREA)
  },
  settings: {
    get: () => invoke(IpcChannels.SETTINGS_GET),
    set: (partial) => invoke(IpcChannels.SETTINGS_SET, partial),
    reset: () => invoke(IpcChannels.SETTINGS_RESET)
  },
  app: {
    getVersion: () => invoke(IpcChannels.APP_GET_VERSION),
    getPlatform: () => invoke(IpcChannels.APP_GET_PLATFORM),
    quit: () => invoke(IpcChannels.APP_QUIT),
    openPath: (filePath) => invoke(IpcChannels.APP_OPEN_PATH, filePath),
    openFolder: (dirPath) => invoke(IpcChannels.APP_OPEN_FOLDER, dirPath),
    showItemInFolder: (filePath) => invoke(IpcChannels.APP_SHOW_ITEM_IN_FOLDER, filePath)
  },
  files: {
    getPathForFile: (file: File) => {
      try {
        return webUtils.getPathForFile(file)
      } catch {
        return ''
      }
    },
    detect: (paths, mimeHints) => invoke(IpcChannels.FILES_DETECT, paths, mimeHints),
    analyze: (paths, mimeHints) => invoke(IpcChannels.FILES_ANALYZE, paths, mimeHints)
  },
  conversion: {
    start: (payload) => invoke(IpcChannels.CONVERSION_START, payload),
    startBatch: (payload) => invoke(IpcChannels.CONVERSION_START_BATCH, payload),
    cancel: (jobId) => invoke(IpcChannels.CONVERSION_CANCEL, jobId),
    cancelBatch: () => invoke(IpcChannels.CONVERSION_CANCEL_BATCH),
    pause: () => invoke(IpcChannels.CONVERSION_PAUSE),
    resume: () => invoke(IpcChannels.CONVERSION_RESUME),
    retryFailed: (batchId) => invoke(IpcChannels.CONVERSION_RETRY_FAILED, batchId),
    queueStatus: () => invoke(IpcChannels.CONVERSION_QUEUE_STATUS),
    discardOutput: (filePath) => invoke(IpcChannels.CONVERSION_DISCARD_OUTPUT, filePath)
  },
  history: {
    list: (limit) => invoke(IpcChannels.HISTORY_LIST, limit),
    clear: () => invoke(IpcChannels.HISTORY_CLEAR),
    delete: (id) => invoke(IpcChannels.HISTORY_DELETE, id)
  },
  recent: {
    list: (limit) => invoke(IpcChannels.RECENT_LIST, limit)
  },
  dialog: {
    pickDirectory: () => invoke(IpcChannels.DIALOG_PICK_DIRECTORY),
    pickFiles: () => invoke(IpcChannels.DIALOG_PICK_FILES),
    pickFolderFiles: () => invoke(IpcChannels.DIALOG_PICK_FOLDER_FILES),
    pickZipSources: () => invoke(IpcChannels.DIALOG_PICK_ZIP_SOURCES)
  },
  archive: {
    resolveSources: (paths) => invoke(IpcChannels.ARCHIVE_RESOLVE_SOURCES, paths),
    createZip: (payload) => invoke(IpcChannels.ARCHIVE_CREATE_ZIP, payload),
    cancelZip: (jobId) => invoke(IpcChannels.ARCHIVE_CANCEL_ZIP, jobId)
  },
  quickProfile: {
    list: (limit) => invoke(IpcChannels.QUICK_PROFILE_LIST, limit)
  },
  notify: (title, body) => invoke(IpcChannels.TRAY_NOTIFY, { title, body }),
  on: (channel, listener) => {
    assertPushChannel(channel)
    const wrapped = (_event: IpcRendererEvent, ...args: unknown[]): void => {
      listener(...args)
    }
    ipcRenderer.on(channel, wrapped)
    return () => {
      ipcRenderer.removeListener(channel, wrapped)
    }
  }
}

contextBridge.exposeInMainWorld('orb', api)

declare global {
  interface Window {
    orb: OrbApi
  }
}
