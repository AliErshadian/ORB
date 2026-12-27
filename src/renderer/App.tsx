import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Orb } from './components/Orb/Orb'
import { ActionSelectionPanel } from './components/panels/ActionSelectionPanel'
import { DetectionPanel } from './components/panels/DetectionPanel'
import { RecommendationPanel } from './components/panels/RecommendationPanel'
import { ConversionSettingsPanel } from './components/panels/ConversionSettingsPanel'
import { CompressionSettingsPanel } from './components/panels/CompressionSettingsPanel'
import { CompressionResultPanel } from './components/panels/CompressionResultPanel'
import {
  CreateZipPanel,
  type CreateZipSettings,
  type ZipSourceView
} from './components/panels/CreateZipPanel'
import {
  CreateZipResultPanel,
  type ZipResultSummary
} from './components/panels/CreateZipResultPanel'
import { ProgressPanel } from './components/panels/ProgressPanel'
import { SuccessPanel } from './components/panels/SuccessPanel'
import { BatchProgressPanel } from './components/panels/BatchProgressPanel'
import { HistoryPanel } from './components/panels/HistoryPanel'
import { SettingsPanel } from './components/panels/SettingsPanel'
import { AboutPanel } from './components/panels/AboutPanel'
import { RecentFilesPanel } from './components/panels/RecentFilesPanel'
import { QuickConvertConfirm } from './components/panels/QuickConvertConfirm'
import { useFileDrop } from './hooks/useFileDrop'
import { applyLanguage } from './i18n'
import type { AppSettings, OrbState, ThemeMode } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/types'
import type { FormatId } from '@shared/formats'
import type { QuickActionId, QuickConvertProfile } from '@shared/quickConvert'
import type { FileAnalysis } from '../services/detection/types'
import { recommendForFiles, type RecommendationResult } from '../services/recommendation'
import { isConversionSupported } from '../services/recommendation/compatibility'
import {
  buildCompressSettingsForFile,
  compressOutputFormat,
  filterCompressibleFiles
} from '../services/conversion/compression'
import type { CompressionStartOptions } from './components/panels/CompressionSettingsPanel'
import { matchQuickConvertProfile } from '../services/conversion/quickConvertMatch'
import type {
  AnyConversionSettings,
  ConversionProgress,
  ConversionResult
} from '../services/conversion/types'
import type { BatchSnapshot } from '@shared/jobs'
import { IpcChannels } from '@shared/ipc'
import { MAX_SELECTED_FILES } from '@shared/limits'

type PanelView =
  | 'none'
  | 'actionSelect'
  | 'detection'
  | 'recommendations'
  | 'settings'
  | 'compressionSettings'
  | 'compressionResult'
  | 'zipCreate'
  | 'zipResult'
  | 'progress'
  | 'batch'
  | 'success'
  | 'history'
  | 'appSettings'
  | 'about'
  | 'recentFiles'
  | 'quickConfirm'
  | 'error'

type WorkflowIntent = 'convert' | 'compress' | 'zip' | null

function prefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function pathKey(filePath: string): string {
  return filePath.replace(/\//g, '\\').toLowerCase()
}

function mergePaths(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing.map(pathKey))
  const next = [...existing]
  for (const item of incoming) {
    const key = pathKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    next.push(item)
    if (next.length >= MAX_SELECTED_FILES) break
  }
  return next
}

function mergeAnalyses(existing: FileAnalysis[], incoming: FileAnalysis[]): FileAnalysis[] {
  const map = new Map(existing.map((file) => [pathKey(file.path), file]))
  for (const file of incoming) {
    map.set(pathKey(file.path), file)
    if (map.size >= MAX_SELECTED_FILES) break
  }
  return Array.from(map.values())
}

function applyThemeClass(theme: ThemeMode): void {
  const dark = theme === 'dark' || (theme === 'system' && prefersDark())
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.classList.toggle('theme-light', !dark)
}

export default function App(): JSX.Element {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [orbState, setOrbState] = useState<OrbState>('idle')
  const [ready, setReady] = useState(false)
  const [version, setVersion] = useState('0.1.0')
  const [analyzedFiles, setAnalyzedFiles] = useState<FileAnalysis[]>([])
  const [droppedPaths, setDroppedPaths] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [panel, setPanel] = useState<PanelView>('none')
  const [selectedFormat, setSelectedFormat] = useState<FormatId | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState<ConversionProgress | null>(null)
  const [result, setResult] = useState<ConversionResult | null>(null)
  const [batchSnapshot, setBatchSnapshot] = useState<BatchSnapshot | null>(null)
  const [quickProfile, setQuickProfile] = useState<QuickConvertProfile | null>(null)
  const [statusToast, setStatusToast] = useState<string | null>(null)
  const [workflowIntent, setWorkflowIntent] = useState<WorkflowIntent>(null)
  const [zipResult, setZipResult] = useState<ZipResultSummary | null>(null)
  const [zipProgressLabel, setZipProgressLabel] = useState('archive.zip')
  const panelRef = useRef<PanelView>('none')
  const analyzedFilesRef = useRef<FileAnalysis[]>([])
  const droppedPathsRef = useRef<string[]>([])
  const workflowIntentRef = useRef<WorkflowIntent>(null)
  panelRef.current = panel
  analyzedFilesRef.current = analyzedFiles
  droppedPathsRef.current = droppedPaths
  workflowIntentRef.current = workflowIntent

  useEffect(() => {
    let cancelled = false

    async function bootstrap(): Promise<void> {
      try {
        const [settingsResult, versionResult] = await Promise.all([
          window.orb.settings.get(),
          window.orb.app.getVersion()
        ])
        if (cancelled) return
        if (settingsResult.ok) {
          setSettings(settingsResult.data)
          await applyLanguage(settingsResult.data.language)
          applyThemeClass(settingsResult.data.theme)
        }
        if (versionResult.ok) setVersion(versionResult.data)
      } catch (error) {
        console.error('[ORB] Failed to bootstrap settings:', error)
      } finally {
        if (!cancelled) setReady(true)
      }
    }

    void bootstrap()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    void applyLanguage(settings.language)
    applyThemeClass(settings.theme)

    if (settings.theme !== 'system') return

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (): void => applyThemeClass('system')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [settings.theme, settings.language])

  useEffect(() => {
    const offProgress = window.orb.on(IpcChannels.CONVERSION_PROGRESS, (...args) => {
      if (panelRef.current === 'batch') return
      const next = args[0] as ConversionProgress
      setProgress(next)
      if (next.jobId) setJobId(next.jobId)
    })
    const offComplete = window.orb.on(IpcChannels.CONVERSION_COMPLETE, (...args) => {
      if (panelRef.current === 'batch') return
      if (workflowIntentRef.current === 'zip') return
      const complete = args[0] as ConversionResult
      setResult(complete)
      setOrbState('success')
      setPanel(workflowIntentRef.current === 'compress' ? 'compressionResult' : 'success')
    })
    const offError = window.orb.on(IpcChannels.CONVERSION_ERROR, (...args) => {
      if (panelRef.current === 'batch') return
      // ZIP creation awaits the invoke; result handling lives in startZipCreation.
      if (workflowIntentRef.current === 'zip') return
      const failed = args[0] as ConversionResult
      if (failed.errorCode === 'CANCELLED') {
        setErrorMessage(t('errors.cancelled'))
      } else {
        setErrorMessage(failed.error ?? t('errors.generic'))
      }
      setOrbState('error')
      setPanel('error')
      void window.orb.window.setSize('expanded')
    })
    const offQueue = window.orb.on(IpcChannels.CONVERSION_QUEUE_UPDATE, (...args) => {
      setBatchSnapshot(args[0] as BatchSnapshot)
    })
    return () => {
      offProgress()
      offComplete()
      offError()
      offQueue()
    }
  }, [t])

  const recommendations: RecommendationResult[] = useMemo(
    () => (analyzedFiles.length > 0 ? recommendForFiles(analyzedFiles) : []),
    [analyzedFiles]
  )

  const primaryFile = analyzedFiles[0]
  const isBatch = analyzedFiles.length > 1

  const handleAnalyzed = useCallback((files: FileAnalysis[], sourcePaths: string[] = []) => {
    if (panelRef.current === 'progress' || panelRef.current === 'batch') return

    const mergeable = new Set<PanelView>([
      'actionSelect',
      'detection',
      'recommendations',
      'settings',
      'compressionSettings'
    ])
    const canMerge =
      analyzedFilesRef.current.length > 0 && mergeable.has(panelRef.current)

    const nextFiles = canMerge
      ? mergeAnalyses(analyzedFilesRef.current, files)
      : files
    const incomingSources =
      sourcePaths.length > 0 ? sourcePaths : files.map((file) => file.path)
    const nextSources = canMerge
      ? mergePaths(droppedPathsRef.current, incomingSources)
      : incomingSources

    setAnalyzedFiles(nextFiles)
    setDroppedPaths(nextSources)
    setErrorMessage(null)
    setSelectedFormat(null)
    setResult(null)
    setProgress(null)
    setJobId(null)
    setBatchSnapshot(null)
    setQuickProfile(null)
    setWorkflowIntent(null)
    setZipResult(null)
    setPanel('actionSelect')
    void window.orb.window.setSize('expanded')
  }, [])

  const handleError = useCallback((message: string) => {
    const mergeable = new Set<PanelView>([
      'actionSelect',
      'detection',
      'recommendations',
      'settings',
      'compressionSettings'
    ])
    if (analyzedFilesRef.current.length > 0 && mergeable.has(panelRef.current)) {
      setStatusToast(message)
      setErrorMessage(null)
      setOrbState('suggestions')
      void window.orb.window.setSize('expanded')
      return
    }
    setErrorMessage(message)
    setAnalyzedFiles([])
    setDroppedPaths([])
    setOrbState('error')
    setPanel('error')
    void window.orb.window.setSize('expanded')
  }, [])

  const drop = useFileDrop({
    onStateChange: setOrbState,
    onAnalyzed: handleAnalyzed,
    onError: handleError
  })

  const analyzePaths = useCallback(
    async (paths: string[]): Promise<FileAnalysis[] | null> => {
      if (paths.length === 0) return null
      setOrbState('detecting')
      setErrorMessage(null)
      const response = await window.orb.files.analyze(paths)
      if (!response.ok) {
        handleError(response.error)
        return null
      }
      if (response.data.length === 0) {
        handleError(t('errors.generic'))
        return null
      }
      handleAnalyzed(response.data, paths)
      setOrbState('suggestions')
      return response.data
    },
    [handleAnalyzed, handleError, t]
  )

  const pendingCompact = useRef(false)

  const compactWhenPanelGone = useCallback(() => {
    pendingCompact.current = true
    // Fallback if there is no exit animation / onExitComplete does not fire.
    window.setTimeout(() => {
      if (!pendingCompact.current) return
      pendingCompact.current = false
      void window.orb.window.setSize('compact')
    }, 220)
  }, [])

  const returnToOrb = useCallback(() => {
    setAnalyzedFiles([])
    setDroppedPaths([])
    setErrorMessage(null)
    setSelectedFormat(null)
    setResult(null)
    setProgress(null)
    setJobId(null)
    setBatchSnapshot(null)
    setQuickProfile(null)
    setStatusToast(null)
    setWorkflowIntent(null)
    setZipResult(null)
    setPanel('none')
    setOrbState('idle')
    compactWhenPanelGone()
  }, [compactWhenPanelGone])

  const clearAll = returnToOrb

  const closeSettings = useCallback(() => {
    setPanel('none')
    setOrbState('idle')
    compactWhenPanelGone()
  }, [compactWhenPanelGone])

  const openOverlayPanel = useCallback((next: PanelView) => {
    setPanel(next)
    void window.orb.window.setSize('expanded')
  }, [])

  const runConversionWithProfile = useCallback(
    async (file: FileAnalysis, profile: QuickConvertProfile) => {
      setSelectedFormat(profile.outputFormat)
      setPanel('progress')
      setOrbState('converting')
      setProgress({ jobId: '', progress: 0, stage: 'starting' })
      const response = await window.orb.conversion.start({
        sourcePath: file.path,
        sourceFormat: file.format,
        outputFormat: profile.outputFormat,
        settings: profile.settings as AnyConversionSettings
      })
      if (!response.ok) {
        setErrorMessage(response.error)
        setOrbState('error')
        setPanel('error')
        return
      }
      setJobId(response.data.jobId)
      setResult(response.data.result)
      if (response.data.result.success) {
        setOrbState('success')
        setPanel('success')
      } else if (response.data.result.errorCode !== 'CANCELLED') {
        setErrorMessage(response.data.result.error ?? t('errors.generic'))
        setOrbState('error')
        setPanel('error')
      }
    },
    [t]
  )

  const startQuickConvert = useCallback(async () => {
    const picked = await window.orb.dialog.pickFiles()
    if (!picked.ok) {
      handleError(picked.error)
      return
    }
    if (picked.data.length === 0) return
    const files = await analyzePaths(picked.data.slice(0, 1))
    if (!files || files.length === 0) return
    const file = files[0]
    const profilesResult = await window.orb.quickProfile.list(20)
    const profiles = profilesResult.ok ? profilesResult.data : []
    const match = matchQuickConvertProfile(file.format, profiles)
    if (!match) {
      setStatusToast(t('quickActions.noProfile'))
      setPanel('recommendations')
      setOrbState('suggestions')
      const top = recommendForFiles([file])[0]?.recommendations[0]?.format
      if (top) setSelectedFormat(top)
      return
    }
    setQuickProfile(match)
    setSelectedFormat(match.outputFormat)
    setPanel('quickConfirm')
  }, [analyzePaths, handleError, t])

  const handleQuickAction = useCallback(
    async (id: QuickActionId) => {
      switch (id) {
        case 'addFiles': {
          const picked = await window.orb.dialog.pickFiles()
          if (!picked.ok) {
            handleError(picked.error)
            return
          }
          if (picked.data.length === 0) return
          await analyzePaths(picked.data)
          return
        }
        case 'openFolder': {
          const picked = await window.orb.dialog.pickFolderFiles()
          if (!picked.ok) {
            handleError(picked.error)
            return
          }
          if (!picked.data) return
          if (picked.data.files.length === 0) {
            setStatusToast(t('quickActions.folderEmpty'))
            setErrorMessage(t('quickActions.folderEmpty'))
            setOrbState('error')
            setPanel('error')
            return
          }
          if (picked.data.truncated) {
            setStatusToast(t('quickActions.folderTruncated', { count: MAX_SELECTED_FILES }))
          }
          const files = await analyzePaths(picked.data.files)
          if (files) setDroppedPaths([picked.data.folderPath])
          return
        }
        case 'history':
          openOverlayPanel('history')
          return
        case 'quickConvert':
          await startQuickConvert()
          return
        case 'recentFiles':
          openOverlayPanel('recentFiles')
          return
        case 'settings':
          openOverlayPanel('appSettings')
          return
        default:
          return
      }
    },
    [analyzePaths, handleError, openOverlayPanel, startQuickConvert, t]
  )

  const continueFromDetection = useCallback(() => {
    setWorkflowIntent('convert')
    setPanel('recommendations')
    setOrbState('suggestions')
    const top = recommendations[0]?.recommendations[0]?.format
    if (top) setSelectedFormat(top)
  }, [recommendations])

  const chooseConvert = useCallback(() => {
    setWorkflowIntent('convert')
    setPanel('recommendations')
    setOrbState('suggestions')
    const top = recommendations[0]?.recommendations[0]?.format
    if (top) setSelectedFormat(top)
  }, [recommendations])

  const chooseCompress = useCallback(() => {
    const eligible = filterCompressibleFiles(analyzedFiles)
    if (eligible.length === 0) return
    setWorkflowIntent('compress')
    setSelectedFormat(compressOutputFormat(eligible[0].format))
    setPanel('compressionSettings')
    setOrbState('suggestions')
  }, [analyzedFiles])

  const chooseCreateZip = useCallback(() => {
    setWorkflowIntent('zip')
    setZipResult(null)
    setPanel('zipCreate')
    setOrbState('suggestions')
  }, [])

  const openSettingsForFormat = useCallback((format: FormatId) => {
    setSelectedFormat(format)
    setPanel('settings')
  }, [])

  const finishJobResult = useCallback(
    (jobResult: ConversionResult, intent: WorkflowIntent) => {
      setResult(jobResult)
      if (jobResult.success) {
        setOrbState('success')
        setPanel(intent === 'compress' ? 'compressionResult' : 'success')
      } else if (jobResult.errorCode !== 'CANCELLED') {
        setErrorMessage(jobResult.error ?? t('errors.generic'))
        setOrbState('error')
        setPanel('error')
      }
    },
    [t]
  )

  const startConversion = useCallback(
    async (conversionSettings: AnyConversionSettings) => {
      if (!primaryFile || !selectedFormat) return
      setErrorMessage(null)
      setWorkflowIntent('convert')

      if (isBatch) {
        const items = analyzedFiles
          .filter((file) => isConversionSupported(file.format, selectedFormat))
          .map((file) => ({
            sourcePath: file.path,
            sourceName: file.name,
            sourceFormat: file.format,
            outputFormat: selectedFormat,
            settings: conversionSettings as Record<string, unknown>
          }))

        if (items.length === 0) {
          setErrorMessage(t('errors.noCompatible'))
          setOrbState('error')
          setPanel('error')
          return
        }

        setPanel('batch')
        setOrbState('converting')
        const response = await window.orb.conversion.startBatch({ items })
        if (!response.ok) {
          setErrorMessage(response.error)
          setOrbState('error')
          setPanel('error')
          return
        }
        setBatchSnapshot(response.data)
        return
      }

      setPanel('progress')
      setOrbState('converting')
      setProgress({ jobId: '', progress: 0, stage: 'starting' })

      const response = await window.orb.conversion.start({
        sourcePath: primaryFile.path,
        sourceFormat: primaryFile.format,
        outputFormat: selectedFormat,
        settings: conversionSettings
      })

      if (!response.ok) {
        setErrorMessage(response.error)
        setOrbState('error')
        setPanel('error')
        return
      }

      setJobId(response.data.jobId)
      finishJobResult(response.data.result, 'convert')
    },
    [analyzedFiles, finishJobResult, isBatch, primaryFile, selectedFormat, t]
  )

  const startCompression = useCallback(
    async (options: CompressionStartOptions) => {
      const eligible = filterCompressibleFiles(analyzedFiles)
      if (eligible.length === 0) {
        setErrorMessage(t('actions.unsupportedCompress'))
        setOrbState('error')
        setPanel('error')
        return
      }
      setErrorMessage(null)
      setWorkflowIntent('compress')

      if (eligible.length > 1) {
        const items = eligible.map((file) => ({
          sourcePath: file.path,
          sourceName: file.name,
          sourceFormat: file.format,
          outputFormat: compressOutputFormat(file.format),
          settings: buildCompressSettingsForFile(file.format, options) as Record<string, unknown>
        }))
        setPanel('batch')
        setOrbState('converting')
        const response = await window.orb.conversion.startBatch({ items })
        if (!response.ok) {
          setErrorMessage(response.error)
          setOrbState('error')
          setPanel('error')
          return
        }
        setBatchSnapshot(response.data)
        return
      }

      const file = eligible[0]
      const outputFormat = compressOutputFormat(file.format)
      setSelectedFormat(outputFormat)
      setPanel('progress')
      setOrbState('converting')
      setProgress({ jobId: '', progress: 0, stage: 'starting' })

      const response = await window.orb.conversion.start({
        sourcePath: file.path,
        sourceFormat: file.format,
        outputFormat,
        settings: options.settings
      })

      if (!response.ok) {
        setErrorMessage(response.error)
        setOrbState('error')
        setPanel('error')
        return
      }

      setJobId(response.data.jobId)
      finishJobResult(response.data.result, 'compress')
    },
    [analyzedFiles, finishJobResult, t]
  )

  const startZipCreation = useCallback(
    async (settings: CreateZipSettings, sources: ZipSourceView[]) => {
      setErrorMessage(null)
      setWorkflowIntent('zip')
      setZipProgressLabel(settings.archiveFileName || 'archive.zip')
      setPanel('progress')
      setOrbState('converting')
      setProgress({ jobId: '', progress: 0, stage: 'starting' })

      const response = await window.orb.archive.createZip({
        sources: sources.map((s) => s.path),
        outputDirectory: settings.outputDirectory,
        archiveFileName: settings.archiveFileName,
        compression: settings.compression,
        preserveStructure: settings.preserveStructure,
        password: settings.password
      })

      if (!response.ok) {
        setErrorMessage(response.error)
        setOrbState('error')
        setPanel('error')
        return
      }

      setJobId(response.data.jobId)
      const zip = response.data.result
      if (zip.success && zip.outputPath && zip.outputSize != null) {
        setZipResult({
          outputPath: zip.outputPath,
          sourceTotalSize: zip.sourceTotalSize,
          outputSize: zip.outputSize,
          fileCount: zip.fileCount
        })
        setOrbState('success')
        setPanel('zipResult')
        return
      }

      if (zip.cancelled || zip.errorCode === 'CANCELLED') {
        setErrorMessage(t('errors.cancelled'))
      } else {
        setErrorMessage(zip.error ?? t('errors.generic'))
      }
      setOrbState('error')
      setPanel('error')
    },
    [t]
  )

  const cancelConversion = useCallback(async () => {
    if (!jobId) return
    if (workflowIntent === 'zip') {
      await window.orb.archive.cancelZip(jobId)
      return
    }
    await window.orb.conversion.cancel(jobId)
  }, [jobId, workflowIntent])

  const discardCompressedOutput = useCallback(async () => {
    if (!result?.outputPath) return
    await window.orb.conversion.discardOutput(result.outputPath)
    returnToOrb()
  }, [result, returnToOrb])

  if (!ready) {
    return <div className="w-full h-full bg-transparent" />
  }

  const panelOpen = panel !== 'none'

  return (
    <div
      className="no-drag relative flex h-full w-full items-center justify-center bg-transparent"
      onDragEnter={drop.onDragEnter}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      <Orb
        state={orbState}
        settings={settings}
        version={version}
        onStateChange={setOrbState}
        onSettingsChange={setSettings}
        compact={!panelOpen}
        onOpenHistory={() => openOverlayPanel('history')}
        onOpenSettings={() => openOverlayPanel('appSettings')}
        onOpenAbout={() => openOverlayPanel('about')}
        settingsOpen={panel === 'appSettings'}
        suppressQuickActions={panelOpen}
        onQuickAction={(id) => void handleQuickAction(id)}
      />

      <AnimatePresence
        mode="wait"
        onExitComplete={() => {
          if (!pendingCompact.current) return
          pendingCompact.current = false
          void window.orb.window.setSize('compact')
        }}
      >
        {panel === 'actionSelect' && analyzedFiles.length > 0 && (
          <ActionSelectionPanel
            key="actionSelect"
            files={analyzedFiles}
            onConvert={chooseConvert}
            onCompress={chooseCompress}
            onCreateZip={chooseCreateZip}
            onCancel={clearAll}
          />
        )}

        {panel === 'zipCreate' && (
          <CreateZipPanel
            key="zipCreate"
            initialPaths={
              droppedPaths.length > 0 ? droppedPaths : analyzedFiles.map((f) => f.path)
            }
            defaultOutputDirectory={settings.defaultOutputDirectory || undefined}
            onBack={() => {
              setWorkflowIntent(null)
              setPanel(analyzedFiles.length > 0 ? 'actionSelect' : 'none')
            }}
            onCancel={clearAll}
            onStart={(s, sources) => void startZipCreation(s, sources)}
          />
        )}

        {panel === 'detection' && analyzedFiles.length > 0 && (
          <DetectionPanel
            key="detection"
            files={analyzedFiles}
            onClear={clearAll}
            onContinue={continueFromDetection}
          />
        )}

        {panel === 'recommendations' && recommendations.length > 0 && (
          <RecommendationPanel
            key="recommendations"
            results={recommendations}
            selectedFormat={selectedFormat}
            onSelect={openSettingsForFormat}
            onBack={() => {
              setWorkflowIntent(null)
              setPanel('actionSelect')
            }}
            onClear={clearAll}
          />
        )}

        {panel === 'settings' && primaryFile && selectedFormat && (
          <ConversionSettingsPanel
            key="settings"
            file={primaryFile}
            fileCount={analyzedFiles.length}
            outputFormat={selectedFormat}
            defaultQuality={settings.defaultQuality}
            onBack={() => setPanel('recommendations')}
            onClear={clearAll}
            onStart={startConversion}
          />
        )}

        {panel === 'compressionSettings' &&
          filterCompressibleFiles(analyzedFiles).length > 0 && (
          <CompressionSettingsPanel
            key="compressionSettings"
            files={filterCompressibleFiles(analyzedFiles)}
            onBack={() => {
              setWorkflowIntent(null)
              setPanel('actionSelect')
            }}
            onCancel={clearAll}
            onStart={(options) => void startCompression(options)}
          />
        )}

        {panel === 'progress' && (primaryFile || workflowIntent === 'zip') && (
          <ProgressPanel
            key="progress"
            fileName={
              workflowIntent === 'zip'
                ? zipProgressLabel
                : (primaryFile?.name ?? zipProgressLabel)
            }
            progress={progress?.progress ?? 0}
            stage={progress?.stage ?? 'working'}
            onCancel={cancelConversion}
          />
        )}

        {panel === 'batch' && batchSnapshot && (
          <BatchProgressPanel
            key="batch"
            snapshot={batchSnapshot}
            onPause={() => void window.orb.conversion.pause()}
            onResume={() => void window.orb.conversion.resume()}
            onCancelBatch={() => void window.orb.conversion.cancelBatch()}
            onRetryFailed={() =>
              void window.orb.conversion.retryFailed(batchSnapshot.batchId ?? undefined)
            }
            onDone={clearAll}
          />
        )}

        {panel === 'success' && primaryFile && result?.success && result.outputPath && (
          <SuccessPanel
            key="success"
            fileName={primaryFile.name}
            result={result}
            onOpenFile={() => {
              if (result.outputPath) void window.orb.app.openPath(result.outputPath)
            }}
            onOpenFolder={() => {
              if (result.outputPath) void window.orb.app.showItemInFolder(result.outputPath)
            }}
            onConvertAgain={() => {
              setResult(null)
              setWorkflowIntent('convert')
              setPanel('recommendations')
              setOrbState('suggestions')
            }}
            onClear={clearAll}
          />
        )}

        {panel === 'compressionResult' && primaryFile && result?.success && (
          <CompressionResultPanel
            key="compressionResult"
            fileName={primaryFile.name}
            result={result}
            onOpenFile={() => {
              if (result.outputPath) void window.orb.app.openPath(result.outputPath)
            }}
            onOpenFolder={() => {
              if (result.outputPath) void window.orb.app.showItemInFolder(result.outputPath)
            }}
            onCompressAnother={() => {
              setResult(null)
              setWorkflowIntent(null)
              setPanel('actionSelect')
              setOrbState('suggestions')
            }}
            onDiscard={() => void discardCompressedOutput()}
            onDone={clearAll}
          />
        )}

        {panel === 'zipResult' && zipResult && (
          <CreateZipResultPanel
            key="zipResult"
            result={zipResult}
            onOpenZip={() => {
              void window.orb.app.openPath(zipResult.outputPath)
            }}
            onOpenFolder={() => {
              void window.orb.app.showItemInFolder(zipResult.outputPath)
            }}
            onCreateAnother={() => {
              setZipResult(null)
              setWorkflowIntent('zip')
              setPanel('zipCreate')
              setOrbState('suggestions')
            }}
            onDone={clearAll}
          />
        )}

        {panel === 'history' && (
          <HistoryPanel key="history" onClose={clearAll} />
        )}

        {panel === 'recentFiles' && (
          <RecentFilesPanel
            key="recentFiles"
            onClose={clearAll}
            onSelect={(path) => {
              void analyzePaths([path])
            }}
          />
        )}

        {panel === 'quickConfirm' && primaryFile && quickProfile && (
          <QuickConvertConfirm
            key="quickConfirm"
            fileName={primaryFile.name}
            sourceFormat={primaryFile.format}
            profile={quickProfile}
            onConfirm={() => {
              void runConversionWithProfile(primaryFile, quickProfile)
            }}
            onChooseFormat={() => {
              setPanel('recommendations')
              setOrbState('suggestions')
            }}
            onCancel={clearAll}
          />
        )}

        {panel === 'appSettings' && (
          <SettingsPanel
            key="appSettings"
            settings={settings}
            onChange={setSettings}
            onClose={closeSettings}
          />
        )}

        {panel === 'about' && (
          <AboutPanel key="about" version={version} onClose={clearAll} />
        )}
      </AnimatePresence>

      {statusToast && panel !== 'error' && (
        <div
          className="orb-toast no-drag absolute top-3 left-1/2 z-40 w-[90%] -translate-x-1/2 rounded-xl border border-cyan-400/20 bg-slate-950/85 px-3 py-2 text-center text-[11px] text-cyan-50 backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          {statusToast}
          <button
            type="button"
            className="mt-1 block w-full text-[10px] uppercase tracking-wider text-cyan-200/70 hover:text-cyan-100"
            onClick={() => setStatusToast(null)}
          >
            {t('errors.dismiss')}
          </button>
        </div>
      )}

      {(panel === 'error' || (errorMessage && orbState === 'error')) && (
        <div
          className="orb-toast-error no-drag absolute bottom-3 left-1/2 z-40 w-[90%] -translate-x-1/2 rounded-xl border border-rose-400/20 bg-rose-950/80 px-3 py-2 text-center text-[11px] text-rose-100 backdrop-blur-md"
          role="alert"
          aria-live="assertive"
        >
          {errorMessage ?? t('errors.generic')}
          <button
            type="button"
            className="mt-1 block w-full text-[10px] uppercase tracking-wider text-rose-200/70 hover:text-rose-100"
            onClick={clearAll}
          >
            {t('errors.dismiss')}
          </button>
        </div>
      )}
    </div>
  )
}
