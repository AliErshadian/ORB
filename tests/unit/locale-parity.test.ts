import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

function loadLocale(name: 'en' | 'fa'): unknown {
  const path = resolve(__dirname, `../../src/renderer/i18n/locales/${name}.json`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

function flattenKeys(value: unknown, prefix = ''): string[] {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? [prefix] : []
  }

  return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) => {
    const next = prefix ? `${prefix}.${key}` : key
    if (nested != null && typeof nested === 'object' && !Array.isArray(nested)) {
      return flattenKeys(nested, next)
    }
    return [next]
  })
}

describe('locale parity', () => {
  it('keeps English and Persian translation keys in sync', () => {
    const enKeys = flattenKeys(loadLocale('en')).sort()
    const faKeys = flattenKeys(loadLocale('fa')).sort()
    expect(faKeys).toEqual(enKeys)
  })

  it('covers settings, about, and menu namespaces', () => {
    const keys = new Set(flattenKeys(loadLocale('en')))
    expect(keys.has('menu.settings')).toBe(true)
    expect(keys.has('menu.about')).toBe(true)
    expect(keys.has('appSettings.language')).toBe(true)
    expect(keys.has('appSettings.theme')).toBe(true)
    expect(keys.has('about.privacy')).toBe(true)
  })
})
