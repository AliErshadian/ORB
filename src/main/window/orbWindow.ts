import { BrowserWindow, screen, nativeTheme, Rectangle, app } from 'electron'
import { join } from 'path'
import {
  getSettings,
  saveWindowPosition,
  getWindowPosition
} from '../storage/database'
import type { AppSettings } from '../../shared/types'
import { resolveAllowedRendererUrl } from './rendererUrl'

const COMPACT_SIZE = 128
const EXPANDED_SIZE = 420

/** Tracks UI mode so orb-size changes do not crush an open settings panel. */
let windowMode: 'compact' | 'expanded' = 'compact'

let orbWindow: BrowserWindow | null = null
let positionSaveTimer: ReturnType<typeof setTimeout> | null = null

function resolvePreloadPath(): string {
  return join(__dirname, '../preload/index.js')
}

function resolveRendererUrl(): string | null {
  return resolveAllowedRendererUrl(process.env.ELECTRON_RENDERER_URL, app.isPackaged)
}

function resolveRendererFile(): string {
  return join(__dirname, '../renderer/index.html')
}

function clampToDisplay(bounds: Rectangle): Rectangle {
  const display = screen.getDisplayMatching(bounds)
  const work = display.workArea
  const width = Math.min(bounds.width, work.width)
  const height = Math.min(bounds.height, work.height)
  const x = Math.min(Math.max(bounds.x, work.x), work.x + work.width - width)
  const y = Math.min(Math.max(bounds.y, work.y), work.y + work.height - height)
  return { x, y, width, height }
}

function getInitialBounds(settings: AppSettings): Rectangle {
  const size = Math.max(settings.orbSize + 8, COMPACT_SIZE)
  const saved = getWindowPosition()

  if (saved) {
    return clampToDisplay({
      x: saved.x,
      y: saved.y,
      width: size,
      height: size
    })
  }

  const primary = screen.getPrimaryDisplay().workArea
  return {
    x: Math.round(primary.x + primary.width - size - 48),
    y: Math.round(primary.y + primary.height - size - 48),
    width: size,
    height: size
  }
}

function schedulePositionSave(win: BrowserWindow): void {
  if (positionSaveTimer) clearTimeout(positionSaveTimer)
  positionSaveTimer = setTimeout(() => {
    if (win.isDestroyed()) return
    const [x, y] = win.getPosition()
    const nearest = screen.getDisplayNearestPoint({ x, y })
    saveWindowPosition({ x, y, displayId: nearest.id })
  }, 400)
}

/**
 * Create the floating transparent orb window.
 *
 * Platform notes:
 * - Windows: transparent + frameless works well with always-on-top.
 * - macOS: panel type + floating level; visible on all workspaces.
 * - Linux/Wayland: transparent windows and always-on-top may be limited
 *   by the compositor; we still request them and fall back gracefully.
 */
export function createOrbWindow(): BrowserWindow {
  if (orbWindow && !orbWindow.isDestroyed()) {
    return orbWindow
  }

  const settings = getSettings()
  const bounds = getInitialBounds(settings)
  const isLinux = process.platform === 'linux'
  const isWayland = isLinux && !!process.env.WAYLAND_DISPLAY

  orbWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    show: false,
    frame: false,
    transparent: true,
    resizable: true,
    maximizable: false,
    minimizable: true,
    fullscreenable: false,
    skipTaskbar: true,
    // Native shadow draws a visible rectangle around transparent windows.
    hasShadow: false,
    thickFrame: false,
    alwaysOnTop: settings.alwaysOnTop,
    focusable: true,
    type: process.platform === 'darwin' ? 'panel' : undefined,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: resolvePreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  })

  if (settings.alwaysOnTop) {
    if (process.platform === 'darwin') {
      orbWindow.setAlwaysOnTop(true, 'floating')
      orbWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    } else if (isWayland) {
      orbWindow.setAlwaysOnTop(true)
    } else {
      orbWindow.setAlwaysOnTop(true, 'screen-saver')
    }
  }

  orbWindow.setMenuBarVisibility(false)

  orbWindow.once('ready-to-show', () => {
    if (!orbWindow || orbWindow.isDestroyed()) return
    if (process.platform === 'win32') {
      orbWindow.showInactive()
    } else {
      orbWindow.show()
    }
    orbWindow.setOpacity(0)
    fadeIn(orbWindow, 280)
  })

  orbWindow.on('moved', () => {
    if (orbWindow && !orbWindow.isDestroyed()) {
      schedulePositionSave(orbWindow)
    }
  })

  orbWindow.on('resized', () => {
    if (orbWindow && !orbWindow.isDestroyed()) {
      schedulePositionSave(orbWindow)
    }
  })

  orbWindow.on('closed', () => {
    orbWindow = null
  })

  orbWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })
  orbWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  const devUrl = resolveRendererUrl()
  if (devUrl) {
    void orbWindow.loadURL(devUrl)
  } else {
    void orbWindow.loadFile(resolveRendererFile())
  }

  applyNativeTheme(settings.theme)

  return orbWindow
}

export function applyNativeTheme(theme: AppSettings['theme']): void {
  nativeTheme.themeSource = theme === 'system' ? 'system' : theme
}

function fadeIn(win: BrowserWindow, durationMs: number): void {
  const steps = 12
  const interval = durationMs / steps
  let step = 0
  const timer = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(timer)
      return
    }
    step += 1
    win.setOpacity(Math.min(1, step / steps))
    if (step >= steps) clearInterval(timer)
  }, interval)
}

export async function fadeOutAndHide(
  win: BrowserWindow,
  durationMs = 220
): Promise<void> {
  return new Promise((resolve) => {
    const steps = 10
    const interval = durationMs / steps
    let step = 0
    const timer = setInterval(() => {
      if (win.isDestroyed()) {
        clearInterval(timer)
        resolve()
        return
      }
      step += 1
      win.setOpacity(Math.max(0, 1 - step / steps))
      if (step >= steps) {
        clearInterval(timer)
        win.hide()
        win.setOpacity(1)
        resolve()
      }
    }, interval)
  })
}

export function getOrbWindow(): BrowserWindow | null {
  return orbWindow
}

export function showOrbWindow(): void {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) {
    createOrbWindow()
    return
  }
  if (process.platform === 'win32') {
    win.showInactive()
  } else {
    win.show()
  }
}

export async function hideOrbWindow(): Promise<void> {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  await fadeOutAndHide(win)
}

export function setOrbAlwaysOnTop(enabled: boolean): void {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(enabled, 'floating')
  } else {
    win.setAlwaysOnTop(enabled, enabled ? 'screen-saver' : 'normal')
  }
}

function resizeAroundCenter(width: number, height: number): void {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  const [x, y] = win.getPosition()
  const [w, h] = win.getSize()
  const cx = x + w / 2
  const cy = y + h / 2
  win.setBounds(
    clampToDisplay({
      x: Math.round(cx - width / 2),
      y: Math.round(cy - height / 2),
      width,
      height
    }),
    false
  )
}

export function expandOrbWindow(): void {
  windowMode = 'expanded'
  resizeAroundCenter(EXPANDED_SIZE, EXPANDED_SIZE)
}

export function compactOrbWindow(): void {
  windowMode = 'compact'
  const settings = getSettings()
  const size = Math.max(settings.orbSize + 8, COMPACT_SIZE)
  resizeAroundCenter(size, size)
}

export function getOrbWindowMode(): 'compact' | 'expanded' {
  return windowMode
}

export function resetOrbPosition(): void {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  const settings = getSettings()
  const size = Math.max(settings.orbSize + 8, COMPACT_SIZE)
  const primary = screen.getPrimaryDisplay().workArea
  const x = Math.round(primary.x + primary.width - size - 48)
  const y = Math.round(primary.y + primary.height - size - 48)
  win.setBounds({ x, y, width: size, height: size }, true)
  saveWindowPosition({ x, y, displayId: screen.getPrimaryDisplay().id })
}

export function setOrbSize(orbSize: number): void {
  // Keep expanded panels usable — apply the new diameter only in compact mode.
  if (windowMode === 'expanded') return
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  const size = Math.max(orbSize + 8, COMPACT_SIZE)
  const [x, y] = win.getPosition()
  win.setBounds(clampToDisplay({ x, y, width: size, height: size }), true)
}

export async function closeOrbWindowGracefully(): Promise<void> {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  await fadeOutAndHide(win, 180)
  if (!win.isDestroyed()) win.destroy()
}

let dragTimer: ReturnType<typeof setInterval> | null = null
let dragOffset: { x: number; y: number } | null = null

/** Move the frameless window by tracking the cursor (CSS app-region blocks file drops). */
export function beginOrbWindowDrag(): void {
  const win = getOrbWindow()
  if (!win || win.isDestroyed()) return
  const cursor = screen.getCursorScreenPoint()
  const [x, y] = win.getPosition()
  dragOffset = { x: cursor.x - x, y: cursor.y - y }
  if (dragTimer) clearInterval(dragTimer)
  dragTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !dragOffset) {
      endOrbWindowDrag()
      return
    }
    const point = screen.getCursorScreenPoint()
    win.setPosition(point.x - dragOffset.x, point.y - dragOffset.y, false)
  }, 16)
}

export function endOrbWindowDrag(): void {
  if (dragTimer) {
    clearInterval(dragTimer)
    dragTimer = null
  }
  dragOffset = null
}
