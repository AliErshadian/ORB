import { app } from 'electron'
import { getSettings, setSetting } from '../storage/database'

/**
 * Configure OS login item / autostart.
 * Linux support varies by desktop environment; Electron's login item
 * API primarily covers Windows and macOS.
 */
export function applyAutoLaunch(enabled?: boolean): void {
  const shouldEnable = enabled ?? getSettings().startWithSystem

  try {
    if (process.platform === 'linux') {
      // Electron login items on Linux are limited; store preference and
      // document .desktop Autostart for packaging.
      setSetting('startWithSystem', shouldEnable)
      return
    }

    app.setLoginItemSettings({
      openAtLogin: shouldEnable,
      openAsHidden: true,
      path: process.execPath,
      args: app.isPackaged ? [] : ['--orb-autostart']
    })
    setSetting('startWithSystem', shouldEnable)
  } catch (error) {
    console.warn('[ORB] Failed to update auto-launch settings:', error)
  }
}

export function syncAutoLaunchFromSettings(): void {
  applyAutoLaunch(getSettings().startWithSystem)
}

export function isAutoLaunchEnabled(): boolean {
  if (process.platform === 'linux') {
    return getSettings().startWithSystem
  }
  try {
    return app.getLoginItemSettings().openAtLogin
  } catch {
    return getSettings().startWithSystem
  }
}
