import { readFileSync } from 'fs'
import decode from 'heic-decode'

const MAX_HEIC_PIXELS = 80_000_000

export interface DecodedHeicImage {
  data: Buffer
  width: number
  height: number
}

/**
 * Decode the primary HEIC/HEIF image to packed RGBA.
 * Prebuilt Sharp can read HEIF metadata but cannot decode HEVC pixels.
 */
export async function decodeHeicToRgba(filePath: string): Promise<DecodedHeicImage> {
  const buffer = readFileSync(filePath)
  const image = await decode({ buffer })
  const width = image.width
  const height = image.height

  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('HEIC decoder returned invalid dimensions')
  }
  if (width * height > MAX_HEIC_PIXELS) {
    throw new Error('HEIC image exceeds the maximum supported pixel count')
  }

  const expected = width * height * 4
  if (!image.data || image.data.length < expected) {
    throw new Error('HEIC decoder returned incomplete pixel data')
  }

  return {
    width,
    height,
    data: Buffer.from(image.data.subarray(0, expected))
  }
}
