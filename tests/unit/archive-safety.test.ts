import { describe, expect, it } from 'vitest'
import {
  archivePathEscapesRoot,
  assertSafeArchiveMembers,
  parseSevenZipTechnicalListing
} from '../../src/services/conversion/archiveSafety'

const SAMPLE_LISTING = `
Path = report.zip
Type = zip
Physical Size = 2048

Path = docs
Size = 0
Attributes = D____
Encrypted = -

Path = docs/readme.txt
Size = 120
Attributes = ____A
Encrypted = -

Path = image.png
Size = 4096
Attributes = ____A
Encrypted = -
`

describe('parseSevenZipTechnicalListing', () => {
  it('parses member entries and skips the archive header block', () => {
    const entries = parseSevenZipTechnicalListing(SAMPLE_LISTING)
    expect(entries.map((e) => e.path)).toEqual(['docs', 'docs/readme.txt', 'image.png'])
    expect(entries.find((e) => e.path === 'docs')?.isDirectory).toBe(true)
    expect(entries.find((e) => e.path === 'image.png')?.size).toBe(4096)
  })
})

describe('assertSafeArchiveMembers', () => {
  it('accepts a normal listing', () => {
    expect(() =>
      assertSafeArchiveMembers(parseSevenZipTechnicalListing(SAMPLE_LISTING))
    ).not.toThrow()
  })

  it('rejects Zip-Slip paths before extract', () => {
    expect(() =>
      assertSafeArchiveMembers([
        {
          path: '../evil.txt',
          size: 10,
          isDirectory: false,
          encrypted: false,
          attributes: '____A'
        }
      ])
    ).toThrow(/escapes/i)
  })

  it('rejects absolute paths', () => {
    expect(() =>
      assertSafeArchiveMembers([
        {
          path: 'C:\\\\Windows\\\\notepad.exe',
          size: 10,
          isDirectory: false,
          encrypted: false,
          attributes: '____A'
        }
      ])
    ).toThrow(/absolute/i)
  })

  it('rejects encrypted members', () => {
    expect(() =>
      assertSafeArchiveMembers([
        {
          path: 'secret.txt',
          size: 10,
          isDirectory: false,
          encrypted: true,
          attributes: '____A'
        }
      ])
    ).toThrow(/password/i)
  })

  it('rejects oversized listings', () => {
    expect(() =>
      assertSafeArchiveMembers(
        [
          {
            path: 'big.bin',
            size: 1000,
            isDirectory: false,
            encrypted: false,
            attributes: '____A'
          }
        ],
        { maxTotalBytes: 100 }
      )
    ).toThrow(/size limit/i)
  })
})

describe('archivePathEscapesRoot', () => {
  it('detects traversal and absolute members', () => {
    expect(archivePathEscapesRoot('ok/file.txt')).toBe(false)
    expect(archivePathEscapesRoot('../x')).toBe(true)
    expect(archivePathEscapesRoot('/etc/passwd')).toBe(true)
  })
})
