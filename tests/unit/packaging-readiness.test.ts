import { existsSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { getFfmpegPath, getFfprobePath } from '../../src/services/conversion/ffmpeg/paths'
import { getSevenZipPath } from '../../src/services/conversion/engines/sevenZip'

describe('packaging readiness', () => {
  it('has Windows installer icon assets', () => {
    expect(existsSync(join(process.cwd(), 'resources/icons/icon.png'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'resources/icons/icon.ico'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'resources/icons/tray.png'))).toBe(true)
  })

  it('resolves bundled media engines', () => {
    expect(getFfmpegPath()).toBeTruthy()
    expect(getFfprobePath()).toBeTruthy()
    expect(existsSync(getFfmpegPath()!)).toBe(true)
    expect(existsSync(getFfprobePath()!)).toBe(true)
  })

  it('resolves 7-Zip binary', () => {
    const path = getSevenZipPath()
    expect(path).toBeTruthy()
    expect(existsSync(path!)).toBe(true)
  })

  it('has sql.js wasm available for packaging', () => {
    expect(
      existsSync(join(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'))
    ).toBe(true)
  })
})
