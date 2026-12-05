import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  expectedLibreOfficeExtension,
  selectLibreOfficeOutput
} from '../../src/services/conversion/engines/libreOffice'

describe('LibreOffice output selection', () => {
  it('maps convert-to filters to extensions', () => {
    expect(expectedLibreOfficeExtension('pdf')).toBe('.pdf')
    expect(expectedLibreOfficeExtension('txt:Text')).toBe('.txt')
    expect(expectedLibreOfficeExtension('jpeg')).toBe('.jpg')
  })

  it('prefers exact basename match over lexicographic last file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-lo-pick-'))
    try {
      writeFileSync(join(dir, 'zzz-noise.pdf'), 'noise')
      writeFileSync(join(dir, 'report.pdf'), 'good')
      const picked = selectLibreOfficeOutput(dir, join(dir, 'report.docx'), 'pdf')
      expect(picked).toBe(join(dir, 'report.pdf'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('returns null when no matching extension exists', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-lo-empty-'))
    try {
      writeFileSync(join(dir, 'report.txt'), 'nope')
      expect(selectLibreOfficeOutput(dir, join(dir, 'report.docx'), 'pdf')).toBeNull()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
