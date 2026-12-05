import { writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import pngToIco from 'png-to-ico'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const png = join(root, 'resources', 'icons', 'icon.png')
const ico = join(root, 'resources', 'icons', 'icon.ico')

const buffer = await pngToIco(png)
writeFileSync(ico, buffer)
console.log(`Wrote ${ico} (${buffer.length} bytes)`)
