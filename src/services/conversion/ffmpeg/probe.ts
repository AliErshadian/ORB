import { runFfprobe } from './runner'
import type { MediaMetadata } from '../../detection/types'

interface FfprobeStream {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  sample_rate?: string
  channels?: number
  bit_rate?: string
  duration?: string
}

interface FfprobeFormat {
  duration?: string
  bit_rate?: string
  format_name?: string
}

interface FfprobeJson {
  streams?: FfprobeStream[]
  format?: FfprobeFormat
}

export async function probeMedia(filePath: string): Promise<MediaMetadata | undefined> {
  try {
    const result = await runFfprobe({
      args: [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath
      ],
      timeoutMs: 30_000
    })

    if (result.code !== 0) return undefined

    const json = JSON.parse(result.stdout) as FfprobeJson
    const video = json.streams?.find((s) => s.codec_type === 'video')
    const audio = json.streams?.find((s) => s.codec_type === 'audio')
    const duration =
      Number(json.format?.duration) ||
      Number(video?.duration) ||
      Number(audio?.duration) ||
      undefined

    const meta: MediaMetadata = {
      durationSeconds: duration && Number.isFinite(duration) ? duration : undefined,
      videoCodec: video?.codec_name,
      audioCodec: audio?.codec_name,
      width: video?.width,
      height: video?.height,
      bitrate: json.format?.bit_rate ? Number(json.format.bit_rate) : undefined,
      sampleRate: audio?.sample_rate ? Number(audio.sample_rate) : undefined,
      channels: audio?.channels
    }

    return meta
  } catch {
    return undefined
  }
}
