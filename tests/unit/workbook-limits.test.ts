import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  WORKBOOK_MAX_BYTES,
  csvToXlsx,
  xlsxToCsv
} from '../../src/services/conversion/engines/documentNative'

describe('workbook safety limits', () => {
  it('rejects oversized spreadsheet files before parsing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-wb-'))
    try {
      const huge = join(dir, 'huge.csv')
      // Write a file larger than the hard cap without allocating a giant string in one go.
      const chunk = Buffer.alloc(1024 * 1024, 97) // 1 MiB of 'a'
      const fd = await import('fs').then((fs) =>
        fs.openSync(huge, 'w')
      )
      const { writeSync, closeSync } = await import('fs')
      const target = WORKBOOK_MAX_BYTES + 1024 * 1024
      let written = 0
      while (written < target) {
        written += writeSync(fd, chunk)
      }
      closeSync(fd)

      await expect(csvToXlsx(huge, join(dir, 'out.xlsx'))).rejects.toThrow(
        /size limit/i
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60000)

  it('round-trips a small CSV through XLSX', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-wb-'))
    try {
      const csv = join(dir, 'in.csv')
      writeFileSync(csv, 'a,b\n1,2\n', 'utf8')
      const xlsx = join(dir, 'mid.xlsx')
      await csvToXlsx(csv, xlsx)
      const out = join(dir, 'out.csv')
      await xlsxToCsv(xlsx, out)
      const text = (await import('fs')).readFileSync(out, 'utf8')
      expect(text).toContain('1')
      expect(text).toContain('2')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
