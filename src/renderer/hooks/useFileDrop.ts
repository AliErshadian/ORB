import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FileAnalysis } from '../../services/detection/types'
import type { OrbState } from '@shared/types'

interface UseFileDropOptions {
  onStateChange: (state: OrbState) => void
  onAnalyzed: (files: FileAnalysis[], sourcePaths: string[]) => void
  onError: (message: string) => void
}

interface UseFileDropResult {
  isDragging: boolean
  isAnalyzing: boolean
  onDragEnter: (event: React.DragEvent) => void
  onDragOver: (event: React.DragEvent) => void
  onDragLeave: (event: React.DragEvent) => void
  onDrop: (event: React.DragEvent) => void
}

function hasFiles(event: React.DragEvent | DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

export function useFileDrop({
  onStateChange,
  onAnalyzed,
  onError
}: UseFileDropOptions): UseFileDropResult {
  const { t } = useTranslation()
  const [isDragging, setIsDragging] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const dragDepth = useRef(0)

  // Electron shows the "blocked" cursor unless dragover is cancelled at window level.
  useEffect(() => {
    const allowDrop = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }
    const blockNavigate = (event: DragEvent): void => {
      event.preventDefault()
    }
    window.addEventListener('dragenter', allowDrop)
    window.addEventListener('dragover', allowDrop)
    window.addEventListener('drop', blockNavigate)
    return () => {
      window.removeEventListener('dragenter', allowDrop)
      window.removeEventListener('dragover', allowDrop)
      window.removeEventListener('drop', blockNavigate)
    }
  }, [])

  const onDragEnter = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (!hasFiles(event)) return
      dragDepth.current += 1
      // Stop any window-move drag and keep size stable while hovering files.
      void window.orb.window.endDrag()
      setIsDragging(true)
      onStateChange('dragover')
    },
    [onStateChange]
  )

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (hasFiles(event)) {
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const onDragLeave = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) {
        setIsDragging(false)
        onStateChange('idle')
      }
    },
    [onStateChange]
  )

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      dragDepth.current = 0
      setIsDragging(false)

      const files = Array.from(event.dataTransfer.files)
      if (files.length === 0) {
        onStateChange('idle')
        void window.orb.window.setSize('compact')
        return
      }

      void (async () => {
        onStateChange('detecting')
        setIsAnalyzing(true)
        void window.orb.window.setSize('expanded')

        try {
          const paths: string[] = []
          const mimeHints: Array<string | undefined> = []

          for (const file of files) {
            const path = window.orb.files.getPathForFile(file)
            if (!path) {
              onError(t('errors.pathUnresolved', { name: file.name }))
              continue
            }
            paths.push(path)
            mimeHints.push(file.type || undefined)
          }

          if (paths.length === 0) {
            onStateChange('error')
            onError(t('errors.noDroppedFiles'))
            return
          }

          const result = await window.orb.files.analyze(paths, mimeHints)
          if (!result.ok) {
            onStateChange('error')
            onError(result.error)
            return
          }

          onAnalyzed(result.data, paths)
          onStateChange('suggestions')
        } catch (error) {
          onStateChange('error')
          onError(error instanceof Error ? error.message : t('errors.detectionFailed'))
        } finally {
          setIsAnalyzing(false)
        }
      })()
    },
    [onAnalyzed, onError, onStateChange, t]
  )

  return {
    isDragging,
    isAnalyzing,
    onDragEnter,
    onDragOver,
    onDragLeave,
    onDrop
  }
}
