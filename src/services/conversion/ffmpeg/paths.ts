import { existsSync } from 'fs'
import { join } from 'path'

/**
 * Resolve ffmpeg / ffprobe binaries.
 * Prefer static npm packages; fall back to PATH / env overrides.
 * Unpack asar paths for packaged Electron builds.
 */
function unpackAsar(binaryPath: string): string {
  return binaryPath.replace('app.asar', 'app.asar.unpacked')
}

export function getFfmpegPath(): string | null {
  if (process.env.FFMPEG_BIN && existsSync(process.env.FFMPEG_BIN)) {
    return process.env.FFMPEG_BIN
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffmpegStatic = require('ffmpeg-static') as string | null
    if (ffmpegStatic) {
      const resolved = unpackAsar(ffmpegStatic)
      if (existsSync(resolved)) return resolved
    }
  } catch {
    // package missing
  }

  // Dev fallback: project engines folder
  const local = join(process.cwd(), 'resources', 'engines', 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
  if (existsSync(local)) return local

  return null
}

export function getFfprobePath(): string | null {
  if (process.env.FFPROBE_BIN && existsSync(process.env.FFPROBE_BIN)) {
    return process.env.FFPROBE_BIN
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffprobeStatic = require('ffprobe-static') as { path?: string } | string
    const candidate =
      typeof ffprobeStatic === 'string' ? ffprobeStatic : ffprobeStatic.path
    if (candidate) {
      const resolved = unpackAsar(candidate)
      if (existsSync(resolved)) return resolved
    }
  } catch {
    // package missing
  }

  const local = join(
    process.cwd(),
    'resources',
    'engines',
    'ffmpeg',
    process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'
  )
  if (existsSync(local)) return local

  return null
}

export function assertMediaEnginesAvailable(): { ffmpeg: string; ffprobe: string } {
  const ffmpeg = getFfmpegPath()
  const ffprobe = getFfprobePath()
  if (!ffmpeg || !ffprobe) {
    throw new Error(
      'FFmpeg / FFprobe not found. Install ffmpeg-static and ffprobe-static, or set FFMPEG_BIN / FFPROBE_BIN.'
    )
  }
  return { ffmpeg, ffprobe }
}
