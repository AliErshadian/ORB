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

  it('ships application and third-party license files', () => {
    expect(existsSync(join(process.cwd(), 'LICENSE'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'THIRD_PARTY_NOTICES.md'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'licenses/FFmpeg-GPL-3.0.txt'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'licenses/7-Zip-LGPL.txt'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'licenses/UnRAR.txt'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'licenses/libheif-LGPL-3.0.txt'))).toBe(true)
  })
})
