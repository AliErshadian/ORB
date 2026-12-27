import { app, BrowserWindow, Menu } from 'electron'
import { initDatabase, closeDatabase } from './storage/database'
import { markInterruptedJobsFailed } from './storage/historyStore'
import { createOrbWindow, getOrbWindow, showOrbWindow } from './window/orbWindow'
import { createTray, destroyTray } from './tray/trayManager'
import { registerGlobalShortcuts, unregisterGlobalShortcuts } from './shortcuts/globalShortcuts'
import { syncAutoLaunchFromSettings } from './platform/autoLaunch'
import { registerIpcHandlers, unregisterIpcHandlers } from './ipc/handlers'
import { conversionManager } from '../services/conversion/manager'
import { applyEngineRuntime } from '../services/conversion/engineRuntime'
import { jobQueue } from '../services/queue'

// Single-instance lock — floating assistants should not multiply
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showOrbWindow()
  })
}

// Disable hardware acceleration only when needed (optional Linux transparency quirks)
if (process.platform === 'linux' && process.env.ORB_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration()
}

app.whenReady().then(async () => {
  // No application menu — orb is the primary UI
  Menu.setApplicationMenu(null)

  await initDatabase()
  markInterruptedJobsFailed()
  applyEngineRuntime()
  registerIpcHandlers()
  syncAutoLaunchFromSettings()
  createTray()
  registerGlobalShortcuts()
  createOrbWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createOrbWindow()
    } else {
      showOrbWindow()
    }
  })
})

app.on('window-all-closed', () => {
  // Keep running in tray on all platforms
  // User quits explicitly via tray or shortcut
})

app.on('before-quit', () => {
  // Stop in-flight converters so FFmpeg/7-Zip/LibreOffice children are not orphaned.
  try {
    jobQueue.cancelBatch()
  } catch {
    // ignore
  }
  try {
    conversionManager.cancelAll()
  } catch {
    // ignore
  }
  unregisterGlobalShortcuts()
  unregisterIpcHandlers()
  destroyTray()
  closeDatabase()
})

app.on('will-quit', () => {
  unregisterGlobalShortcuts()
})

// Security: deny new-window / navigation from any window
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => {
    event.preventDefault()
  })
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
})

process.on('uncaughtException', (error) => {
  console.error('[ORB] Uncaught exception:', error)
})

process.on('unhandledRejection', (reason) => {
  console.error('[ORB] Unhandled rejection:', reason)
})

export { getOrbWindow }
