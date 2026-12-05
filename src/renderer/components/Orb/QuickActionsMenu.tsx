import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import {
  layoutRadialActions,
  preferRadialStartAngle,
  type QuickActionId
} from '@shared/quickConvert'

const ACTION_IDS: QuickActionId[] = [
  'addFiles',
  'openFolder',
  'history',
  'quickConvert',
  'recentFiles',
  'settings',
  'pin',
  'hide'
]

interface QuickActionsMenuProps {
  open: boolean
  pinned: boolean
  orbSize: number
  onAction: (id: QuickActionId) => void
  onDismiss: () => void
}

export function QuickActionsMenu({
  open,
  pinned,
  orbSize,
  onAction,
  onDismiss
}: QuickActionsMenuProps): JSX.Element {
  const { t, i18n } = useTranslation()
  const rtl = i18n.dir() === 'rtl'
  const rootRef = useRef<HTMLDivElement>(null)
  const [preferSide, setPreferSide] = useState<
    'left' | 'right' | 'top' | 'bottom' | 'auto'
  >('auto')
  const [viewport, setViewport] = useState({ width: 420, height: 420 })

  useEffect(() => {
    if (!open) return

    const measure = (): void => {
      const el = rootRef.current
      const width = el?.clientWidth || window.innerWidth || 420
      const height = el?.clientHeight || window.innerHeight || 420
      setViewport({ width, height })
    }

    measure()
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measure())
        : null
    if (rootRef.current && ro) ro.observe(rootRef.current)
    window.addEventListener('resize', measure)

    void window.orb.window.getWorkArea().then((result) => {
      if (!result.ok || !result.data.windowBounds) return
      const work = result.data
      const win = result.data.windowBounds
      const centerX = win.x + win.width / 2
      const centerY = win.y + win.height / 2
      const distLeft = centerX - work.x
      const distRight = work.x + work.width - centerX
      const distTop = centerY - work.y
      const distBottom = work.y + work.height - centerY
      const min = Math.min(distLeft, distRight, distTop, distBottom)
      if (min === distLeft) setPreferSide('right')
      else if (min === distRight) setPreferSide('left')
      else if (min === distTop) setPreferSide('bottom')
      else if (min === distBottom) setPreferSide('top')
      else setPreferSide('auto')
    })

    return () => {
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [open])

  const layouts = useMemo(() => {
    // Keep buttons clear of the orb body, but never larger than the window allows.
    const desiredRadius = Math.max(orbSize * 0.72 + 52, 110)
    return layoutRadialActions(ACTION_IDS, {
      radius: desiredRadius,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      buttonRadius: 30,
      startAngleDeg: preferRadialStartAngle(preferSide)
    })
  }, [orbSize, preferSide, viewport.height, viewport.width])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault()
        onDismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onDismiss])

  const ringSize = Math.min(
    viewport.width,
    viewport.height,
    Math.max(orbSize + 100, 220)
  )

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="quick-actions-root"
          ref={rootRef}
          className="no-drag pointer-events-none absolute inset-0 z-30"
          data-no-move
          role="menu"
          aria-label={t('quickActions.title')}
          dir={rtl ? 'rtl' : 'ltr'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button
            type="button"
            aria-label={t('quickActions.dismiss')}
            className="pointer-events-auto absolute inset-0 cursor-default bg-slate-950/15"
            onClick={() => {
              if (!pinned) onDismiss()
            }}
          />

          {/* Centered radial stage — items are offsets from the middle */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.div
              className="pointer-events-none absolute rounded-full border border-cyan-300/20"
              style={{
                width: ringSize * 0.72,
                height: ringSize * 0.72,
                boxShadow:
                  '0 0 40px rgba(34,211,238,0.16), inset 0 0 28px rgba(168,85,247,0.1)'
              }}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            />

            {layouts.map((item, index) => {
              const labelKey = `quickActions.${item.id}` as const
              const isPin = item.id === 'pin'
              return (
                <div
                  key={item.id}
                  className="pointer-events-none absolute left-1/2 top-1/2"
                  style={{
                    // Keep position in plain CSS — Framer transform must not overwrite it.
                    transform: `translate(calc(-50% + ${item.x}px), calc(-50% + ${item.y}px))`
                  }}
                >
                  <motion.button
                    type="button"
                    role="menuitem"
                    data-no-move
                    title={t(labelKey)}
                    aria-label={t(labelKey)}
                    aria-pressed={isPin ? pinned : undefined}
                    className="pointer-events-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-[9px] font-medium leading-tight text-slate-100 shadow-[0_0_18px_rgba(99,102,241,0.35)] backdrop-blur-xl hover:border-cyan-300/50 hover:text-cyan-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 30% 25%, rgba(168,85,247,0.35), transparent 55%), radial-gradient(circle at 70% 75%, rgba(34,211,238,0.25), transparent 50%)'
                    }}
                    initial={{ scale: 0.35, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    transition={{
                      delay: index * 0.025,
                      type: 'spring',
                      stiffness: 420,
                      damping: 24
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      onAction(item.id)
                    }}
                  >
                    <span className="mb-0.5 text-cyan-200/95">
                      <ActionIcon id={item.id} pinned={pinned} />
                    </span>
                    <span className="max-w-[52px] truncate px-0.5">{t(labelKey)}</span>
                  </motion.button>
                </div>
              )
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ActionIcon({
  id,
  pinned
}: {
  id: QuickActionId
  pinned: boolean
}): JSX.Element {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true as const
  }
  switch (id) {
    case 'addFiles':
      return (
        <svg {...common}>
          <path
            d="M12 5v14M5 12h14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )
    case 'openFolder':
      return (
        <svg {...common}>
          <path
            d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-10Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </svg>
      )
    case 'history':
      return (
        <svg {...common}>
          <path
            d="M12 7v5l3 2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      )
    case 'quickConvert':
      return (
        <svg {...common}>
          <path
            d="M4 12h10M14 12l-3-3m3 3-3 3M20 7v10"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'recentFiles':
      return (
        <svg {...common}>
          <path
            d="M7 4h8l4 4v12H7V4Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path d="M15 4v4h4" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      )
    case 'settings':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M19.4 13a8 8 0 0 0 0-2l2-1.5-2-3.5-2.4 1a8 8 0 0 0-1.7-1L15 2H9l-.3 2.9a8 8 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a8 8 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a8 8 0 0 0 1.7 1L9 22h6l.3-2.9a8 8 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5Z"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </svg>
      )
    case 'pin':
      return (
        <svg {...common}>
          <path
            d={
              pinned
                ? 'M12 2v20M8 8h8l-1 5H9L8 8Zm0 0L6 4h12l-2 4'
                : 'M15 4.5 18 8l-4 1-5 5-2-2 5-5 1-4Zm-7 12-3 5'
            }
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'hide':
      return (
        <svg {...common}>
          <path
            d="M4 12s3.5-6 8-6 8 6 8 6-3.5 6-8 6-8-6-8-6Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="12" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.6" />
          <path d="M5 19 19 5" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      )
    default:
      return <span>•</span>
  }
}
