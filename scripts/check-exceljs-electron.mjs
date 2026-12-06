import { createRequire } from 'module'
import { join } from 'path'
import { tmpdir } from 'os'
import { unlinkSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

try {
  const ExcelJS = require(join(root, 'node_modules/exceljs-hardened'))
  const out = join(tmpdir(), `orb-e-xlsx-${Date.now()}.xlsx`)
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('s').addRow(['a', 'b'])
  await wb.xlsx.writeFile(out)
  if (!existsSync(out)) throw new Error('missing output')
  unlinkSync(out)
  console.log('ELECTRON_WRITE_OK')
  console.log('node', process.versions.node, 'electron', process.versions.electron)
  process.exit(0)
} catch (e) {
  console.error('ELECTRON_FAIL', e.code || '', e.message)
  process.exit(1)
}
