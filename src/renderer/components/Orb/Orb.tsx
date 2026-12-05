import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { AppSettings, OrbState } from '@shared/types'
import type { QuickActionId } from '@shared/quickConvert'
import { OrbVisual } from './OrbVisual'
import { OrbContextMenu } from './OrbContextMenu'
import { QuickActionsMenu } from './QuickActionsMenu'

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
  /** Hide quick actions while another workflow panel is open. */
  suppressQuickActions?: boolean
  onQuickAction?: (id: QuickActionId) => void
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
  settingsOpen = false,
  suppressQuickActions = false,
  onQuickAction
}: OrbProps): JSX.Element {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 })
  const [quickOpen, setQuickOpen] = useState(false)
  const [hovered, setHovered] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const keptExpandedForMenu = useRef(false)
  const draggingWindow = useRef(false)
  const pointerStart = useRef<{ x: number; y: number } | null>(null)
  const didDrag = useRef(false)

  const size = settings.orbSize
  const pinned = settings.quickActionsPinned
  // Hide the gear while settings is open so it cannot steal Close clicks.
  const showChrome = (hovered || menuOpen || quickOpen) && !settingsOpen

  useEffect(() => {
    if (suppressQuickActions && quickOpen && !pinned) {
      setQuickOpen(false)
    }
  }, [suppressQuickActions, quickOpen, pinned])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        if (quickOpen && !pinned) setQuickOpen(false)
        if (state !== 'idle' && state !== 'converting') {
          onStateChange('idle')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state, onStateChange, quickOpen, pinned])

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

  // File drag takes priority — close quick actions on dragover.
  useEffect(() => {
    if (state === 'dragover' && quickOpen) {
      setQuickOpen(false)
    }
  }, [state, quickOpen])

  const closeContextMenu = useCallback(
    (opts?: { keepExpanded?: boolean }) => {
      setMenuOpen(false)
      if (keptExpandedForMenu.current && !opts?.keepExpanded && compact && !quickOpen) {
        keptExpandedForMenu.current = false
        void window.orb.window.setSize('compact')
      }
    },
    [compact, quickOpen]
  )

  const openQuickActions = useCallback(() => {
    if (suppressQuickActions) return
    setMenuOpen(false)
    const reveal = (): void => setQuickOpen(true)
    if (compact) {
      keptExpandedForMenu.current = true
      // Expand first so radial layout measures the real window, not the compact orb.
      void window.orb.window.setSize('expanded').then(() => {
        window.requestAnimationFrame(reveal)
      })
    } else {
      reveal()
    }
  }, [compact, suppressQuickActions])

  const closeQuickActions = useCallback(() => {
    setQuickOpen(false)
    if (keptExpandedForMenu.current && compact && !menuOpen && !settingsOpen) {
      keptExpandedForMenu.current = false
      void window.orb.window.setSize('compact')
    }
  }, [compact, menuOpen, settingsOpen])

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
      setQuickOpen(false)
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
    pointerStart.current = { x: event.clientX, y: event.clientY }
    didDrag.current = false
    draggingWindow.current = true
    void window.orb.window.startDrag()
  }, [])

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    if (!pointerStart.current || !draggingWindow.current) return
    const dx = event.clientX - pointerStart.current.x
    const dy = event.clientY - pointerStart.current.y
    if (Math.hypot(dx, dy) > 6) didDrag.current = true
  }, [])

  const handleClick = useCallback(
    (event: React.MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('[data-no-move], button')) return
      if (didDrag.current) {
        didDrag.current = false
        return
      }
      if (menuOpen) {
        closeContextMenu()
        return
      }
      if (state === 'dragover' || state === 'detecting' || state === 'converting') {
        return
      }
      if (quickOpen) {
        if (!pinned) closeQuickActions()
        return
      }
      openQuickActions()
    },
    [
      closeContextMenu,
      closeQuickActions,
      menuOpen,
      openQuickActions,
      pinned,
      quickOpen,
      state
    ]
  )

  const handleHide = useCallback(async () => {
    closeContextMenu()
    closeQuickActions()
    await window.orb.window.hide()
  }, [closeContextMenu, closeQuickActions])

  const handleResetPosition = useCallback(async () => {
    closeContextMenu()
    await window.orb.window.resetPosition()
  }, [closeContextMenu])

  const handleToggleAlwaysOnTop = useCallback(async () => {
    closeContextMenu()
    const next = !settings.alwaysOnTop
    const result = await window.orb.settings.set({ alwaysOnTop: next })
    if (result.ok) onSettingsChange(result.data)
  }, [settings.alwaysOnTop, onSettingsChange, closeContextMenu])

  const handleQuit = useCallback(async () => {
    closeContextMenu()
    await window.orb.app.quit()
  }, [closeContextMenu])

  const openSettings = useCallback(() => {
    keptExpandedForMenu.current = false
    setMenuOpen(false)
    setQuickOpen(false)
    onOpenSettings?.()
  }, [onOpenSettings])

  const handleQuickAction = useCallback(
    async (id: QuickActionId) => {
      if (id === 'pin') {
        const result = await window.orb.settings.set({
          quickActionsPinned: !pinned
        })
        if (result.ok) onSettingsChange(result.data)
        return
      }
      if (id === 'hide') {
        await handleHide()
        return
      }
      if (!pinned) closeQuickActions()
      onQuickAction?.(id)
    },
    [closeQuickActions, handleHide, onQuickAction, onSettingsChange, pinned]
  )

  const menuVisible = quickOpen && !suppressQuickActions

  return (
    <div
      ref={containerRef}
      className={
        menuVisible
          ? 'absolute inset-0 z-20 flex cursor-grab items-center justify-center active:cursor-grabbing'
          : 'relative flex cursor-grab items-center justify-center active:cursor-grabbing'
      }
      style={menuVisible ? undefined : { width: size, height: size }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onContextMenu={handleContextMenu}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      aria-label={t('quickActions.orbLabel')}
      aria-expanded={quickOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (quickOpen) {
            if (!pinned) closeQuickActions()
          } else {
            openQuickActions()
          }
        }
      }}
    >
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{
          scale: compact && !menuVisible ? 1 : menuVisible ? 1 : 0.72,
          opacity: compact && !menuVisible ? 1 : menuVisible ? 1 : 0.55,
          y: compact && !menuVisible ? 0 : menuVisible ? 0 : 36
        }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative overflow-hidden rounded-full"
        style={{ width: size, height: size }}
      >
        <OrbVisual
          state={state}
          size={size}
          intensity={resolveIntensity(settings)}
        />
      </motion.div>

      <QuickActionsMenu
        open={menuVisible}
        pinned={pinned}
        orbSize={size}
        onAction={(id) => void handleQuickAction(id)}
        onDismiss={closeQuickActions}
      />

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
                setQuickOpen(false)
                onOpenHistory?.()
              }}
              onOpenSettings={openSettings}
              onOpenAbout={() => {
                keptExpandedForMenu.current = false
                setMenuOpen(false)
                setQuickOpen(false)
                onOpenAbout?.()
              }}
              onQuit={handleQuit}
              onClose={() => closeContextMenu()}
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
