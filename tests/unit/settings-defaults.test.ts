import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/shared/types'

describe('DEFAULT_SETTINGS', () => {
  it('starts with always-on-top enabled and autostart disabled', () => {
    expect(DEFAULT_SETTINGS.alwaysOnTop).toBe(true)
    expect(DEFAULT_SETTINGS.startWithSystem).toBe(false)
  })

  it('uses a sensible orb size and quality', () => {
    expect(DEFAULT_SETTINGS.orbSize).toBeGreaterThanOrEqual(80)
    expect(DEFAULT_SETTINGS.orbSize).toBeLessThanOrEqual(240)
    expect(DEFAULT_SETTINGS.defaultQuality).toBeGreaterThanOrEqual(1)
    expect(DEFAULT_SETTINGS.defaultQuality).toBeLessThanOrEqual(100)
  })

  it('defaults to English dark theme', () => {
    expect(DEFAULT_SETTINGS.language).toBe('en')
    expect(DEFAULT_SETTINGS.theme).toBe('dark')
  })

  it('defines a global shortcut', () => {
    expect(DEFAULT_SETTINGS.globalShortcut.length).toBeGreaterThan(0)
  })
})
