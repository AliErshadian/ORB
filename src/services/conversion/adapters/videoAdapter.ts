import { existsSync, statSync, unlinkSync } from 'fs'
import type { FormatId } from '../../../shared/formats'
import { isConversionSupported } from '../../recommendation/compatibility'
import { runFfmpeg, parseFfmpegProgress } from '../ffmpeg/runner'
import { probeMedia } from '../ffmpeg/probe'
import { getFfmpegPath } from '../ffmpeg/paths'
import { ensureParentDir, withClaimedOutputPath } from '../pathUtils'
import { getVp9CpuUsed, getX264Preset } from '../resourceProfile'
import type {
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult,
  VideoConversionSettings
} from '../types'
import { DEFAULT_VIDEO_SETTINGS } from '../types'
import { getFfmpegThreadArgs } from '../resourceProfile'

const VIDEO_INPUTS: FormatId[] = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'gif']
const VIDEO_OUTPUTS: FormatId[] = ['mp4', 'mov', 'mkv', 'webm', 'avi']

function finitePositive(value: unknown, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined
  return Math.min(Math.round(value), max)
}

const ALLOWED_VIDEO_CODECS = new Set([
  'libx264',
  'libx265',
  'libvpx',
  'libvpx-vp9',
  'mpeg4',
  'copy'
])
const ALLOWED_AUDIO_CODECS = new Set([
  'aac',
  'libmp3lame',
  'libopus',
  'libvorbis',
  'pcm_s16le',
  'flac',
  'copy'
])

function allowlistedCodec(
  value: unknown,
  allowed: Set<string>
): string | undefined {
  if (typeof value !== 'string') return undefined
  const codec = value.trim().toLowerCase()
  if (!allowed.has(codec) || codec.length > 32) return undefined
  return codec
}

function asVideoSettings(raw: ConversionRequest['settings']): VideoConversionSettings {
  const s = raw as Partial<VideoConversionSettings>
  return {
    width: finitePositive(s.width, 7680),
    height: finitePositive(s.height, 4320),
    videoBitrateKbps:
      finitePositive(s.videoBitrateKbps, 100_000) ?? DEFAULT_VIDEO_SETTINGS.videoBitrateKbps,
    audioBitrateKbps:
      finitePositive(s.audioBitrateKbps, 512) ?? DEFAULT_VIDEO_SETTINGS.audioBitrateKbps,
    fps: finitePositive(s.fps, 120),
    videoCodec: allowlistedCodec(s.videoCodec, ALLOWED_VIDEO_CODECS),
    audioCodec: allowlistedCodec(s.audioCodec, ALLOWED_AUDIO_CODECS),
    audioOnly: Boolean(s.audioOnly)
  }
}

function videoCodecFor(output: FormatId, override?: string): string[] {
  const safe = override && ALLOWED_VIDEO_CODECS.has(override) ? override : undefined
  if (safe) return ['-c:v', safe]
  switch (output) {
    case 'webm':
      return [
        '-c:v',
        'libvpx-vp9',
        '-row-mt',
        '1',
        '-deadline',
        'good',
        '-cpu-used',
        getVp9CpuUsed()
      ]
    case 'mp4':
    case 'mov':
    case 'mkv':
    case 'avi':
      return ['-c:v', 'libx264', '-preset', getX264Preset(), '-pix_fmt', 'yuv420p']
    default:
      return ['-c:v', 'libx264', '-pix_fmt', 'yuv420p']
  }
}

function audioCodecFor(output: FormatId, override?: string): string[] {
  const safe = override && ALLOWED_AUDIO_CODECS.has(override) ? override : undefined
  if (safe) return ['-c:a', safe]
  switch (output) {
    case 'webm':
      return ['-c:a', 'libopus']
    case 'avi':
      return ['-c:a', 'aac']
    default:
      return ['-c:a', 'aac']
  }
}

export const videoAdapter: ConversionAdapter = {
  id: 'video-ffmpeg',
  category: 'video',

  supports(input: FormatId, output: FormatId): boolean {
    if (!getFfmpegPath()) return false
    if (!VIDEO_INPUTS.includes(input) || !VIDEO_OUTPUTS.includes(output)) return false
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

    if (!getFfmpegPath()) {
      return fail('FFmpeg engine is missing', 'MISSING_ENGINE')
    }
    if (signal?.aborted) return fail('Conversion cancelled', 'CANCELLED')
    if (!existsSync(request.sourcePath)) {
      return fail('Source file not found', 'SOURCE_MISSING')
    }
    if (!this.supports(request.sourceFormat, request.outputFormat)) {
      return fail(
        `Video adapter does not support ${request.sourceFormat} → ${request.outputFormat}`,
        'UNSUPPORTED'
      )
    }

    const settings = asVideoSettings(request.settings)
    return withClaimedOutputPath(request.outputPath, async (outputPath) => {
    ensureParentDir(outputPath)

    onProgress?.({
      jobId: request.jobId,
      progress: 0.05,
      stage: 'probing',
      message: 'Analyzing media'
    })

    const media = await probeMedia(request.sourcePath)
    const duration = media?.durationSeconds

    const args = [
      '-y',
      '-hide_banner',
      '-nostdin',
      ...getFfmpegThreadArgs(),
      '-i',
      request.sourcePath,
      ...videoCodecFor(request.outputFormat, settings.videoCodec)
    ]

    if (settings.videoBitrateKbps) {
      args.push('-b:v', `${settings.videoBitrateKbps}k`)
    }

    if (settings.width || settings.height) {
      const w = settings.width ?? -2
      const h = settings.height ?? -2
      // Keep aspect with -2 on the free dimension
      args.push('-vf', `scale=${w}:${h}`)
    }

    if (settings.fps) {
      args.push('-r', String(settings.fps))
    }

    // GIF source may have no audio
    if (request.sourceFormat === 'gif') {
      args.push('-an')
    } else {
      args.push(...audioCodecFor(request.outputFormat, settings.audioCodec))
      if (settings.audioBitrateKbps) {
        args.push('-b:a', `${settings.audioBitrateKbps}k`)
      }
    }

    if (request.outputFormat === 'mp4' || request.outputFormat === 'mov') {
      args.push('-movflags', '+faststart')
    }

    args.push('-progress', 'pipe:2', '-nostats', outputPath)

    onProgress?.({
      jobId: request.jobId,
      progress: 0.12,
      stage: 'encoding',
      message: `Encoding ${request.outputFormat.toUpperCase()}`
    })

    try {
      const result = await runFfmpeg({
        args,
        signal,
        timeoutMs: 30 * 60 * 1000,
        onStderr: (chunk) => {
          const p = parseFfmpegProgress(chunk, duration)
          if (p != null) {
            onProgress?.({
              jobId: request.jobId,
              progress: 0.12 + p * 0.85,
              stage: 'encoding',
              message: `Encoding ${request.outputFormat.toUpperCase()}`
            })
          }
        }
      })

      if (result.cancelled) {
        cleanup(outputPath)
        return fail('Conversion cancelled', 'CANCELLED')
      }
      if (result.timedOut) {
        cleanup(outputPath)
        return fail('Conversion timed out', 'TIMEOUT')
      }
      if (result.code !== 0 || !existsSync(outputPath)) {
        cleanup(outputPath)
        const hint = result.stderr.split('\n').filter(Boolean).slice(-4).join(' ')
        return fail(hint || 'FFmpeg video conversion failed', 'CONVERSION_FAILED')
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
      cleanup(outputPath)
      return fail(
        error instanceof Error ? error.message : 'Video conversion failed',
        'CONVERSION_FAILED'
      )
    }
    })
  }
}

function cleanup(path: string): void {
  if (existsSync(path)) {
    try {
      unlinkSync(path)
    } catch {
      // ignore
    }
  }
}
