import { describe, expect, it } from 'vitest'
import {
  layoutRadialActions,
  preferRadialStartAngle,
  type QuickActionId,
  type QuickConvertProfile
} from '../../src/shared/quickConvert'
import { matchQuickConvertProfile } from '../../src/services/conversion/quickConvertMatch'
import { ALLOWED_INVOKE_CHANNELS, IpcChannels } from '../../src/shared/ipc'
import { DEFAULT_SETTINGS } from '../../src/shared/types'

function profile(
  partial: Partial<QuickConvertProfile> &
    Pick<QuickConvertProfile, 'sourceFormat' | 'outputFormat' | 'sourceCategory'>
): QuickConvertProfile {
  return {
    id: partial.id ?? 'p1',
    settings: partial.settings ?? {},
    createdAt: partial.createdAt ?? '2026-01-02T00:00:00.000Z',
    ...partial
  }
}

describe('layoutRadialActions', () => {
  it('places items evenly around the center as offsets', () => {
    const ids: QuickActionId[] = [
      'addFiles',
      'openFolder',
      'history',
      'quickConvert',
      'recentFiles',
      'settings',
      'pin',
      'hide'
    ]
    const layouts = layoutRadialActions(ids, {
      radius: 140,
      viewportWidth: 420,
      viewportHeight: 420,
      buttonRadius: 28
    })
    expect(layouts).toHaveLength(8)
    // First item at top (start -90°)
    expect(layouts[0].x).toBeCloseTo(0, 5)
    expect(layouts[0].y).toBeCloseTo(-140, 5)
    // Equal spacing: angle step 45°
    expect(layouts[1].angleDeg - layouts[0].angleDeg).toBeCloseTo(45, 5)
  })

  it('shrinks radius so buttons stay inside a small viewport', () => {
    const layouts = layoutRadialActions(['addFiles', 'hide'], {
      radius: 200,
      viewportWidth: 200,
      viewportHeight: 200,
      buttonRadius: 28
    })
    const max = Math.max(
      ...layouts.map((item) => Math.hypot(item.x, item.y))
    )
    // 200/2 - 28 - 8 = 64
    expect(max).toBeLessThanOrEqual(64 + 0.01)
  })

  it('maps edge preference to a start angle', () => {
    expect(preferRadialStartAngle('auto')).toBe(-90)
    expect(preferRadialStartAngle('right')).toBe(-20)
    expect(preferRadialStartAngle('left')).toBe(160)
  })
})

describe('matchQuickConvertProfile', () => {
  it('returns the newest exact source-format match', () => {
    const profiles = [
      profile({
        id: 'old',
        sourceCategory: 'image',
        sourceFormat: 'png',
        outputFormat: 'webp',
        createdAt: '2026-01-01T00:00:00.000Z'
      }),
      profile({
        id: 'new',
        sourceCategory: 'image',
        sourceFormat: 'png',
        outputFormat: 'jpg',
        createdAt: '2026-02-01T00:00:00.000Z'
      })
    ]
    expect(matchQuickConvertProfile('png', profiles)?.id).toBe('new')
  })

  it('falls back to a compatible same-category profile', () => {
    const profiles = [
      profile({
        id: 'jpg-webp',
        sourceCategory: 'image',
        sourceFormat: 'jpg',
        outputFormat: 'webp',
        createdAt: '2026-03-01T00:00:00.000Z'
      })
    ]
    expect(matchQuickConvertProfile('png', profiles)?.id).toBe('jpg-webp')
  })

  it('returns null when no profile is compatible', () => {
    const profiles = [
      profile({
        id: 'audio',
        sourceCategory: 'audio',
        sourceFormat: 'wav',
        outputFormat: 'mp3'
      })
    ]
    expect(matchQuickConvertProfile('png', profiles)).toBeNull()
  })
})

describe('Quick Actions IPC + settings', () => {
  it('allowlists dialog and profile channels', () => {
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.DIALOG_PICK_FILES)).toBe(true)
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.DIALOG_PICK_FOLDER_FILES)).toBe(
      true
    )
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.QUICK_PROFILE_LIST)).toBe(true)
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.WINDOW_GET_WORK_AREA)).toBe(true)
  })

  it('defaults quickActionsPinned to false', () => {
    expect(DEFAULT_SETTINGS.quickActionsPinned).toBe(false)
  })
})
