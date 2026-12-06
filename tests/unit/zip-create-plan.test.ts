import { describe, expect, it } from 'vitest'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  symlinkSync,
  existsSync
} from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  assertSafeSourcePath,
  planZipEntries,
  sanitizeArchiveFileName,
  uniqueArchiveEntryName,
  compressionLevelToMx,
  ZIP_AES256_SUPPORTED
} from '../../src/services/conversion/zipCreate'

describe('zipCreate planning helpers', () => {
  it('maps compression levels to 7-Zip -mx values', () => {
    expect(compressionLevelToMx('store')).toBe(0)
    expect(compressionLevelToMx('fast')).toBe(1)
    expect(compressionLevelToMx('normal')).toBe(5)
    expect(compressionLevelToMx('maximum')).toBe(9)
  })

  it('advertises AES-256 only when the engine path supports it', () => {
    expect(ZIP_AES256_SUPPORTED).toBe(true)
  })

  it('sanitizes archive filenames and forces .zip', () => {
    expect(sanitizeArchiveFileName('my archive')).toBe('my archive.zip')
    expect(sanitizeArchiveFileName('pack.zip')).toBe('pack.zip')
    expect(sanitizeArchiveFileName('bad<>name')).toBe('bad__name.zip')
  })

  it('dedupes archive entry names without silent overwrite', () => {
    const used = new Set<string>()
    expect(uniqueArchiveEntryName('a.txt', used)).toBe('a.txt')
    expect(uniqueArchiveEntryName('a.txt', used)).toBe('a (1).txt')
    expect(uniqueArchiveEntryName('a.txt', used)).toBe('a (2).txt')
  })

  it('rejects Zip-Slip style archive paths', () => {
    const used = new Set<string>()
    expect(() => uniqueArchiveEntryName('../evil.txt', used)).toThrow(/Unsafe/)
  })

  it('rejects symbolic link sources', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-symlink-'))
    const target = join(dir, 'real.txt')
    const link = join(dir, 'link.txt')
    writeFileSync(target, 'hi')
    try {
      symlinkSync(target, link)
    } catch {
      // Some Windows CI setups cannot create symlinks without elevation.
      return
    }
    expect(() => assertSafeSourcePath(link)).toThrow(/Symbolic links/)
  })

  it('plans a single file at archive root when structure is flattened', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-plan-'))
    const file = join(dir, 'note.txt')
    writeFileSync(file, 'hello')
    const plan = planZipEntries(
      [{ path: file, name: 'note.txt', isDirectory: false, size: 5 }],
      false
    )
    expect(plan.fileCount).toBe(1)
    expect(plan.entries[0].archivePath).toBe('note.txt')
  })

  it('preserves relative folder structure for mixed files and folders', () => {
    const root = mkdtempSync(join(tmpdir(), 'orb-zip-struct-'))
    const docs = join(root, 'Documents')
    const images = join(root, 'Images')
    mkdirSync(docs)
    mkdirSync(images)
    writeFileSync(join(docs, 'report.pdf'), 'pdf')
    writeFileSync(join(images, 'photo.png'), 'png')
    writeFileSync(join(root, 'Notes.txt'), 'notes')

    const plan = planZipEntries(
      [
        {
          path: join(docs, 'report.pdf'),
          name: 'report.pdf',
          isDirectory: false,
          size: 3
        },
        {
          path: join(images, 'photo.png'),
          name: 'photo.png',
          isDirectory: false,
          size: 3
        },
        { path: join(root, 'Notes.txt'), name: 'Notes.txt', isDirectory: false, size: 5 }
      ],
      true
    )

    const paths = plan.entries.map((e) => e.archivePath).sort()
    expect(paths).toEqual(['Documents/report.pdf', 'Images/photo.png', 'Notes.txt'])
  })

  it('plans folder contents and empty folders', () => {
    const root = mkdtempSync(join(tmpdir(), 'orb-zip-folder-'))
    const filled = join(root, 'Filled')
    const empty = join(root, 'Empty')
    mkdirSync(filled)
    mkdirSync(empty)
    writeFileSync(join(filled, 'a.txt'), 'a')

    const plan = planZipEntries(
      [
        { path: filled, name: 'Filled', isDirectory: true, size: 1 },
        { path: empty, name: 'Empty', isDirectory: true, size: 0 }
      ],
      true
    )

    expect(plan.fileCount).toBe(1)
    expect(plan.entries.some((e) => e.archivePath.endsWith('a.txt'))).toBe(true)
    expect(plan.emptyDirs.some((d) => d.includes('Empty'))).toBe(true)
  })

  it('resolves duplicate basenames when flattening', () => {
    const root = mkdtempSync(join(tmpdir(), 'orb-zip-dup-'))
    const a = join(root, 'a')
    const b = join(root, 'b')
    mkdirSync(a)
    mkdirSync(b)
    writeFileSync(join(a, 'same.txt'), '1')
    writeFileSync(join(b, 'same.txt'), '2')

    const plan = planZipEntries(
      [
        { path: join(a, 'same.txt'), name: 'same.txt', isDirectory: false, size: 1 },
        { path: join(b, 'same.txt'), name: 'same.txt', isDirectory: false, size: 1 }
      ],
      false
    )

    const names = plan.entries.map((e) => e.archivePath).sort()
    expect(names).toEqual(['same (1).txt', 'same.txt'])
  })

  it('supports Unicode and Persian filenames in the plan', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-zip-fa-'))
    const name = 'گزارش.txt'
    const file = join(dir, name)
    writeFileSync(file, 'متن')
    expect(existsSync(file)).toBe(true)
    const plan = planZipEntries(
      [{ path: file, name, isDirectory: false, size: 6 }],
      false
    )
    expect(plan.entries[0].archivePath).toBe(name)
  })
})
