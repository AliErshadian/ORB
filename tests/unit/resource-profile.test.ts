import { describe, expect, it, beforeEach } from 'vitest'
import {
  getFfmpegThreadArgs,
  getResourceUsageProfile,
  setResourceUsageProfile
} from '../../src/services/conversion/resourceProfile'

describe('resource profile', () => {
  beforeEach(() => {
    setResourceUsageProfile('balanced')
  })

  it('defaults to balanced thread caps', () => {
    expect(getResourceUsageProfile()).toBe('balanced')
    expect(getFfmpegThreadArgs()).toEqual(['-threads', '2'])
  })

  it('limits eco mode to a single thread', () => {
    setResourceUsageProfile('eco')
    expect(getFfmpegThreadArgs()).toEqual(['-threads', '1'])
  })

  it('leaves performance mode uncapped', () => {
    setResourceUsageProfile('performance')
    expect(getFfmpegThreadArgs()).toEqual([])
  })
})
