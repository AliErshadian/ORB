import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { FileAnalysis } from '../../../services/detection/types'
import type { FormatId } from '@shared/formats'
import {
  buildCompressSettings,
  compressOutputFormat,
  getCompressionCapability,
  type CompressionPreset
} from '../../../services/conversion/compression'
import type { AnyConversionSettings } from '../../../services/conversion/types'
import { categoryOf } from '../../../services/recommendation/compatibility'

export interface CompressionStartOptions {
  settings: AnyConversionSettings
  preset: CompressionPreset
  quality: number
  pngLossy: boolean
  stripMetadata: boolean
}

interface CompressionSettingsPanelProps {
  files: FileAnalysis[]
  onBack: () => void
  onCancel: () => void
  onStart: (options: CompressionStartOptions) => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

const PRESETS: CompressionPreset[] = ['recommended', 'balanced', 'maximum']

export function CompressionSettingsPanel({
  files,
  onBack,
  onCancel,
  onStart
}: CompressionSettingsPanelProps): JSX.Element {
  const { t } = useTranslation()
  const primary = files[0]
  const format = compressOutputFormat(primary.format) as FormatId
  const outputFormats = [...new Set(files.map((file) => compressOutputFormat(file.format)))]
  const mixedFormats = outputFormats.length > 1
  const hasPng = files.some((file) => compressOutputFormat(file.format) === 'png')
  const capabilities = files.map((file) => getCompressionCapability(file.format))
  const capability = mixedFormats
    ? {
        supported: true,
        mode: 'mixed' as const,
        reencodeWarning: capabilities.some((item) => item.reencodeWarning)
      }
    : capabilities[0]
  const category = categoryOf(primary.format)
  const totalSize = files.reduce((sum, f) => sum + f.size, 0)

  const [preset, setPreset] = useState<CompressionPreset>('recommended')
  const [quality, setQuality] = useState(82)
  const [pngLossy, setPngLossy] = useState(false)
  const [stripMetadata, setStripMetadata] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const modeLabel =
    capability.mode === 'lossless'
      ? t('compression.lossless')
      : capability.mode === 'mixed'
        ? t('compression.mixed')
        : t('compression.lossy')

  const settings = useMemo(() => {
    return buildCompressSettings(primary.format, preset, {
      quality,
      pngLossy: format === 'png' ? pngLossy : undefined,
      stripMetadata
    })
  }, [primary.format, preset, quality, pngLossy, stripMetadata, format])

  const showQuality =
    capability.mode === 'lossy' ||
    capability.mode === 'mixed' ||
    category === 'image' ||
    category === 'document'

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/90 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/70">
            {t('compression.title')}
          </div>
          <div className="truncate text-sm font-medium text-slate-50">
            {files.length === 1
              ? primary.name
              : t('actions.fileCount', { count: files.length })}
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
          onClick={onBack}
        >
          {t('compression.back')}
        </button>
      </div>

      <div className="mb-2 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.originalSize')}</div>
          <div className="text-slate-200">{formatBytes(totalSize)}</div>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="text-slate-500">{t('compression.outputFormat')}</div>
          <div className="truncate text-slate-200">
            {mixedFormats
              ? t('compression.mixedFormats')
              : format.toUpperCase()}
          </div>
        </div>
      </div>

      <div className="mb-2 flex items-center gap-2">
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
            capability.mode === 'lossless'
              ? 'bg-emerald-500/15 text-emerald-300'
              : capability.mode === 'mixed'
                ? 'bg-cyan-500/15 text-cyan-300'
                : 'bg-amber-500/15 text-amber-300'
          }`}
        >
          {modeLabel}
        </span>
      </div>

      <div className="mb-2 text-[10px] text-slate-500">{t('compression.noGuarantee')}</div>

      {capability.reencodeWarning && (
        <div className="mb-2 rounded-lg border border-amber-400/20 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-100">
          {t('compression.reencodeWarning')}
        </div>
      )}

      <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">
        {t('compression.preset')}
      </div>
      <div className="mb-3 flex gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={`flex-1 rounded-xl px-2 py-1.5 text-[11px] ${
              preset === p
                ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/40'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            onClick={() => {
              setPreset(p)
              const next = buildCompressSettings(primary.format, p, { pngLossy, stripMetadata })
              if ('quality' in next && typeof (next as { quality?: number }).quality === 'number') {
                setQuality((next as { quality: number }).quality)
              }
              if (p !== 'recommended') setStripMetadata(true)
            }}
          >
            {t(`compression.presets.${p}`)}
          </button>
        ))}
      </div>

      {showQuality && (
        <label className="mb-3 block">
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>{t('compression.quality')}</span>
            <span>{quality}</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={quality}
            className="w-full accent-emerald-400"
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </label>
      )}

      <button
        type="button"
        className="mb-2 text-[11px] text-cyan-300/80 hover:text-cyan-200"
        onClick={() => setShowAdvanced((v) => !v)}
      >
        {showAdvanced ? t('compression.hideAdvanced') : t('compression.showAdvanced')}
      </button>

      {showAdvanced && (
        <div className="mb-3 space-y-2 rounded-xl border border-white/5 bg-white/[0.03] p-2">
          {hasPng && (
            <label className="flex items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={pngLossy}
                onChange={(e) => setPngLossy(e.target.checked)}
              />
              {t('compression.pngLossy')}
            </label>
          )}
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            {t('compression.stripMetadata')}
          </label>
          {category === 'document' && format === 'pdf' && (
            <div className="text-[10px] text-slate-500">{t('compression.pdfNote')}</div>
          )}
        </div>
      )}

      <button
        type="button"
        className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2 text-sm font-medium text-white"
        onClick={() =>
          onStart({
            settings,
            preset,
            quality,
            pngLossy,
            stripMetadata
          })
        }
      >
        {t('compression.start')}
      </button>
      <button
        type="button"
        className="mt-1.5 w-full px-3 py-1 text-xs text-slate-500 hover:text-slate-300"
        onClick={onCancel}
      >
        {t('actions.cancel')}
      </button>
    </motion.div>
  )
}
