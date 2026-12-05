import type { AppSettings } from '../../shared/types'

let resourceUsage: AppSettings['resourceUsage'] = 'balanced'

export function setResourceUsageProfile(
  usage: AppSettings['resourceUsage']
): void {
  resourceUsage = usage
}

export function getResourceUsageProfile(): AppSettings['resourceUsage'] {
  return resourceUsage
}

/** FFmpeg thread flags reflecting the current resource preference. */
export function getFfmpegThreadArgs(): string[] {
  if (resourceUsage === 'eco') return ['-threads', '1']
  if (resourceUsage === 'balanced') return ['-threads', '2']
  return []
}
