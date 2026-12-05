import { Tray, Menu, nativeImage, app, Notification } from 'electron'
import { join } from 'path'
import {
  showOrbWindow,
  hideOrbWindow,
  resetOrbPosition,
  getOrbWindow
} from '../window/orbWindow'

let tray: Tray | null = null

function resolveTrayIcon(): Electron.NativeImage {
  const candidates = [
    join(app.getAppPath(), 'resources', 'icons', 'tray.png'),
    join(__dirname, '../../resources/icons/tray.png'),
    join(process.resourcesPath ?? '', 'icons', 'tray.png')
  ]

  for (const path of candidates) {
    try {
      const img = nativeImage.createFromPath(path)
      if (!img.isEmpty()) {
        return process.platform === 'darwin' ? img.resize({ width: 16, height: 16 }) : img
      }
    } catch {
      // try next
    }
  }

  // 16x16 cyan circle fallback (PNG base64)
  const fallbackPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAhElEQVQ4T2NkYGD4z0ABYBzVMKoBBgyg' +
      'gYEygAEGBgYGRkZGRgaQHkZGxv8MDAwMjIyMjP8ZGBgYGBkZGRnAekAaGRkZGRih+hkZGRn+MzAw' +
      'MDAyMjL+Z2BgYGBkZGRkAOkBaWRkZGRkhOpnZGRk+M/AwMDAyMjI+J+BgYGBkZGRkQGkh5GRkZH' +
      'hPwMDAwMAXr0PAbVQF3kAAAAASUVORK5CYII=',
    'base64'
  )
  return nativeImage.createFromBuffer(fallbackPng)
}

export function createTray(): Tray {
  if (tray) return tray

  tray = new Tray(resolveTrayIcon())
  tray.setToolTip('ORB Converter')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show ORB',
      click: () => showOrbWindow()
    },
    {
      label: 'Hide ORB',
      click: () => {
        void hideOrbWindow()
      }
    },
    { type: 'separator' },
    {
      label: 'Reset Position',
      click: () => resetOrbPosition()
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)

  tray.on('double-click', () => {
    const win = getOrbWindow()
    if (win && win.isVisible()) {
      void hideOrbWindow()
    } else {
      showOrbWindow()
    }
  })

  tray.on('click', () => {
    if (process.platform === 'darwin') return
    showOrbWindow()
  })

  return tray
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}

export function notifyTray(title: string, body: string): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({ title, body, silent: false })
  notification.show()
}
