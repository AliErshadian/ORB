import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { afterEach, describe, expect, it } from 'vitest'
import {
  expandDroppedPaths,
  mimeHintsForExpandedPaths,
  MAX_DROP_FILES
} from '../../src/services/detection/expandDroppedPaths'
import { MAX_SELECTED_FILES } from '../../src/shared/limits'

const dirs: string[] = []

function tempDir(): string {
  const dir = join(tmpdir(), `orb-drop-${Date.now()}-${Math.random().toString(16).slice(2)}`)
  mkdirSync(dir, { recursive: true })
  dirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('expandDroppedPaths', () => {
  it('keeps every readable file in a multi-file drop', () => {
    const root = tempDir()
    const a = join(root, 'a.jpg')
    const b = join(root, 'b.png')
    writeFileSync(a, 'jpg')
    writeFileSync(b, 'png')

    expect(expandDroppedPaths([a, b])).toEqual([a, b])
  })

  it('expands a dropped folder to top-level supported files', () => {
    const root = tempDir()
    const nested = join(root, 'nested')
    mkdirSync(nested)
    writeFileSync(join(root, 'photo.heic'), 'heic')
    writeFileSync(join(root, 'notes.txt'), 'txt')
    writeFileSync(join(root, 'skip.xyz'), 'nope')
    writeFileSync(join(nested, 'inside.jpg'), 'jpg')

    const expanded = expandDroppedPaths([root])
    expect(expanded).toEqual(
      expect.arrayContaining([join(root, 'photo.heic'), join(root, 'notes.txt')])
    )
    expect(expanded).toHaveLength(2)
  })

  it('skips a missing path without rejecting the rest of the batch', () => {
    const root = tempDir()
    const keep = join(root, 'keep.png')
    writeFileSync(keep, 'png')

    expect(expandDroppedPaths([join(root, 'missing.jpg'), keep])).toEqual([keep])
  })

  it('accepts a mixed drop of files and folders', () => {
    const root = tempDir()
    const folder = join(root, 'album')
    mkdirSync(folder)
    const loose = join(root, 'loose.webp')
    writeFileSync(loose, 'webp')
    writeFileSync(join(folder, 'inside.jpg'), 'jpg')

    expect(expandDroppedPaths([loose, folder])).toEqual([
      loose,
      join(folder, 'inside.jpg')
    ])
  })

  it('returns null when nothing readable remains', () => {
    const root = tempDir()
    expect(expandDroppedPaths([join(root, 'gone.jpg')])).toBeNull()
    expect(expandDroppedPaths([])).toBeNull()
  })

  it('accepts up to 500 selected files and rejects a longer list', () => {
    expect(MAX_DROP_FILES).toBe(500)
    expect(MAX_SELECTED_FILES).toBe(500)

    const root = tempDir()
    const paths: string[] = []
    for (let i = 0; i < MAX_SELECTED_FILES; i++) {
      const file = join(root, `file-${i}.txt`)
      writeFileSync(file, 'ok')
      paths.push(file)
    }

    expect(expandDroppedPaths(paths)).toHaveLength(MAX_SELECTED_FILES)
    expect(expandDroppedPaths([...paths, join(root, 'extra.txt')])).toBeNull()
  })
})

describe('mimeHintsForExpandedPaths', () => {
  it('keeps hints only when the path list is unchanged', () => {
    const root = tempDir()
    const file = join(root, 'a.jpg')
    writeFileSync(file, 'jpg')

    expect(mimeHintsForExpandedPaths([file], [file], ['image/jpeg'])).toEqual(['image/jpeg'])
    expect(mimeHintsForExpandedPaths([root], [file], ['image/jpeg'])).toBeUndefined()
  })
})
