import { describe, expect, it, beforeEach } from 'vitest'
import {
  cpuCount,
  getBatchConcurrency,
  getFfmpegThreadArgs,
  getResourceUsageProfile,
  getSevenZipThreadArgs,
  getSharpConcurrency,
  getX264Preset,
  setResourceUsageProfile
} from '../../src/services/conversion/resourceProfile'

describe('resource profile', () => {
  beforeEach(() => {
    setResourceUsageProfile('balanced')
  })

  it('defaults to balanced thread caps', () => {
    expect(getResourceUsageProfile()).toBe('balanced')
    expect(getFfmpegThreadArgs()[0]).toBe('-threads')
    expect(Number(getFfmpegThreadArgs()[1])).toBeGreaterThanOrEqual(2)
    expect(getBatchConcurrency()).toBeGreaterThanOrEqual(2)
    expect(getX264Preset()).toBe('faster')
  })

  it('limits eco mode to a single thread and one job', () => {
    setResourceUsageProfile('eco')
    expect(getFfmpegThreadArgs()).toEqual(['-threads', '1'])
    expect(getSevenZipThreadArgs()).toEqual(['-mmt=1'])
    expect(getBatchConcurrency()).toBe(1)
    expect(getSharpConcurrency()).toBe(1)
    expect(getX264Preset()).toBe('medium')
  })

  it('uses available cores in performance mode', () => {
    setResourceUsageProfile('performance')
    expect(getFfmpegThreadArgs()).toEqual(['-threads', String(cpuCount())])
    expect(getSevenZipThreadArgs()).toEqual([`-mmt=${cpuCount()}`])
    expect(getSharpConcurrency()).toBe(cpuCount())
    expect(getBatchConcurrency()).toBeGreaterThanOrEqual(2)
    expect(getX264Preset()).toBe('veryfast')
  })
})
