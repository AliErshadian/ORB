import type { FormatCategory, FormatId } from './formats'
import { FORMAT_DEFINITIONS } from './formats'

export interface QuickConvertProfile {
  id: string
  sourceCategory: FormatCategory
  sourceFormat: FormatId
  outputFormat: FormatId
  settings: Record<string, unknown>
  createdAt: string
}

export function collectSupportedExtensions(): string[] {
  const set = new Set<string>()
  for (const def of Object.values(FORMAT_DEFINITIONS)) {
    for (const ext of def.extensions) {
      set.add(ext.toLowerCase())
    }
  }
  return [...set].sort()
}

export type QuickActionId =
  | 'addFiles'
  | 'openFolder'
  | 'history'
  | 'quickConvert'
  | 'recentFiles'
  | 'settings'
  | 'pin'
  | 'hide'

export interface RadialItemLayout {
  id: QuickActionId
  angleDeg: number
  /** Offset from center along X (px). */
  x: number
  /** Offset from center along Y (px). */
  y: number
}

/**
 * Evenly space actions on a circle around the orb.
 * Coordinates are offsets from the center (not absolute viewport points).
 * Radius is reduced so every button stays inside the viewport with padding.
 */
export function layoutRadialActions(
  ids: QuickActionId[],
  options: {
    radius: number
    viewportWidth: number
    viewportHeight: number
    buttonRadius: number
    /** Rotate the whole ring (degrees). Default -90 puts the first item on top. */
    startAngleDeg?: number
  }
): RadialItemLayout[] {
  const n = ids.length
  if (n === 0) return []

  const pad = options.buttonRadius + 8
  const maxRadiusX = Math.max(0, options.viewportWidth / 2 - pad)
  const maxRadiusY = Math.max(0, options.viewportHeight / 2 - pad)
  const radius = Math.min(options.radius, maxRadiusX, maxRadiusY)

  const startDeg = options.startAngleDeg ?? -90
  const step = 360 / n

  return ids.map((id, index) => {
    const angleDeg = startDeg + index * step
    const rad = (angleDeg * Math.PI) / 180
    return {
      id,
      angleDeg,
      x: Math.cos(rad) * radius,
      y: Math.sin(rad) * radius
    }
  })
}

/**
 * Pick a ring rotation that biases items away from the nearest screen edge.
 */
export function preferRadialStartAngle(
  preferSide: 'left' | 'right' | 'top' | 'bottom' | 'auto'
): number {
  switch (preferSide) {
    case 'right':
      return -20
    case 'left':
      return 160
    case 'top':
      return -140
    case 'bottom':
      return 40
    default:
      return -90
  }
}
