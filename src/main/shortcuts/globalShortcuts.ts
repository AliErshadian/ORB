import { globalShortcut, app } from 'electron'
import { getSettings } from '../storage/database'
import { getOrbWindow, showOrbWindow, hideOrbWindow } from '../window/orbWindow'

let registeredShortcut: string | null = null

function toggleOrbVisibility(): void {
  const win = getOrbWindow()
  if (win && !win.isDestroyed() && win.isVisible()) {
    void hideOrbWindow()
  } else {
    showOrbWindow()
  }
}

export function registerGlobalShortcuts(): boolean {
  unregisterGlobalShortcuts()

  const shortcut = getSettings().globalShortcut || 'CommandOrControl+Shift+O'

  try {
    const ok = globalShortcut.register(shortcut, toggleOrbVisibility)
    if (ok) {
      registeredShortcut = shortcut
      return true
    }
    console.warn(`[ORB] Failed to register global shortcut: ${shortcut}`)
    return false
  } catch (error) {
    console.warn('[ORB] Global shortcut registration error:', error)
    return false
  }
}

export function unregisterGlobalShortcuts(): void {
  if (registeredShortcut) {
    try {
      globalShortcut.unregister(registeredShortcut)
    } catch {
      // ignore
    }
    registeredShortcut = null
  }
  globalShortcut.unregisterAll()
}

export function updateGlobalShortcut(shortcut: string): boolean {
  unregisterGlobalShortcuts()
  try {
    const ok = globalShortcut.register(shortcut, toggleOrbVisibility)
    if (ok) {
      registeredShortcut = shortcut
      return true
    }
    // Fall back to previous default
    return registerGlobalShortcuts()
  } catch {
    return registerGlobalShortcuts()
  }
}

app.on('will-quit', () => {
  unregisterGlobalShortcuts()
})
