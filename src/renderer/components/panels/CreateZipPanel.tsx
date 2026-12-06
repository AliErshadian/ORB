import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import {
  ZIP_AES256_SUPPORTED,
  type ZipCompressionLevel
} from '../../../shared/zipArchive'

export interface ZipSourceView {
  path: string
  name: string
  isDirectory: boolean
  size: number
}

export interface CreateZipSettings {
  archiveFileName: string
  outputDirectory: string
  compression: ZipCompressionLevel
  preserveStructure: boolean
  password?: string
}

interface CreateZipPanelProps {
  initialPaths: string[]
  defaultOutputDirectory?: string
  onBack: () => void
  onCancel: () => void
  onStart: (settings: CreateZipSettings, sources: ZipSourceView[]) => void
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const LEVELS: ZipCompressionLevel[] = ['store', 'fast', 'normal', 'maximum']

export function CreateZipPanel({
  initialPaths,
  defaultOutputDirectory,
  onBack,
  onCancel,
  onStart
}: CreateZipPanelProps): JSX.Element {
  const { t } = useTranslation()
  const [sources, setSources] = useState<ZipSourceView[]>([])
  const [loading, setLoading] = useState(true)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [archiveFileName, setArchiveFileName] = useState('archive.zip')
  const [outputDirectory, setOutputDirectory] = useState(defaultOutputDirectory ?? '')
  const [compression, setCompression] = useState<ZipCompressionLevel>('normal')
  const [preserveStructure, setPreserveStructure] = useState(true)
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const mergeSources = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return
    setResolveError(null)
    const response = await window.orb.archive.resolveSources(paths)
    if (!response.ok) {
      setResolveError(response.error)
      return
    }
    setSources((prev) => {
      const map = new Map(prev.map((s) => [s.path.toLowerCase(), s]))
      for (const item of response.data) {
        map.set(item.path.toLowerCase(), item)
      }
      return Array.from(map.values())
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      if (initialPaths.length > 0) {
        const response = await window.orb.archive.resolveSources(initialPaths)
        if (cancelled) return
        if (response.ok) {
          setSources(response.data)
          if (!defaultOutputDirectory && response.data[0]) {
            const first = response.data[0]
            const parent = first.path.replace(/[/\\][^/\\]+$/, '')
            setOutputDirectory(first.isDirectory ? first.path : parent)
          }
        } else {
          setResolveError(response.error)
        }
      }
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [defaultOutputDirectory, initialPaths])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  const totalSize = useMemo(
    () => sources.reduce((sum, s) => sum + Math.max(0, s.size), 0),
    [sources]
  )

  const removeSource = (path: string): void => {
    setSources((prev) => prev.filter((s) => s.path !== path))
  }

  const addFiles = async (): Promise<void> => {
    const picked = await window.orb.dialog.pickZipSources()
    if (picked.ok && picked.data.length > 0) await mergeSources(picked.data)
  }

  const addFolder = async (): Promise<void> => {
    const picked = await window.orb.dialog.pickDirectory()
    if (picked.ok && picked.data) await mergeSources([picked.data])
  }

  const pickOutput = async (): Promise<void> => {
    const picked = await window.orb.dialog.pickDirectory()
    if (picked.ok && picked.data) setOutputDirectory(picked.data)
  }

  const onDropMore = async (event: React.DragEvent): Promise<void> => {
    event.preventDefault()
    event.stopPropagation()
    const files = Array.from(event.dataTransfer.files)
    const paths = files
      .map((file) => window.orb.files.getPathForFile(file))
      .filter((p) => p.length > 0)
    if (paths.length > 0) await mergeSources(paths)
  }

  const handleStart = (): void => {
    setPasswordError(null)
    if (sources.length === 0) {
      setResolveError(t('zip.needSources'))
      return
    }
    if (!outputDirectory) {
      setResolveError(t('zip.needOutput'))
      return
    }
    if (password || passwordConfirm) {
      if (!ZIP_AES256_SUPPORTED) {
        setPasswordError(t('zip.encryptionUnavailable'))
        return
      }
      if (password !== passwordConfirm) {
        setPasswordError(t('zip.passwordMismatch'))
        return
      }
      if (password.length === 0) {
        setPasswordError(t('zip.passwordRequired'))
        return
      }
    }
    onStart(
      {
        archiveFileName,
        outputDirectory,
        compression,
        preserveStructure,
        password: password || undefined
      },
      sources
    )
  }

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/85 p-3 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      role="dialog"
      aria-label={t('zip.title')}
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onDrop={(e) => void onDropMore(e)}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300/70">
            {t('zip.title')}
          </div>
          <div className="text-sm font-medium text-slate-50">{t('zip.subtitle')}</div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
            onClick={onBack}
          >
            {t('zip.back')}
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
            onClick={onCancel}
          >
            {t('actions.cancel')}
          </button>
        </div>
      </div>

      <div className="mb-2 rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-2.5 py-2 text-[11px] text-slate-400">
        {t('zip.dropHint')}
      </div>

      <div className="mb-2 flex gap-1.5">
        <button
          type="button"
          className="flex-1 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/5"
          onClick={() => void addFiles()}
        >
          {t('zip.addFiles')}
        </button>
        <button
          type="button"
          className="flex-1 rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/5"
          onClick={() => void addFolder()}
        >
          {t('zip.addFolder')}
        </button>
      </div>

      <div className="mb-2 max-h-28 space-y-1 overflow-auto">
        {loading && <div className="text-[11px] text-slate-500">{t('zip.loading')}</div>}
        {!loading && sources.length === 0 && (
          <div className="text-[11px] text-slate-500">{t('zip.emptyList')}</div>
        )}
        {sources.map((item) => (
          <div
            key={item.path}
            className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/5 px-2.5 py-1.5"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-slate-100">{item.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {item.isDirectory ? t('zip.folder') : t('zip.file')} · {formatBytes(item.size)}
              </div>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] text-rose-200/80 hover:bg-rose-500/15"
              onClick={() => removeSource(item.path)}
            >
              {t('zip.remove')}
            </button>
          </div>
        ))}
      </div>

      <div className="mb-2 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-slate-300">
        {t('zip.totalSize')}: {formatBytes(totalSize)} · {t('zip.itemCount', { count: sources.length })}
      </div>

      <label className="mb-2 block text-[11px] text-slate-400">
        {t('zip.archiveName')}
        <input
          type="text"
          value={archiveFileName}
          onChange={(e) => setArchiveFileName(e.target.value)}
          className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400/40"
        />
      </label>

      <div className="mb-2">
        <div className="mb-1 text-[11px] text-slate-400">{t('zip.outputDirectory')}</div>
        <div className="flex gap-1.5">
          <div className="min-w-0 flex-1 truncate rounded-lg border border-white/10 bg-slate-900/60 px-2 py-1.5 text-[11px] text-slate-300">
            {outputDirectory || t('zip.noOutput')}
          </div>
          <button
            type="button"
            className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/5"
            onClick={() => void pickOutput()}
          >
            {t('zip.browse')}
          </button>
        </div>
      </div>

      <div className="mb-2">
        <div className="mb-1 text-[11px] text-slate-400">{t('zip.compression')}</div>
        <div className="grid grid-cols-2 gap-1">
          {LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              className={`rounded-lg border px-2 py-1.5 text-[11px] ${
                compression === level
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                  : 'border-white/10 text-slate-300 hover:bg-white/5'
              }`}
              onClick={() => setCompression(level)}
            >
              {t(`zip.levels.${level}`)}
            </button>
          ))}
        </div>
      </div>

      <label className="mb-2 flex items-center gap-2 text-[11px] text-slate-300">
        <input
          type="checkbox"
          checked={preserveStructure}
          onChange={(e) => setPreserveStructure(e.target.checked)}
          className="rounded border-white/20"
        />
        {t('zip.preserveStructure')}
      </label>

      {ZIP_AES256_SUPPORTED && (
        <div className="mb-2 space-y-1.5 rounded-xl border border-white/5 bg-white/[0.03] p-2">
          <div className="text-[11px] font-medium text-slate-200">{t('zip.passwordTitle')}</div>
          <div className="text-[10px] leading-relaxed text-slate-500">{t('zip.encryptionNote')}</div>
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('zip.password')}
            autoComplete="new-password"
            className="w-full rounded-lg border border-white/10 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400/40"
          />
          <input
            type={showPassword ? 'text' : 'password'}
            value={passwordConfirm}
            onChange={(e) => setPasswordConfirm(e.target.value)}
            placeholder={t('zip.passwordConfirm')}
            autoComplete="new-password"
            className="w-full rounded-lg border border-white/10 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400/40"
          />
          <label className="flex items-center gap-2 text-[11px] text-slate-400">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
            />
            {t('zip.showPassword')}
          </label>
          {passwordError && (
            <div className="text-[11px] text-rose-300">{passwordError}</div>
          )}
        </div>
      )}

      {resolveError && <div className="mb-2 text-[11px] text-rose-300">{resolveError}</div>}

      <button
        type="button"
        disabled={sources.length === 0 || loading}
        className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
        onClick={handleStart}
      >
        {t('zip.start')}
      </button>
    </motion.div>
  )
}
