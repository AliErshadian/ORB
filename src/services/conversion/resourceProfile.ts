import { cpus } from 'os'
import type { AppSettings } from '../../shared/types'

let resourceUsage: AppSettings['resourceUsage'] = 'balanced'

export function cpuCount(): number {
  return Math.max(1, cpus().length || 1)
}

export function setResourceUsageProfile(
  usage: AppSettings['resourceUsage']
): void {
  resourceUsage = usage
}

export function getResourceUsageProfile(): AppSettings['resourceUsage'] {
  return resourceUsage
}

/** How many convert/compress jobs may run at once. */
export function getBatchConcurrency(): number {
  const cores = cpuCount()
  if (resourceUsage === 'eco') return 1
  if (resourceUsage === 'balanced') {
    return Math.min(4, Math.max(2, Math.floor(cores / 2)))
  }
  return Math.min(8, Math.max(2, cores))
}

/** libvips / Sharp worker threads for the current profile. */
export function getSharpConcurrency(): number {
  const cores = cpuCount()
  if (resourceUsage === 'eco') return 1
  if (resourceUsage === 'balanced') return Math.max(2, Math.floor(cores / 2))
  return cores
}

function ffmpegThreadCount(): number {
  const cores = cpuCount()
  if (resourceUsage === 'eco') return 1
  if (resourceUsage === 'balanced') return Math.max(2, Math.floor(cores / 2))
  return cores
}

/** FFmpeg thread flags reflecting the current resource preference. */
export function getFfmpegThreadArgs(): string[] {
  return ['-threads', String(ffmpegThreadCount())]
}

/** 7-Zip multithread flag reflecting the current resource preference. */
export function getSevenZipThreadArgs(): string[] {
  return [`-mmt=${ffmpegThreadCount()}`]
}

export function getX264Preset(): 'medium' | 'faster' | 'veryfast' {
  if (resourceUsage === 'eco') return 'medium'
  if (resourceUsage === 'performance') return 'veryfast'
  return 'faster'
}

export function getVp9CpuUsed(): string {
  if (resourceUsage === 'eco') return '2'
  if (resourceUsage === 'performance') return '6'
  return '4'
}
