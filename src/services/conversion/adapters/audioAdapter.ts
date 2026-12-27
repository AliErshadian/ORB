import { existsSync, statSync, unlinkSync } from 'fs'
import type { FormatId } from '../../../shared/formats'
import { isConversionSupported } from '../../recommendation/compatibility'
import { categoryOf } from '../../recommendation/compatibility'
import { runFfmpeg, parseFfmpegProgress } from '../ffmpeg/runner'
import { probeMedia } from '../ffmpeg/probe'
import { getFfmpegPath } from '../ffmpeg/paths'
import { ensureParentDir, withClaimedOutputPath } from '../pathUtils'
import type {
  AudioConversionSettings,
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult
} from '../types'
import { DEFAULT_AUDIO_SETTINGS } from '../types'
import { getFfmpegThreadArgs } from '../resourceProfile'

const AUDIO_INPUTS: FormatId[] = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a']
const AUDIO_OUTPUTS: FormatId[] = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a']
/** Video sources that may extract audio. */
const VIDEO_AUDIO_SOURCES: FormatId[] = ['mp4', 'mov', 'mkv', 'webm', 'avi']

function asAudioSettings(raw: ConversionRequest['settings']): AudioConversionSettings {
  const s = raw as Partial<AudioConversionSettings>
  return {
    bitrateKbps:
      typeof s.bitrateKbps === 'number' && s.bitrateKbps > 0
        ? Math.round(s.bitrateKbps)
        : DEFAULT_AUDIO_SETTINGS.bitrateKbps,
    sampleRate:
      typeof s.sampleRate === 'number' && s.sampleRate > 0
        ? Math.round(s.sampleRate)
        : DEFAULT_AUDIO_SETTINGS.sampleRate,
    channels: s.channels === 1 || s.channels === 2 ? s.channels : DEFAULT_AUDIO_SETTINGS.channels
  }
}

function encoderArgs(output: FormatId, settings: AudioConversionSettings): string[] {
  switch (output) {
    case 'mp3':
      return ['-c:a', 'libmp3lame', '-b:a', `${settings.bitrateKbps}k`]
    case 'aac':
    case 'm4a':
      return ['-c:a', 'aac', '-b:a', `${settings.bitrateKbps}k`]
    case 'ogg':
      return ['-c:a', 'libvorbis', '-b:a', `${settings.bitrateKbps}k`]
    case 'flac':
      return ['-c:a', 'flac', '-compression_level', '5']
    case 'wav':
      return ['-c:a', 'pcm_s16le']
    default:
      return ['-c:a', 'copy']
  }
}

function containerFormat(output: FormatId): string | null {
  switch (output) {
    case 'm4a':
      return 'ipod'
    case 'aac':
      return 'adts'
    default:
      return null
  }
}

export const audioAdapter: ConversionAdapter = {
  id: 'audio-ffmpeg',
  category: 'audio',

  supports(input: FormatId, output: FormatId): boolean {
    if (!getFfmpegPath()) return false
    if (!AUDIO_OUTPUTS.includes(output)) return false
    if (AUDIO_INPUTS.includes(input)) {
      return isConversionSupported(input, output)
    }
    // Allow video → audio extraction when compatibility graph permits
    if (VIDEO_AUDIO_SOURCES.includes(input) && categoryOf(output) === 'audio') {
      return isConversionSupported(input, output)
    }
    return false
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
        `Audio adapter does not support ${request.sourceFormat} → ${request.outputFormat}`,
        'UNSUPPORTED'
      )
    }

    const settings = asAudioSettings(request.settings)
    return withClaimedOutputPath(request.outputPath, async (outputPath) => {
    ensureParentDir(outputPath)

    onProgress?.({
      jobId: request.jobId,
      progress: 0.05,
      stage: 'probing',
      message: 'Analyzing audio'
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
      '-vn',
      ...encoderArgs(request.outputFormat, settings)
    ]

    if (settings.sampleRate) {
      args.push('-ar', String(settings.sampleRate))
    }
    if (settings.channels) {
      args.push('-ac', String(settings.channels))
    }

    const fmt = containerFormat(request.outputFormat)
    if (fmt) {
      args.push('-f', fmt)
    }

    args.push('-progress', 'pipe:2', '-nostats', outputPath)

    onProgress?.({
      jobId: request.jobId,
      progress: 0.15,
      stage: 'encoding',
      message: `Encoding ${request.outputFormat.toUpperCase()}`
    })

    try {
      const result = await runFfmpeg({
        args,
        signal,
        timeoutMs: 10 * 60 * 1000,
        onStderr: (chunk) => {
          const p = parseFfmpegProgress(chunk, duration)
          if (p != null) {
            onProgress?.({
              jobId: request.jobId,
              progress: 0.15 + p * 0.8,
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
        const hint = result.stderr.split('\n').filter(Boolean).slice(-3).join(' ')
        return fail(hint || 'FFmpeg audio conversion failed', 'CONVERSION_FAILED')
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
        error instanceof Error ? error.message : 'Audio conversion failed',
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
