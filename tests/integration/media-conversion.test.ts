import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, unlinkSync, statSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import { getFfmpegPath, getFfprobePath } from '../../src/services/conversion/ffmpeg/paths'
import { runFfmpeg } from '../../src/services/conversion/ffmpeg/runner'
import { probeMedia } from '../../src/services/conversion/ffmpeg/probe'
import { audioAdapter } from '../../src/services/conversion/adapters/audioAdapter'
import { videoAdapter } from '../../src/services/conversion/adapters/videoAdapter'
import { matchSignatures } from '../../src/services/detection/signatures'
import { buildOutputPath } from '../../src/services/conversion/pathUtils'

const hasEngines = Boolean(getFfmpegPath() && getFfprobePath())

describe.skipIf(!hasEngines)('media engines', () => {
  it('resolves ffmpeg and ffprobe binaries', () => {
    expect(getFfmpegPath()).toBeTruthy()
    expect(getFfprobePath()).toBeTruthy()
    expect(existsSync(getFfmpegPath()!)).toBe(true)
    expect(existsSync(getFfprobePath()!)).toBe(true)
  })

  it('probes a generated wav file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-probe-'))
    const wavPath = join(dir, 'tone.wav')

    const gen = await runFfmpeg({
      args: [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=0.5',
        '-c:a',
        'pcm_s16le',
        wavPath
      ],
      timeoutMs: 30_000
    })
    expect(gen.code).toBe(0)
    expect(existsSync(wavPath)).toBe(true)

    const meta = await probeMedia(wavPath)
    expect(meta?.durationSeconds).toBeGreaterThan(0.3)
    expect(meta?.audioCodec).toBeTruthy()

    unlinkSync(wavPath)
  }, 60000)
})

describe.skipIf(!hasEngines)('audioAdapter real conversion', () => {
  it('converts WAV to MP3 with a valid MPEG frame header', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-audio-'))
    const wavPath = join(dir, 'tone.wav')

    const gen = await runFfmpeg({
      args: [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=880:duration=0.75',
        '-c:a',
        'pcm_s16le',
        wavPath
      ],
      timeoutMs: 30_000
    })
    expect(gen.code).toBe(0)

    const outputPath = buildOutputPath(wavPath, 'mp3', dir)
    const result = await audioAdapter.convert({
      jobId: randomUUID(),
      sourcePath: wavPath,
      sourceFormat: 'wav',
      outputFormat: 'mp3',
      outputPath,
      settings: { bitrateKbps: 128, sampleRate: 44100, channels: 2 }
    })

    expect(result.success).toBe(true)
    expect(result.outputPath).toBeTruthy()
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(statSync(result.outputPath!).size).toBeGreaterThan(500)

    const buf = readFileSync(result.outputPath!)
    // ID3 or MPEG frame sync
    const sig = matchSignatures(buf)
    expect(sig === 'mp3' || buf[0] === 0xff).toBe(true)

    const probed = await probeMedia(result.outputPath!)
    expect(probed?.durationSeconds).toBeGreaterThan(0.5)

    unlinkSync(wavPath)
    unlinkSync(result.outputPath!)
  }, 90000)

  it('converts WAV to FLAC losslessly', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-flac-'))
    const wavPath = join(dir, 'tone.wav')

    await runFfmpeg({
      args: [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=0.4',
        wavPath
      ],
      timeoutMs: 30_000
    })

    const outputPath = buildOutputPath(wavPath, 'flac', dir)
    const result = await audioAdapter.convert({
      jobId: randomUUID(),
      sourcePath: wavPath,
      sourceFormat: 'wav',
      outputFormat: 'flac',
      outputPath,
      settings: { bitrateKbps: 192 }
    })

    expect(result.success).toBe(true)
    expect(matchSignatures(readFileSync(result.outputPath!))).toBe('flac')

    unlinkSync(wavPath)
    unlinkSync(result.outputPath!)
  }, 90000)
})

describe.skipIf(!hasEngines)('videoAdapter real conversion', () => {
  it('converts a short generated MP4 to WebM', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orb-video-'))
    const mp4Path = join(dir, 'clip.mp4')

    const gen = await runFfmpeg({
      args: [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=blue:s=160x120:d=0.5',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=0.5',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        mp4Path
      ],
      timeoutMs: 60_000
    })
    expect(gen.code).toBe(0)
    expect(existsSync(mp4Path)).toBe(true)

    const outputPath = buildOutputPath(mp4Path, 'webm', dir)
    const result = await videoAdapter.convert({
      jobId: randomUUID(),
      sourcePath: mp4Path,
      sourceFormat: 'mp4',
      outputFormat: 'webm',
      outputPath,
      settings: {
        videoBitrateKbps: 400,
        audioBitrateKbps: 96,
        width: 160,
        height: 120
      }
    })

    expect(result.success).toBe(true)
    expect(existsSync(result.outputPath!)).toBe(true)
    expect(statSync(result.outputPath!).size).toBeGreaterThan(200)

    const probed = await probeMedia(result.outputPath!)
    expect(probed?.durationSeconds).toBeGreaterThan(0.2)
    expect(probed?.videoCodec || probed?.audioCodec).toBeTruthy()

    unlinkSync(mp4Path)
    unlinkSync(result.outputPath!)
  }, 180000)

  it('rejects unsupported pairs', () => {
    expect(videoAdapter.supports('mp4', 'docx')).toBe(false)
    expect(audioAdapter.supports('wav', 'png')).toBe(false)
  })
})
