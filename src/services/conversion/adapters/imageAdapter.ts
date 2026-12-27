import sharp from 'sharp'
import { basename, dirname, extname, join } from 'path'
import { existsSync, mkdirSync, statSync, unlinkSync } from 'fs'
import type { FormatId } from '../../../shared/formats'
import { isConversionSupported } from '../../recommendation/compatibility'
import type {
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult,
  ImageConversionSettings
} from '../types'
import { DEFAULT_IMAGE_SETTINGS } from '../types'
import { decodeHeicToRgba } from '../engines/heicDecode'

const IMAGE_INPUTS: FormatId[] = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'avif',
  'heic',
  'tiff',
  'bmp',
  'gif',
  'svg'
]

const IMAGE_OUTPUTS: FormatId[] = [
  'png',
  'jpg',
  'webp',
  'avif',
  'tiff',
  'gif'
]

function asImageSettings(raw: ConversionRequest['settings']): ImageConversionSettings {
  const s = raw as Partial<ImageConversionSettings>
  return {
    quality: clamp(
      typeof s.quality === 'number' ? s.quality : DEFAULT_IMAGE_SETTINGS.quality,
      1,
      100
    ),
    width:
      typeof s.width === 'number' && Number.isFinite(s.width) && s.width > 0
        ? clamp(Math.round(s.width), 1, 8192)
        : undefined,
    height:
      typeof s.height === 'number' && Number.isFinite(s.height) && s.height > 0
        ? clamp(Math.round(s.height), 1, 8192)
        : undefined,
    keepAspectRatio: s.keepAspectRatio ?? true,
    preserveTransparency: s.preserveTransparency ?? true,
    stripMetadata: s.stripMetadata ?? false,
    background: typeof s.background === 'string' ? s.background : '#ffffff',
    pngLossy: s.pngLossy === true,
    effort:
      typeof s.effort === 'number' && Number.isFinite(s.effort)
        ? clamp(Math.round(s.effort), 0, 9)
        : undefined
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function ensureParentDir(filePath: string): void {
  const dir = dirname(filePath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

function uniqueOutputPath(desired: string): string {
  if (!existsSync(desired)) return desired
  const dir = dirname(desired)
  const ext = extname(desired)
  const base = basename(desired, ext)
  let i = 1
  while (i < 1000) {
    const candidate = join(dir, `${base} (${i})${ext}`)
    if (!existsSync(candidate)) return candidate
    i += 1
  }
  return join(dir, `${base}-${Date.now()}${ext}`)
}

export const imageAdapter: ConversionAdapter = {
  id: 'image-sharp',
  category: 'image',

  supports(input: FormatId, output: FormatId): boolean {
    if (!IMAGE_INPUTS.includes(input) || !IMAGE_OUTPUTS.includes(output)) return false
    // GIF→MP4 is listed in compatibility for later video path; image adapter skips it
    if (output === 'mp4') return false
    return isConversionSupported(input, output)
  },

  async convert(
    request: ConversionRequest,
    onProgress?: (progress: ConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<ConversionResult> {
    const started = Date.now()
    const sourceSize = existsSync(request.sourcePath)
      ? statSync(request.sourcePath).size
      : 0

    const fail = (error: string, errorCode: string): ConversionResult => ({
      jobId: request.jobId,
      success: false,
      sourceSize,
      durationMs: Date.now() - started,
      error,
      errorCode
    })

    if (signal?.aborted) {
      return fail('Conversion cancelled', 'CANCELLED')
    }

    if (!existsSync(request.sourcePath)) {
      return fail('Source file not found', 'SOURCE_MISSING')
    }

    if (!this.supports(request.sourceFormat, request.outputFormat)) {
      return fail(
        `Image adapter does not support ${request.sourceFormat} → ${request.outputFormat}`,
        'UNSUPPORTED'
      )
    }

    const settings = asImageSettings(request.settings)
    let outputPath = uniqueOutputPath(request.outputPath)

    try {
      ensureParentDir(outputPath)
      onProgress?.({
        jobId: request.jobId,
        progress: 0.05,
        stage: 'loading',
        message: 'Loading image'
      })

      let pipeline: ReturnType<typeof sharp>
      if (request.sourceFormat === 'heic') {
        onProgress?.({
          jobId: request.jobId,
          progress: 0.08,
          stage: 'loading',
          message: 'Decoding HEIC'
        })
        const decoded = await decodeHeicToRgba(request.sourcePath)
        pipeline = sharp(decoded.data, {
          raw: {
            width: decoded.width,
            height: decoded.height,
            channels: 4
          },
          failOn: 'error'
        })
      } else {
        pipeline = sharp(request.sourcePath, {
          animated: request.sourceFormat === 'gif',
          failOn: 'error'
        })
      }

      if (signal?.aborted) return fail('Conversion cancelled', 'CANCELLED')

      const meta = await pipeline.metadata()
      onProgress?.({
        jobId: request.jobId,
        progress: 0.2,
        stage: 'analyzing',
        message: meta.width && meta.height ? `${meta.width}×${meta.height}` : 'Processing'
      })

      if (settings.width || settings.height) {
        pipeline = pipeline.resize({
          width: settings.width,
          height: settings.height,
          fit: settings.keepAspectRatio ? 'inside' : 'fill',
          withoutEnlargement: true
        })
      }

      const out = request.outputFormat
      const needsFlatten =
        !settings.preserveTransparency &&
        (out === 'jpg' || out === 'jpeg' || out === 'bmp')

      if (needsFlatten || ((out === 'jpg' || out === 'jpeg') && meta.hasAlpha)) {
        pipeline = pipeline.flatten({ background: settings.background ?? '#ffffff' })
      }

      // Sharp strips metadata by default; only re-attach when the user wants to keep it.
      if (!settings.stripMetadata) {
        pipeline = pipeline.withMetadata()
      }

      onProgress?.({
        jobId: request.jobId,
        progress: 0.55,
        stage: 'encoding',
        message: `Encoding ${out.toUpperCase()}`
      })

      if (signal?.aborted) return fail('Conversion cancelled', 'CANCELLED')

      const effort = settings.effort ?? 4

      switch (out) {
        case 'png':
          if (settings.pngLossy) {
            pipeline = pipeline.png({
              quality: settings.quality,
              palette: true,
              effort: effort > 0 ? effort : 7
            })
          } else {
            pipeline = pipeline.png({
              compressionLevel: Math.round(((100 - settings.quality) / 100) * 9),
              effort: 7,
              palette: false
            })
          }
          break
        case 'jpg':
        case 'jpeg':
          pipeline = pipeline.jpeg({
            quality: settings.quality,
            mozjpeg: true
          })
          break
        case 'webp':
          pipeline = pipeline.webp({
            quality: settings.quality,
            alphaQuality: settings.quality,
            effort: Math.min(6, Math.max(0, effort))
          })
          break
        case 'avif':
          pipeline = pipeline.avif({
            quality: settings.quality,
            effort: Math.min(9, Math.max(0, effort))
          })
          break
        case 'tiff':
          pipeline = pipeline.tiff({
            quality: settings.quality,
            compression: 'lzw'
          })
          break
        case 'gif':
          pipeline = pipeline.gif()
          break
        default:
          return fail(`Unsupported image output: ${out}`, 'UNSUPPORTED')
      }

      await pipeline.toFile(outputPath)

      if (signal?.aborted) {
        try {
          unlinkSync(outputPath)
        } catch {
          // ignore cleanup errors
        }
        return fail('Conversion cancelled', 'CANCELLED')
      }

      const outputSize = statSync(outputPath).size
      onProgress?.({
        jobId: request.jobId,
        progress: 1,
        stage: 'done',
        message: 'Complete'
      })

      return {
        jobId: request.jobId,
        success: true,
        outputPath,
        sourceSize,
        outputSize,
        durationMs: Date.now() - started
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Image conversion failed'
      // Clean partial output
      if (existsSync(outputPath)) {
        try {
          unlinkSync(outputPath)
        } catch {
          // ignore
        }
      }
      return fail(message, 'CONVERSION_FAILED')
    }
  }
}

export function buildImageOutputPath(
  sourcePath: string,
  outputFormat: FormatId,
  outputDirectory?: string
): string {
  const dir = outputDirectory && outputDirectory.length > 0 ? outputDirectory : dirname(sourcePath)
  const base = basename(sourcePath, extname(sourcePath))
  const ext = outputFormat === 'jpeg' ? '.jpg' : `.${outputFormat}`
  return join(dir, `${base}${ext}`)
}
