/** Shared types used by main, preload, and renderer. */

export type OrbState =
  | 'idle'
  | 'hover'
  | 'dragover'
  | 'detecting'
  | 'suggestions'
  | 'converting'
  | 'success'
  | 'error'

export type ThemeMode = 'dark' | 'light' | 'system'
export type LanguageCode = 'en' | 'fa'
export type AnimationIntensity = 'low' | 'medium' | 'high'

export interface WindowPosition {
  x: number
  y: number
  displayId?: number
}

export interface AppSettings {
  startWithSystem: boolean
  alwaysOnTop: boolean
  orbSize: number
  animationIntensity: AnimationIntensity
  defaultOutputDirectory: string
  defaultQuality: number
  language: LanguageCode
  theme: ThemeMode
  globalShortcut: string
  notificationsEnabled: boolean
  resourceUsage: 'balanced' | 'performance' | 'eco'
  windowPosition: WindowPosition | null
  /** Keep Quick Actions menu open until dismissed explicitly. */
  quickActionsPinned: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  startWithSystem: false,
  alwaysOnTop: true,
  orbSize: 120,
  animationIntensity: 'medium',
  defaultOutputDirectory: '',
  defaultQuality: 85,
  language: 'en',
  theme: 'dark',
  globalShortcut: 'CommandOrControl+Shift+O',
  notificationsEnabled: true,
  resourceUsage: 'balanced',
  windowPosition: null,
  quickActionsPinned: false
}

export interface OrbWindowBounds {
  width: number
  height: number
  x?: number
  y?: number
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string }

export interface DroppedFileInfo {
  path: string
  name: string
  size: number
}
