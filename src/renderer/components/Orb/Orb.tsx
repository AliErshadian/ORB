import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { AppSettings, OrbState } from '@shared/types'
import { OrbVisual } from './OrbVisual'
import { OrbContextMenu } from './OrbContextMenu'

interface OrbProps {
  state: OrbState
  settings: AppSettings
  version: string
  onStateChange: (state: OrbState) => void
  onSettingsChange: (settings: AppSettings) => void
  /** When false, orb is visually deemphasized under an expanded panel. */
  compact?: boolean
  onOpenHistory?: () => void
  onOpenSettings?: () => void
  onOpenAbout?: () => void
  /** Keep the settings gear visible while the settings panel is open. */
  settingsOpen?: boolean
}

function resolveIntensity(
  settings: AppSettings
): AppSettings['animationIntensity'] {
  if (settings.resourceUsage === 'eco') return 'low'
  if (
    settings.resourceUsage === 'balanced' &&
    settings.animationIntensity === 'high'
  ) {
    return 'medium'
  }
  return settings.animationIntensity
}

export function Orb({
  state,
  settings,
  version,
  onStateChange,
  onSettingsChange,
  compact = true,
  onOpenHistory,
  onOpenSettings,
  onOpenAbout,
  settingsOpen = false
}: OrbProps): JSX.Element {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 })
  const [hovered, setHovered] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const keptExpandedForMenu = useRef(false)
  const draggingWindow = useRef(false)

  const size = settings.orbSize
  // Hide the gear while settings is open so it cannot steal Close clicks.
  const showChrome = (hovered || menuOpen) && !settingsOpen

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        if (state !== 'idle' && state !== 'converting') {
          onStateChange('idle')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state, onStateChange])

  useEffect(() => {
    function endDrag(): void {
      if (!draggingWindow.current) return
      draggingWindow.current = false
      void window.orb.window.endDrag()
    }
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    window.addEventListener('blur', endDrag)
    window.addEventListener('dragenter', endDrag)
    return () => {
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      window.removeEventListener('blur', endDrag)
      window.removeEventListener('dragenter', endDrag)
      endDrag()
    }
  }, [])

  const closeMenu = useCallback(
    (opts?: { keepExpanded?: boolean }) => {
      setMenuOpen(false)
      if (keptExpandedForMenu.current && !opts?.keepExpanded && compact) {
        keptExpandedForMenu.current = false
        void window.orb.window.setSize('compact')
      }
    },
    [compact]
  )

  const handleMouseEnter = useCallback(() => {
    setHovered(true)
    if (state === 'idle') onStateChange('hover')
  }, [state, onStateChange])

  const handleMouseLeave = useCallback(() => {
    setHovered(false)
    if (state === 'hover') onStateChange('idle')
  }, [state, onStateChange])

  const handleContextMenu = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      const rect = containerRef.current?.getBoundingClientRect()
      setMenuPos({
        x: event.clientX - (rect?.left ?? 0),
        y: event.clientY - (rect?.top ?? 0)
      })
      if (compact) {
        keptExpandedForMenu.current = true
        void window.orb.window.setSize('expanded')
      }
      setMenuOpen(true)
    },
    [compact]
  )

  const handlePointerDown = useCallback((event: React.PointerEvent) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement | null
    // Only skip interactive chrome — do not key off `.no-drag` (drop zone uses it).
    if (target?.closest('[data-no-move], button, a, input, select, textarea, label')) {
      return
    }
    draggingWindow.current = true
    void window.orb.window.startDrag()
  }, [])

  const handleHide = useCallback(async () => {
    closeMenu()
    await window.orb.window.hide()
  }, [closeMenu])

  const handleResetPosition = useCallback(async () => {
    closeMenu()
    await window.orb.window.resetPosition()
  }, [closeMenu])

  const handleToggleAlwaysOnTop = useCallback(async () => {
    closeMenu()
    const next = !settings.alwaysOnTop
    const result = await window.orb.settings.set({ alwaysOnTop: next })
    if (result.ok) onSettingsChange(result.data)
  }, [settings.alwaysOnTop, onSettingsChange, closeMenu])

  const handleQuit = useCallback(async () => {
    closeMenu()
    await window.orb.app.quit()
  }, [closeMenu])

  const openSettings = useCallback(() => {
    keptExpandedForMenu.current = false
    setMenuOpen(false)
    onOpenSettings?.()
  }, [onOpenSettings])

  return (
    <div
      ref={containerRef}
      className="relative flex cursor-grab items-center justify-center active:cursor-grabbing"
      style={{ width: size, height: size }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onContextMenu={handleContextMenu}
      onPointerDown={handlePointerDown}
      onClick={() => closeMenu()}
    >
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{
          scale: compact ? 1 : 0.72,
          opacity: compact ? 1 : 0.55,
          y: compact ? 0 : 36
        }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative overflow-hidden rounded-full"
      >
        <OrbVisual
          state={state}
          size={size}
          intensity={resolveIntensity(settings)}
        />
      </motion.div>

      <AnimatePresence>
        {showChrome && onOpenSettings && (
          <motion.button
            type="button"
            key="settings-btn"
            data-no-move
            title={t('menu.settings')}
            aria-label={t('menu.settings')}
            className="no-drag absolute bottom-1 right-1 z-40 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-slate-950/85 text-slate-200 hover:border-cyan-300/50 hover:text-cyan-100"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.15 }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              openSettings()
            }}
          >
            <SettingsIcon />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {menuOpen && (
          <div data-no-move className="contents">
            <OrbContextMenu
              x={menuPos.x}
              y={menuPos.y}
              alwaysOnTop={settings.alwaysOnTop}
              version={version}
              onHide={handleHide}
              onResetPosition={handleResetPosition}
              onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
              onOpenHistory={() => {
                keptExpandedForMenu.current = false
                setMenuOpen(false)
                onOpenHistory?.()
              }}
              onOpenSettings={openSettings}
              onOpenAbout={() => {
                keptExpandedForMenu.current = false
                setMenuOpen(false)
                onOpenAbout?.()
              }}
              onQuit={handleQuit}
              onClose={() => closeMenu()}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SettingsIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M19.4 13a7.8 7.8 0 0 0 .05-2l2.02-1.57-2-3.46-2.4.96a7.9 7.9 0 0 0-1.73-1L15 2h-6l-.34 2.93a7.9 7.9 0 0 0-1.73 1l-2.4-.96-2 3.46L4.55 11a7.8 7.8 0 0 0 0 2l-2.02 1.57 2 3.46 2.4-.96c.53.42 1.11.76 1.73 1L9 22h6l.34-2.93a7.9 7.9 0 0 0 1.73-1l2.4.96 2-3.46L19.4 13Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}
