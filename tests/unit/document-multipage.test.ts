import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { settleMultiPageOutputs } from '../../src/services/conversion/engines/documentNative'

describe('settleMultiPageOutputs', () => {
  it('does not delete an existing sibling file when uniquifying page outputs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-mp-'))
    try {
      const desired = join(dir, 'doc.png')
      const existingSibling = join(dir, 'doc-page-2.png')
      writeFileSync(existingSibling, 'keep-me')

      const page1 = join(dir, 'tmp-page-1.png')
      const page2 = join(dir, 'tmp-page-2.png')
      writeFileSync(page1, 'p1')
      writeFileSync(page2, 'p2')

      const primary = settleMultiPageOutputs([page1, page2], desired)
      expect(primary).toBe(desired)
      expect(readFileSync(desired, 'utf8')).toBe('p1')
      expect(readFileSync(existingSibling, 'utf8')).toBe('keep-me')
      expect(existsSync(join(dir, 'doc-page-2 (1).png'))).toBe(true)
      expect(readFileSync(join(dir, 'doc-page-2 (1).png'), 'utf8')).toBe('p2')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
