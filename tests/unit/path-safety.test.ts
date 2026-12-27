import { mkdirSync, writeFileSync, symlinkSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { describe, expect, it, afterEach } from 'vitest'
import {
  assertSafeExtractedTree,
  claimOutputPath,
  releaseOutputPath,
  uniqueOutputPath
} from '../../src/services/conversion/pathUtils'

const dirs: string[] = []

function tempDir(): string {
  const dir = join(tmpdir(), `orb-path-${Date.now()}-${Math.random().toString(16).slice(2)}`)
  mkdirSync(dir, { recursive: true })
  dirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('assertSafeExtractedTree', () => {
  it('accepts a normal nested extraction tree', () => {
    const root = tempDir()
    mkdirSync(join(root, 'a', 'b'), { recursive: true })
    writeFileSync(join(root, 'a', 'b', 'file.txt'), 'ok')
    expect(() => assertSafeExtractedTree(root)).not.toThrow()
  })

  it('rejects extraction trees that exceed the byte limit', () => {
    const root = tempDir()
    writeFileSync(join(root, 'big.bin'), Buffer.alloc(1024, 1))
    expect(() => assertSafeExtractedTree(root, { maxTotalBytes: 100 })).toThrow(
      /size limit/i
    )
  })

  it('rejects extraction trees that exceed the file count limit', () => {
    const root = tempDir()
    writeFileSync(join(root, 'a.txt'), 'a')
    writeFileSync(join(root, 'b.txt'), 'b')
    expect(() => assertSafeExtractedTree(root, { maxFiles: 1 })).toThrow(/file count/i)
  })

  it('rejects symlink escapes when the platform supports them', () => {
    const root = tempDir()
    const outside = tempDir()
    writeFileSync(join(outside, 'secret.txt'), 'secret')
    try {
      symlinkSync(outside, join(root, 'escape'), 'junction')
    } catch {
      // Some environments disallow symlink creation; skip in that case.
      return
    }
    expect(() => assertSafeExtractedTree(root)).toThrow(/escaped|symbolic link/i)
  })
})

describe('uniqueOutputPath', () => {
  it('avoids overwriting an existing file', () => {
    const root = tempDir()
    const desired = join(root, 'out.webp')
    writeFileSync(desired, 'one')
    const next = uniqueOutputPath(desired)
    expect(next).not.toBe(desired)
    expect(next).toContain('out (1).webp')
  })

  it('claims distinct paths for parallel jobs targeting the same name', () => {
    const root = tempDir()
    const desired = join(root, 'photo.webp')
    const first = claimOutputPath(desired)
    const second = claimOutputPath(desired)
    expect(first).toBe(desired)
    expect(second).not.toBe(first)
    expect(second).toContain('photo (1).webp')
    releaseOutputPath(first)
    releaseOutputPath(second)
  })
})
