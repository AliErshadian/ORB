import sharp from 'sharp'
import { writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'

const dir = join(process.cwd(), 'tests', 'fixtures')
mkdirSync(dir, { recursive: true })

await sharp({
  create: {
    width: 64,
    height: 64,
    channels: 4,
    background: { r: 220, g: 40, b: 40, alpha: 0.5 }
  }
})
  .png()
  .toFile(join(dir, 'rgba.png'))

await sharp({
  create: {
    width: 64,
    height: 64,
    channels: 3,
    background: { r: 40, g: 120, b: 220 }
  }
})
  .jpeg({ quality: 90 })
  .toFile(join(dir, 'rgb.jpg'))

await sharp({
  create: {
    width: 800,
    height: 600,
    channels: 3,
    background: { r: 10, g: 10, b: 10 }
  }
})
  .png()
  .toFile(join(dir, 'large.png'))

writeFileSync(
  join(dir, 'sample.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#22d3ee"/><circle cx="40" cy="40" r="20" fill="#a855f7"/></svg>'
)

const old = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8DAwMDAwMDAwAAGAgAJ/Qf9bAAAAABJRU5ErkJggg==',
  'base64'
)
try {
  await sharp(old).metadata()
  console.log('old fixture OK under current sharp')
} catch (error) {
  console.log('old fixture FAIL under current sharp:', error.message)
}

console.log('fixtures written to', dir)
