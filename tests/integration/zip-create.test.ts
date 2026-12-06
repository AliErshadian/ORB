import { describe, expect, it } from 'vitest'
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
  readdirSync,
  statSync
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import JSZip from 'jszip'
import { getSevenZipPath, runSevenZip } from '../../src/services/conversion/engines/sevenZip'
import {
  createZipArchive,
  type ZipSourceItem
} from '../../src/services/conversion/zipCreate'

function source(filePath: string, isDirectory = false): ZipSourceItem {
  const st = statSync(filePath)
  return {
    path: filePath,
    name: filePath.replace(/^.*[/\\]/, ''),
    isDirectory,
    size: isDirectory ? 0 : st.size
  }
}

describe('createZipArchive integration', () => {
  it('creates a valid single-file ZIP and verifies integrity', async () => {
    if (!getSevenZipPath()) return

    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-int-'))
    const file = join(dir, 'hello.txt')
    writeFileSync(file, 'ORB zip single file')
    const outDir = join(dir, 'out')
    mkdirSync(outDir)

    const result = await createZipArchive({
      sources: [source(file)],
      outputDirectory: outDir,
      archiveFileName: 'single.zip',
      compression: 'normal',
      preserveStructure: true
    })

    expect(result.success).toBe(true)
    expect(result.outputPath && existsSync(result.outputPath)).toBe(true)
    expect(result.fileCount).toBe(1)

    const zipBytes = readFileSync(result.outputPath!)
    const zip = await JSZip.loadAsync(zipBytes)
    expect(Object.keys(zip.files)).toContain('hello.txt')
    expect(await zip.file('hello.txt')!.async('string')).toBe('ORB zip single file')

    // Source untouched
    expect(readFileSync(file, 'utf8')).toBe('ORB zip single file')
  }, 60000)

  it('archives multiple files', async () => {
    if (!getSevenZipPath()) return

    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-multi-'))
    const a = join(dir, 'a.txt')
    const b = join(dir, 'b.txt')
    writeFileSync(a, 'A')
    writeFileSync(b, 'B')
    const outDir = join(dir, 'out')
    mkdirSync(outDir)

    const result = await createZipArchive({
      sources: [source(a), source(b)],
      outputDirectory: outDir,
      archiveFileName: 'multi.zip',
      compression: 'fast',
      preserveStructure: false
    })

    expect(result.success).toBe(true)
    expect(result.fileCount).toBe(2)
    const zip = await JSZip.loadAsync(readFileSync(result.outputPath!))
    expect(zip.file('a.txt')).toBeTruthy()
    expect(zip.file('b.txt')).toBeTruthy()
  }, 60000)

  it('archives a folder tree', async () => {
    if (!getSevenZipPath()) return

    const root = mkdtempSync(join(tmpdir(), 'orb-zip-tree-'))
    const docs = join(root, 'Documents')
    mkdirSync(docs)
    writeFileSync(join(docs, 'report.pdf'), '%PDF-fake')
    writeFileSync(join(root, 'Notes.txt'), 'notes')
    const outDir = join(root, 'out')
    mkdirSync(outDir)

    const result = await createZipArchive({
      sources: [source(docs, true), source(join(root, 'Notes.txt'))],
      outputDirectory: outDir,
      archiveFileName: 'tree.zip',
      compression: 'normal',
      preserveStructure: true
    })

    expect(result.success).toBe(true)
    const zip = await JSZip.loadAsync(readFileSync(result.outputPath!))
    const names = Object.keys(zip.files)
    expect(names.some((n) => n.includes('report.pdf'))).toBe(true)
    expect(names.some((n) => n.includes('Notes.txt'))).toBe(true)
  }, 60000)

  it('includes empty folders when selected', async () => {
    if (!getSevenZipPath()) return

    const root = mkdtempSync(join(tmpdir(), 'orb-zip-empty-'))
    const empty = join(root, 'EmptyDir')
    mkdirSync(empty)
    const outDir = join(root, 'out')
    mkdirSync(outDir)

    const result = await createZipArchive({
      sources: [source(empty, true)],
      outputDirectory: outDir,
      archiveFileName: 'empty.zip',
      compression: 'store',
      preserveStructure: true
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
  }, 60000)

  it('creates a password-protected AES-256 ZIP that 7-Zip can test', async () => {
    if (!getSevenZipPath()) return

    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-pwd-'))
    const file = join(dir, 'secret.txt')
    writeFileSync(file, 'top secret')
    const outDir = join(dir, 'out')
    mkdirSync(outDir)
    const password = 'orbsecret99'

    const result = await createZipArchive({
      sources: [source(file)],
      outputDirectory: outDir,
      archiveFileName: 'secret.zip',
      compression: 'normal',
      preserveStructure: true,
      password
    })

    expect(result.success).toBe(true)
    expect(result.outputPath).toBeTruthy()

    const listed = await runSevenZip({
      args: ['l', result.outputPath!, '-slt', '-y', `-p${password}`],
      timeoutMs: 30_000
    })
    expect(listed.code).toBe(0)
    expect(listed.stdout).toMatch(/AES-256/i)
    expect(listed.stdout).toMatch(/Encrypted = \+/i)

    const tested = await runSevenZip({
      args: ['t', result.outputPath!, '-y', `-p${password}`],
      timeoutMs: 30_000
    })
    expect(tested.code, tested.stderr || tested.stdout).toBe(0)

    const wrong = await runSevenZip({
      args: ['t', result.outputPath!, '-y', '-pwrong'],
      timeoutMs: 30_000
    })
    expect(wrong.code).not.toBe(0)
  }, 60000)

  it('cancels and cleans up partial archives', async () => {
    if (!getSevenZipPath()) return

    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-cancel-'))
    // Build a moderately large payload so cancel has a window.
    const big = join(dir, 'big.bin')
    writeFileSync(big, Buffer.alloc(2 * 1024 * 1024, 7))
    const outDir = join(dir, 'out')
    mkdirSync(outDir)

    const controller = new AbortController()
    controller.abort()

    const result = await createZipArchive({
      sources: [source(big)],
      outputDirectory: outDir,
      archiveFileName: 'cancel.zip',
      compression: 'maximum',
      preserveStructure: true,
      signal: controller.signal
    })

    expect(result.cancelled || result.errorCode === 'CANCELLED').toBe(true)
    expect(result.success).toBe(false)
    const leftovers = readdirSync(outDir).filter((n) => n.startsWith('.orb-partial-'))
    expect(leftovers).toEqual([])
    if (existsSync(join(outDir, 'cancel.zip'))) {
      unlinkSync(join(outDir, 'cancel.zip'))
    }
  }, 60000)

  it('handles Persian filenames in the created archive', async () => {
    if (!getSevenZipPath()) return

    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-fa-int-'))
    const name = 'گزارش.txt'
    const file = join(dir, name)
    writeFileSync(file, 'سلام')
    const outDir = join(dir, 'out')
    mkdirSync(outDir)

    const result = await createZipArchive({
      sources: [source(file)],
      outputDirectory: outDir,
      archiveFileName: 'fa.zip',
      compression: 'store',
      preserveStructure: false
    })

    expect(result.success).toBe(true)
    const tested = await runSevenZip({
      args: ['t', result.outputPath!, '-y'],
      timeoutMs: 30_000
    })
    expect(tested.code).toBe(0)
  }, 60000)
})
