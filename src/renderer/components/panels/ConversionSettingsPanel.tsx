import { useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { FormatId } from '@shared/formats'
import type { FileAnalysis } from '../../../services/detection/types'
import type {
  AnyConversionSettings,
  ArchiveConversionSettings,
  AudioConversionSettings,
  DocumentConversionSettings,
  ImageConversionSettings,
  VideoConversionSettings
} from '../../../services/conversion/types'
import {
  DEFAULT_ARCHIVE_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_DOCUMENT_SETTINGS,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_VIDEO_SETTINGS
} from '../../../services/conversion/types'

interface ConversionSettingsPanelProps {
  file: FileAnalysis
  fileCount?: number
  outputFormat: FormatId
  defaultQuality: number
  onBack: () => void
  onClear: () => void
  onStart: (settings: AnyConversionSettings) => void
}

export function ConversionSettingsPanel({
  file,
  fileCount = 1,
  outputFormat,
  defaultQuality,
  onBack,
  onClear,
  onStart
}: ConversionSettingsPanelProps): JSX.Element {
  const { t } = useTranslation()
  const mode = resolveMode(file, outputFormat)
  const isBatch = fileCount > 1

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-sky-300/70">
            {t('settingsPanel.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">
            {isBatch
              ? t('settingsPanel.batchTitle', {
                  count: fileCount,
                  format: outputFormat.toUpperCase()
                })
              : `${file.format.toUpperCase()} → ${outputFormat.toUpperCase()}`}
          </div>
          {file.media?.durationSeconds != null && (
            <div className="text-[11px] text-slate-400">
              Duration {file.media.durationSeconds.toFixed(1)}s
              {file.media.videoCodec ? ` · ${file.media.videoCodec}` : ''}
              {file.media.audioCodec ? ` · ${file.media.audioCodec}` : ''}
            </div>
          )}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
            onClick={onBack}
          >
            {t('recommendations.back')}
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
            onClick={onClear}
          >
            {t('recommendations.clear')}
          </button>
        </div>
      </div>

      {mode === 'image' && (
        <ImageSettings
          file={file}
          outputFormat={outputFormat}
          defaultQuality={defaultQuality}
          lockDimensions={isBatch}
          onStart={onStart}
        />
      )}
      {mode === 'audio' && <AudioSettings onStart={onStart} />}
      {mode === 'video' && (
        <VideoSettings file={file} lockDimensions={isBatch} onStart={onStart} />
      )}
      {mode === 'document' && (
        <DocumentSettings defaultQuality={defaultQuality} outputFormat={outputFormat} onStart={onStart} />
      )}
      {mode === 'archive' && <ArchiveSettings onStart={onStart} />}
    </motion.div>
  )
}

function resolveMode(
  file: FileAnalysis,
  outputFormat: FormatId
): 'image' | 'audio' | 'video' | 'document' | 'archive' {
  const audioOut = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'].includes(outputFormat)
  const videoOut = ['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(outputFormat)

  if (file.category === 'archive') return 'archive'
  if (file.category === 'document') return 'document'
  if (file.category === 'audio' || (file.category === 'video' && audioOut)) {
    return 'audio'
  }
  if (file.category === 'video' || (file.format === 'gif' && videoOut)) {
    return 'video'
  }
  // PDF → image still uses document settings (page scale)
  if (file.format === 'pdf' && (outputFormat === 'png' || outputFormat === 'jpg' || outputFormat === 'txt')) {
    return 'document'
  }
  return 'image'
}

function ImageSettings({
  file,
  outputFormat,
  defaultQuality,
  lockDimensions,
  onStart
}: {
  file: FileAnalysis
  outputFormat: FormatId
  defaultQuality: number
  lockDimensions: boolean
  onStart: (settings: ImageConversionSettings) => void
}): JSX.Element {
  const { t } = useTranslation()
  const [quality, setQuality] = useState(defaultQuality || DEFAULT_IMAGE_SETTINGS.quality)
  const [preserveTransparency, setPreserveTransparency] = useState(true)
  const [stripMetadata, setStripMetadata] = useState(false)
  const [width, setWidth] = useState(
    !lockDimensions && file.image?.width ? String(file.image.width) : ''
  )
  const [height, setHeight] = useState(
    !lockDimensions && file.image?.height ? String(file.image.height) : ''
  )
  const lossy = ['jpg', 'jpeg', 'webp', 'avif'].includes(outputFormat)

  return (
    <>
      {lossy && (
        <label className="mb-3 block">
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>{t('settingsPanel.quality')}</span>
            <span>{quality}</span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-cyan-400"
          />
        </label>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2">
        <NumberField label={t('settingsPanel.width')} value={width} onChange={setWidth} />
        <NumberField label={t('settingsPanel.height')} value={height} onChange={setHeight} />
      </div>

      <Toggle
        label={t('settingsPanel.preserveTransparency')}
        checked={preserveTransparency}
        onChange={setPreserveTransparency}
      />
      <Toggle
        label={t('settingsPanel.stripMetadata')}
        checked={stripMetadata}
        onChange={setStripMetadata}
      />

      <StartButton
        onClick={() =>
          onStart({
            quality,
            width: width ? Number(width) : undefined,
            height: height ? Number(height) : undefined,
            keepAspectRatio: true,
            preserveTransparency,
            stripMetadata,
            background: '#ffffff'
          })
        }
      />
    </>
  )
}

function AudioSettings({
  onStart
}: {
  onStart: (settings: AudioConversionSettings) => void
}): JSX.Element {
  const { t } = useTranslation()
  const [bitrateKbps, setBitrateKbps] = useState(DEFAULT_AUDIO_SETTINGS.bitrateKbps)
  const [sampleRate, setSampleRate] = useState(String(DEFAULT_AUDIO_SETTINGS.sampleRate))
  const [channels, setChannels] = useState<'1' | '2'>('2')

  return (
    <>
      <label className="mb-3 block">
        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
          <span>{t('settingsPanel.bitrate')}</span>
          <span>
            {bitrateKbps} {t('common.kbps')}
          </span>
        </div>
        <input
          type="range"
          min={64}
          max={320}
          step={32}
          value={bitrateKbps}
          onChange={(e) => setBitrateKbps(Number(e.target.value))}
          className="w-full accent-cyan-400"
        />
      </label>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[11px] text-slate-400">
            {t('settingsPanel.sampleRate')}
          </span>
          <select
            value={sampleRate}
            onChange={(e) => setSampleRate(e.target.value)}
            className="field"
          >
            <option value="44100">44100 Hz</option>
            <option value="48000">48000 Hz</option>
            <option value="22050">22050 Hz</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] text-slate-400">
            {t('settingsPanel.channels')}
          </span>
          <select
            value={channels}
            onChange={(e) => setChannels(e.target.value as '1' | '2')}
            className="field"
          >
            <option value="2">{t('settingsPanel.stereo')}</option>
            <option value="1">{t('settingsPanel.mono')}</option>
          </select>
        </label>
      </div>

      <StartButton
        onClick={() =>
          onStart({
            bitrateKbps,
            sampleRate: Number(sampleRate),
            channels: Number(channels) as 1 | 2
          })
        }
      />
    </>
  )
}

function VideoSettings({
  file,
  lockDimensions,
  onStart
}: {
  file: FileAnalysis
  lockDimensions: boolean
  onStart: (settings: VideoConversionSettings) => void
}): JSX.Element {
  const { t } = useTranslation()
  const [width, setWidth] = useState(
    !lockDimensions && file.media?.width ? String(file.media.width) : ''
  )
  const [height, setHeight] = useState(
    !lockDimensions && file.media?.height ? String(file.media.height) : ''
  )
  const [videoBitrateKbps, setVideoBitrate] = useState(
    DEFAULT_VIDEO_SETTINGS.videoBitrateKbps ?? 2500
  )
  const [audioBitrateKbps, setAudioBitrate] = useState(
    DEFAULT_VIDEO_SETTINGS.audioBitrateKbps ?? 160
  )
  const [fps, setFps] = useState('')

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <NumberField label={t('settingsPanel.width')} value={width} onChange={setWidth} />
        <NumberField label={t('settingsPanel.height')} value={height} onChange={setHeight} />
      </div>

      <label className="mb-3 block">
        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
          <span>{t('settingsPanel.videoBitrate')}</span>
          <span>
            {videoBitrateKbps} {t('common.kbps')}
          </span>
        </div>
        <input
          type="range"
          min={500}
          max={8000}
          step={100}
          value={videoBitrateKbps}
          onChange={(e) => setVideoBitrate(Number(e.target.value))}
          className="w-full accent-cyan-400"
        />
      </label>

      <label className="mb-3 block">
        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
          <span>{t('settingsPanel.audioBitrate')}</span>
          <span>
            {audioBitrateKbps} {t('common.kbps')}
          </span>
        </div>
        <input
          type="range"
          min={64}
          max={320}
          step={32}
          value={audioBitrateKbps}
          onChange={(e) => setAudioBitrate(Number(e.target.value))}
          className="w-full accent-cyan-400"
        />
      </label>

      <NumberField label={t('settingsPanel.fps')} value={fps} onChange={setFps} />

      <StartButton
        onClick={() =>
          onStart({
            width: width ? Number(width) : undefined,
            height: height ? Number(height) : undefined,
            videoBitrateKbps,
            audioBitrateKbps,
            fps: fps ? Number(fps) : undefined
          })
        }
      />
    </>
  )
}

function DocumentSettings({
  defaultQuality,
  outputFormat,
  onStart
}: {
  defaultQuality: number
  outputFormat: FormatId
  onStart: (settings: DocumentConversionSettings) => void
}): JSX.Element {
  const { t } = useTranslation()
  const [quality, setQuality] = useState(defaultQuality || DEFAULT_DOCUMENT_SETTINGS.quality)
  const [pageScale, setPageScale] = useState(String(DEFAULT_DOCUMENT_SETTINGS.pageScale))
  const [maxPages, setMaxPages] = useState(String(DEFAULT_DOCUMENT_SETTINGS.maxPages))
  const isRaster = outputFormat === 'png' || outputFormat === 'jpg'

  return (
    <>
      {isRaster && (
        <>
          <label className="mb-3 block">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>{t('settingsPanel.quality')}</span>
              <span>{quality}</span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </label>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <NumberField
              label={t('settingsPanel.pageScale')}
              value={pageScale}
              onChange={setPageScale}
            />
            <NumberField
              label={t('settingsPanel.maxPages')}
              value={maxPages}
              onChange={setMaxPages}
            />
          </div>
        </>
      )}
      {!isRaster && (
        <p className="mb-3 text-[11px] leading-snug text-slate-400">
          {t('settingsPanel.officeHint')}
        </p>
      )}
      <StartButton
        onClick={() =>
          onStart({
            quality,
            pageScale: pageScale ? Number(pageScale) : DEFAULT_DOCUMENT_SETTINGS.pageScale,
            maxPages: maxPages ? Number(maxPages) : DEFAULT_DOCUMENT_SETTINGS.maxPages
          })
        }
      />
    </>
  )
}

function ArchiveSettings({
  onStart
}: {
  onStart: (settings: ArchiveConversionSettings) => void
}): JSX.Element {
  const { t } = useTranslation()
  const [compressionLevel, setCompressionLevel] = useState(
    DEFAULT_ARCHIVE_SETTINGS.compressionLevel
  )

  return (
    <>
      <label className="mb-3 block">
        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
          <span>{t('settingsPanel.compression')}</span>
          <span>{compressionLevel}</span>
        </div>
        <input
          type="range"
          min={0}
          max={9}
          value={compressionLevel}
          onChange={(e) => setCompressionLevel(Number(e.target.value))}
          className="w-full accent-cyan-400"
        />
      </label>
      <StartButton onClick={() => onStart({ compressionLevel })} />
    </>
  )
}

function NumberField({
  label,
  value,
  onChange
}: {
  label: string
  value: string
  onChange: (v: string) => void
}): JSX.Element {
  const { t } = useTranslation()
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-[11px] text-slate-400">{label}</span>
      <input
        type="number"
        min={1}
        value={value}
        placeholder={t('common.auto')}
        onChange={(e) => onChange(e.target.value)}
        className="field"
      />
    </label>
  )
}

function Toggle({
  label,
  checked,
  onChange
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <label className="mb-2 flex items-center gap-2 text-xs text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-cyan-400"
      />
      {label}
    </label>
  )
}

function StartButton({ onClick }: { onClick: () => void }): JSX.Element {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className="mt-2 w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-violet-400"
      onClick={onClick}
    >
      {t('settingsPanel.start')}
    </button>
  )
}
