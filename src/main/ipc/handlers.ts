import { ipcMain, shell, app, BrowserWindow, dialog, screen } from 'electron'
import { normalize, isAbsolute, extname, join } from 'path'
import { existsSync, readdirSync, statSync } from 'fs'
import { IpcChannels, ALLOWED_INVOKE_CHANNELS } from '../../shared/ipc'
import { AppSettings, IpcResult, WindowPosition } from '../../shared/types'
import {
  getSettings,
  setSettings,
  resetSettings
} from '../storage/database'
import {
  getOrbWindow,
  hideOrbWindow,
  showOrbWindow,
  resetOrbPosition,
  setOrbAlwaysOnTop,
  setOrbSize,
  expandOrbWindow,
  compactOrbWindow,
  applyNativeTheme,
  beginOrbWindowDrag,
  endOrbWindowDrag
} from '../window/orbWindow'
import { applyAutoLaunch } from '../platform/autoLaunch'
import { updateGlobalShortcut } from '../shortcuts/globalShortcuts'
import { notifyTray } from '../tray/trayManager'
import { setResourceUsageProfile } from '../../services/conversion/resourceProfile'
import { applyEngineRuntime } from '../../services/conversion/engineRuntime'
import { handleFilesDetect, handleFilesAnalyze } from './fileHandlers'
import {
  handleConversionDiscardOutput,
  handleConversionStart,
  handleConversionStartBatch,
  handleConversionCancel,
  handleConversionCancelBatch,
  handleConversionPause,
  handleConversionResume,
  handleConversionRetryFailed,
  handleConversionQueueStatus,
  handleHistoryList,
  handleHistoryClear,
  handleHistoryDelete,
  handleRecentList
} from './conversionHandlers'
import { listQuickConvertProfiles } from '../storage/quickProfileStore'
import { collectSupportedExtensions } from '../../shared/quickConvert'
import { MAX_SELECTED_FILES } from '../../shared/limits'
import {
  handleArchiveCancelZip,
  handleArchiveCreateZip,
  handleArchiveResolveSources
} from './archiveHandlers'

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

function fail(error: string, code?: string): IpcResult<never> {
  return { ok: false, error, code }
}

function assertAllowedChannel(channel: string): void {
  if (!ALLOWED_INVOKE_CHANNELS.has(channel)) {
    throw new Error(`IPC channel not allowed: ${channel}`)
  }
}

const DANGEROUS_OPEN_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.scr',
  '.ps1',
  '.vbs',
  '.js',
  '.jse',
  '.wsf',
  '.wsh',
  '.msh',
  '.reg',
  '.dll',
  '.hta',
  '.lnk',
  '.jar',
  '.msc',
  '.cpl',
  '.url',
  '.sh',
  '.bash',
  '.zsh',
  '.app',
  '.apk',
  '.dmg',
  '.pkg',
  '.deb',
  '.rpm',
  '.msi',
  '.msp',
  '.msu',
  '.vb',
  '.vbe',
  '.ws',
  '.wsc',
  '.psc1',
  '.psm1'
])

function isTrustedRendererUrl(url: string): boolean {
  if (!url) return false
  if (url.startsWith('file:')) return true
  if (app.isPackaged) return false
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    return host === 'localhost' || host === '127.0.0.1' || host === '::1'
  } catch {
    return false
  }
}

/** Require the invoke to come from the ORB window with an approved document URL. */
function assertTrustedSender(event: Electron.IpcMainInvokeEvent): void {
  const orb = getOrbWindow()
  if (!orb || orb.isDestroyed()) {
    throw new Error('ORB window not available')
  }
  if (event.sender.id !== orb.webContents.id) {
    throw new Error('IPC sender is not the ORB window')
  }
  const url = event.sender.getURL()
  // about:blank can appear briefly before the first document commits.
  if (url && url !== 'about:blank' && !isTrustedRendererUrl(url)) {
    throw new Error('IPC sender URL is not trusted')
  }
}

/** Validate that a path is absolute, normalized, and exists as a file. */
function validateExistingFilePath(filePath: unknown): string | null {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.length > 4096) {
    return null
  }
  if (filePath.includes('\0')) return null
  const normalized = normalize(filePath)
  if (!isAbsolute(normalized)) return null
  if (!existsSync(normalized)) return null
  try {
    if (!statSync(normalized).isFile()) return null
  } catch {
    return null
  }
  return normalized
}

/** Validate an existing directory path. */
function validateExistingDirectoryPath(dirPath: unknown): string | null {
  if (typeof dirPath !== 'string' || dirPath.length === 0 || dirPath.length > 4096) {
    return null
  }
  if (dirPath.includes('\0')) return null
  const normalized = normalize(dirPath)
  if (!isAbsolute(normalized)) return null
  if (!existsSync(normalized)) return null
  try {
    if (!statSync(normalized).isDirectory()) return null
  } catch {
    return null
  }
  return normalized
}

/** Validate an output directory path without requiring it to exist yet. */
function validateDirectoryPath(dirPath: unknown): string | null {
  if (typeof dirPath !== 'string' || dirPath.length === 0 || dirPath.length > 4096) {
    return null
  }
  if (dirPath.includes('\0')) return null
  const normalized = normalize(dirPath)
  if (!isAbsolute(normalized)) return null
  return normalized
}

function getSenderWindow(event: Electron.IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender)
}

export function registerIpcHandlers(): void {
  setResourceUsageProfile(getSettings().resourceUsage)
  applyEngineRuntime()

  const handle = (
    channel: string,
    listener: (event: Electron.IpcMainInvokeEvent, ...args: unknown[]) => unknown
  ): void => {
    ipcMain.handle(channel, (event, ...args) => {
      assertAllowedChannel(channel)
      assertTrustedSender(event)
      return listener(event, ...args)
    })
  }

  // --- Window ---
  handle(IpcChannels.WINDOW_GET_BOUNDS, (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    if (!win || win.isDestroyed()) return fail('Window not available', 'NO_WINDOW')
    return ok(win.getBounds())
  })

  handle(IpcChannels.WINDOW_SET_BOUNDS, (event, bounds) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    if (!win || win.isDestroyed()) return fail('Window not available', 'NO_WINDOW')
    if (!bounds || typeof bounds !== 'object') return fail('Invalid bounds', 'INVALID_ARGS')
    const b = bounds as Partial<Electron.Rectangle>
    const current = win.getBounds()
    win.setBounds({
      x: typeof b.x === 'number' ? b.x : current.x,
      y: typeof b.y === 'number' ? b.y : current.y,
      width:
        typeof b.width === 'number' ? Math.max(120, Math.min(b.width, 900)) : current.width,
      height:
        typeof b.height === 'number' ? Math.max(120, Math.min(b.height, 900)) : current.height
    })
    return ok(win.getBounds())
  })

  handle(IpcChannels.WINDOW_SET_SIZE, (_event, mode) => {
    if (mode === 'expanded') expandOrbWindow()
    else compactOrbWindow()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_MINIMIZE, (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    if (!win || win.isDestroyed()) return fail('Window not available', 'NO_WINDOW')
    win.minimize()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_HIDE, async () => {
    await hideOrbWindow()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_SHOW, () => {
    showOrbWindow()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_CLOSE, async () => {
    await hideOrbWindow()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_RESET_POSITION, () => {
    resetOrbPosition()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_SET_ALWAYS_ON_TOP, (_event, enabled) => {
    if (typeof enabled !== 'boolean') return fail('Invalid argument', 'INVALID_ARGS')
    setOrbAlwaysOnTop(enabled)
    setSettings({ alwaysOnTop: enabled })
    return ok(true)
  })

  handle(IpcChannels.WINDOW_START_DRAG, () => {
    beginOrbWindowDrag()
    return ok(true)
  })

  handle(IpcChannels.WINDOW_END_DRAG, () => {
    endOrbWindowDrag()
    return ok(true)
  })

  // --- Settings ---
  handle(IpcChannels.SETTINGS_GET, () => {
    return ok(getSettings())
  })

  handle(IpcChannels.SETTINGS_SET, (_event, partialRaw) => {
      const partial = partialRaw as Partial<AppSettings>
      if (!partial || typeof partial !== 'object') {
        return fail('Invalid settings payload', 'INVALID_ARGS')
      }

      const sanitized: Partial<AppSettings> = {}

      if (typeof partial.startWithSystem === 'boolean') {
        sanitized.startWithSystem = partial.startWithSystem
      }
      if (typeof partial.alwaysOnTop === 'boolean') {
        sanitized.alwaysOnTop = partial.alwaysOnTop
      }
      if (typeof partial.orbSize === 'number' && partial.orbSize >= 80 && partial.orbSize <= 240) {
        sanitized.orbSize = Math.round(partial.orbSize)
      }
      if (
        partial.animationIntensity === 'low' ||
        partial.animationIntensity === 'medium' ||
        partial.animationIntensity === 'high'
      ) {
        sanitized.animationIntensity = partial.animationIntensity
      }
      if (typeof partial.defaultOutputDirectory === 'string') {
        const dir = validateDirectoryPath(partial.defaultOutputDirectory)
        if (dir) sanitized.defaultOutputDirectory = dir
        else if (partial.defaultOutputDirectory === '') {
          sanitized.defaultOutputDirectory = ''
        }
      }
      if (
        typeof partial.defaultQuality === 'number' &&
        partial.defaultQuality >= 1 &&
        partial.defaultQuality <= 100
      ) {
        sanitized.defaultQuality = Math.round(partial.defaultQuality)
      }
      if (partial.language === 'en' || partial.language === 'fa') {
        sanitized.language = partial.language
      }
      if (
        partial.theme === 'dark' ||
        partial.theme === 'light' ||
        partial.theme === 'system'
      ) {
        sanitized.theme = partial.theme
      }
      if (
        typeof partial.globalShortcut === 'string' &&
        partial.globalShortcut.length > 0 &&
        partial.globalShortcut.length < 64
      ) {
        sanitized.globalShortcut = partial.globalShortcut
      }
      if (typeof partial.notificationsEnabled === 'boolean') {
        sanitized.notificationsEnabled = partial.notificationsEnabled
      }
      if (
        partial.resourceUsage === 'balanced' ||
        partial.resourceUsage === 'performance' ||
        partial.resourceUsage === 'eco'
      ) {
        sanitized.resourceUsage = partial.resourceUsage
      }
      if (typeof partial.quickActionsPinned === 'boolean') {
        sanitized.quickActionsPinned = partial.quickActionsPinned
      }
      if (partial.windowPosition === null) {
        sanitized.windowPosition = null
      } else if (partial.windowPosition && typeof partial.windowPosition === 'object') {
        const pos = partial.windowPosition as WindowPosition
        if (typeof pos.x === 'number' && typeof pos.y === 'number') {
          sanitized.windowPosition = {
            x: pos.x,
            y: pos.y,
            displayId: typeof pos.displayId === 'number' ? pos.displayId : undefined
          }
        }
      }

      const next = setSettings(sanitized)

      if (sanitized.alwaysOnTop !== undefined) {
        setOrbAlwaysOnTop(sanitized.alwaysOnTop)
      }
      if (sanitized.orbSize !== undefined) {
        setOrbSize(sanitized.orbSize)
      }
      if (sanitized.startWithSystem !== undefined) {
        applyAutoLaunch(sanitized.startWithSystem)
      }
      if (sanitized.globalShortcut !== undefined) {
        updateGlobalShortcut(sanitized.globalShortcut)
      }
      if (sanitized.theme !== undefined) {
        applyNativeTheme(sanitized.theme)
      }
      if (sanitized.resourceUsage !== undefined) {
        setResourceUsageProfile(sanitized.resourceUsage)
        applyEngineRuntime()
      }

      return ok(next)
  })

  handle(IpcChannels.SETTINGS_RESET, () => {
    const settings = resetSettings()
    setOrbAlwaysOnTop(settings.alwaysOnTop)
    setOrbSize(settings.orbSize)
    applyAutoLaunch(settings.startWithSystem)
    updateGlobalShortcut(settings.globalShortcut)
    applyNativeTheme(settings.theme)
    setResourceUsageProfile(settings.resourceUsage)
    applyEngineRuntime()
    return ok(settings)
  })

  handle(IpcChannels.DIALOG_PICK_DIRECTORY, async (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory', 'createDirectory'],
      title: 'Choose output folder'
    }
    // also used as "Add folder to ZIP" when caller wants a directory path only
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return ok<string | null>(null)
    }
    const dir = validateDirectoryPath(result.filePaths[0])
    if (!dir) return fail('Invalid directory', 'INVALID_PATH')
    return ok(dir)
  })

  handle(IpcChannels.DIALOG_PICK_FILES, async (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    const extensions = collectSupportedExtensions().map((ext) => ext.replace(/^\./, ''))
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      title: 'Add files to ORB',
      filters: [
        { name: 'Supported files', extensions },
        { name: 'All files', extensions: ['*'] }
      ]
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return ok<string[]>([])
    }
    const paths: string[] = []
    for (const filePath of result.filePaths.slice(0, MAX_SELECTED_FILES)) {
      const valid = validateExistingFilePath(filePath)
      if (valid) paths.push(valid)
    }
    return ok(paths)
  })

  handle(IpcChannels.DIALOG_PICK_ZIP_SOURCES, async (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    // Prefer multi file pick; folders via separate openDirectory when user chooses Add Folder.
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      title: 'Add files to ZIP'
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return ok<string[]>([])
    }
    return ok(result.filePaths.slice(0, MAX_SELECTED_FILES))
  })

  handle(IpcChannels.DIALOG_PICK_FOLDER_FILES, async (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory'],
      title: 'Open folder (top-level files only)'
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return ok<{ folderPath: string; files: string[]; truncated: boolean } | null>(null)
    }
    const folderPath = validateExistingDirectoryPath(result.filePaths[0])
    if (!folderPath) return fail('Invalid directory', 'INVALID_PATH')

    const allowed = new Set(collectSupportedExtensions())
    const maxFiles = MAX_SELECTED_FILES
    const files: string[] = []
    let truncated = false
    try {
      const entries = readdirSync(folderPath)
      for (const name of entries) {
        if (files.length >= maxFiles) {
          truncated = true
          break
        }
        const full = join(folderPath, name)
        let st
        try {
          st = statSync(full)
        } catch {
          continue
        }
        if (!st.isFile()) continue
        const ext = extname(name).toLowerCase()
        if (!allowed.has(ext)) continue
        files.push(full)
      }
    } catch (error) {
      return fail(
        error instanceof Error ? error.message : 'Failed to read folder',
        'FOLDER_READ_FAILED'
      )
    }

    return ok({
      folderPath,
      files,
      truncated
    })
  })

  handle(IpcChannels.QUICK_PROFILE_LIST, (_event, limit) => {
    const n = typeof limit === 'number' && Number.isFinite(limit) ? Math.round(limit) : 20
    return ok(listQuickConvertProfiles(n))
  })

  handle(IpcChannels.WINDOW_GET_WORK_AREA, (event) => {
    const win = getSenderWindow(event) ?? getOrbWindow()
    if (!win || win.isDestroyed()) {
      const work = screen.getPrimaryDisplay().workArea
      return ok(work)
    }
    const bounds = win.getBounds()
    const display = screen.getDisplayMatching(bounds)
    return ok({
      ...display.workArea,
      windowBounds: bounds
    })
  })

  // --- App ---
  handle(IpcChannels.APP_GET_VERSION, () => {
    return ok(app.getVersion())
  })

  handle(IpcChannels.APP_GET_PLATFORM, () => {
    return ok({
      platform: process.platform,
      arch: process.arch,
      version: process.getSystemVersion?.() ?? 'unknown',
      isWayland: process.platform === 'linux' && !!process.env.WAYLAND_DISPLAY
    })
  })

  handle(IpcChannels.APP_QUIT, () => {
    app.quit()
    return ok(true)
  })

  handle(IpcChannels.APP_OPEN_PATH, async (_event, filePath) => {
    const valid = validateExistingFilePath(filePath)
    if (!valid) return fail('Invalid or missing file path', 'INVALID_PATH')
    if (DANGEROUS_OPEN_EXTENSIONS.has(extname(valid).toLowerCase())) {
      return fail('Opening executable or script paths is not allowed', 'UNSAFE_PATH')
    }
    const error = await shell.openPath(valid)
    if (error) return fail(error, 'OPEN_FAILED')
    return ok(true)
  })

  handle(IpcChannels.APP_OPEN_FOLDER, async (_event, dirPath) => {
    const valid = validateExistingDirectoryPath(dirPath)
    if (!valid) return fail('Invalid or missing directory', 'INVALID_PATH')
    const error = await shell.openPath(valid)
    if (error) return fail(error, 'OPEN_FAILED')
    return ok(true)
  })

  handle(IpcChannels.APP_SHOW_ITEM_IN_FOLDER, (_event, filePath) => {
    const valid = validateExistingFilePath(filePath)
    if (!valid) return fail('Invalid or missing file path', 'INVALID_PATH')
    shell.showItemInFolder(valid)
    return ok(true)
  })

  handle(IpcChannels.TRAY_NOTIFY, (_event, payloadRaw) => {
    const payload = payloadRaw as { title?: string; body?: string }
    if (!payload || typeof payload.title !== 'string' || typeof payload.body !== 'string') {
      return fail('Invalid notification payload', 'INVALID_ARGS')
    }
    if (!getSettings().notificationsEnabled) return ok(false)
    notifyTray(payload.title.slice(0, 120), payload.body.slice(0, 500))
    return ok(true)
  })

  handle(IpcChannels.FILES_DETECT, (_event, paths, mimeHints) => {
    return handleFilesDetect(
      paths as string[],
      mimeHints as Array<string | undefined> | undefined
    )
  })

  handle(IpcChannels.FILES_ANALYZE, async (_event, paths, mimeHints) => {
    return handleFilesAnalyze(
      paths as string[],
      mimeHints as Array<string | undefined> | undefined
    )
  })

  handle(IpcChannels.CONVERSION_START, async (_event, payload) => {
    return handleConversionStart(payload)
  })

  handle(IpcChannels.CONVERSION_START_BATCH, (_event, payload) => {
    return handleConversionStartBatch(payload)
  })

  handle(IpcChannels.CONVERSION_CANCEL, (_event, jobId) => {
    return handleConversionCancel(jobId as string)
  })

  handle(IpcChannels.CONVERSION_CANCEL_BATCH, () => {
    return handleConversionCancelBatch()
  })

  handle(IpcChannels.CONVERSION_PAUSE, () => {
    return handleConversionPause()
  })

  handle(IpcChannels.CONVERSION_RESUME, () => {
    return handleConversionResume()
  })

  handle(IpcChannels.CONVERSION_RETRY_FAILED, (_event, batchId) => {
    return handleConversionRetryFailed(batchId as string | undefined)
  })

  handle(IpcChannels.CONVERSION_QUEUE_STATUS, () => {
    return handleConversionQueueStatus()
  })

  handle(IpcChannels.CONVERSION_DISCARD_OUTPUT, (_event, filePath) => {
    return handleConversionDiscardOutput(filePath)
  })

  handle(IpcChannels.ARCHIVE_RESOLVE_SOURCES, (_event, paths) => {
    return handleArchiveResolveSources(paths)
  })

  handle(IpcChannels.ARCHIVE_CREATE_ZIP, async (_event, payload) => {
    return handleArchiveCreateZip(payload)
  })

  handle(IpcChannels.ARCHIVE_CANCEL_ZIP, (_event, jobId) => {
    return handleArchiveCancelZip(jobId)
  })

  handle(IpcChannels.HISTORY_LIST, (_event, limit) => {
    return handleHistoryList(limit as number | undefined)
  })

  handle(IpcChannels.HISTORY_CLEAR, () => {
    return handleHistoryClear()
  })

  handle(IpcChannels.HISTORY_DELETE, (_event, id) => {
    return handleHistoryDelete(id as string)
  })

  handle(IpcChannels.RECENT_LIST, (_event, limit) => {
    return handleRecentList(limit as number | undefined)
  })
}

export function unregisterIpcHandlers(): void {
  for (const channel of ALLOWED_INVOKE_CHANNELS) {
    ipcMain.removeHandler(channel)
  }
}
