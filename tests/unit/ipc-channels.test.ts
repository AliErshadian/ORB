import { describe, expect, it } from 'vitest'
import {
  ALLOWED_INVOKE_CHANNELS,
  ALLOWED_PUSH_CHANNELS,
  IpcChannels
} from '../../src/shared/ipc'

describe('IPC channel allowlists', () => {
  it('includes all defined invoke-style channels in the allowlist', () => {
    const pushOnly = new Set<string>([
      IpcChannels.CONVERSION_PROGRESS,
      IpcChannels.CONVERSION_COMPLETE,
      IpcChannels.CONVERSION_ERROR,
      IpcChannels.CONVERSION_QUEUE_UPDATE
    ])

    for (const channel of Object.values(IpcChannels)) {
      if (pushOnly.has(channel)) {
        expect(ALLOWED_PUSH_CHANNELS.has(channel)).toBe(true)
      } else {
        expect(ALLOWED_INVOKE_CHANNELS.has(channel)).toBe(true)
      }
    }
  })

  it('does not allow arbitrary channels', () => {
    expect(ALLOWED_INVOKE_CHANNELS.has('fs:readFile')).toBe(false)
    expect(ALLOWED_INVOKE_CHANNELS.has('shell:exec')).toBe(false)
    expect(ALLOWED_PUSH_CHANNELS.has('eval')).toBe(false)
  })

  it('keeps window and settings channels available', () => {
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.WINDOW_HIDE)).toBe(true)
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.SETTINGS_GET)).toBe(true)
    expect(ALLOWED_INVOKE_CHANNELS.has(IpcChannels.APP_QUIT)).toBe(true)
  })
})
