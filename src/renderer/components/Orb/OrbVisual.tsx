import { AnimatePresence, motion } from 'framer-motion'
import type { AnimationIntensity, OrbState } from '@shared/types'
import { OrbParticles } from './OrbParticles'

interface OrbVisualProps {
  state: OrbState
  size: number
  intensity: AnimationIntensity
}

interface Palette {
  a: string
  b: string
  c: string
}

const PALETTES: Record<string, Palette> = {
  default: { a: '#22D3EE', b: '#3B82F6', c: '#A855F7' },
  success: { a: '#34D399', b: '#22D3EE', c: '#4ADE80' },
  error: { a: '#FB7185', b: '#F87171', c: '#EF4444' },
  converting: { a: '#38BDF8', b: '#818CF8', c: '#C084FC' }
}

function paletteFor(state: OrbState): Palette {
  if (state === 'error') return PALETTES.error
  if (state === 'success') return PALETTES.success
  if (state === 'converting' || state === 'detecting') return PALETTES.converting
  return PALETTES.default
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function OrbVisual({ state, size, intensity }: OrbVisualProps): JSX.Element {
  const palette = paletteFor(state)
  const reduceMotion = prefersReducedMotion()
  const isBusy = state === 'detecting' || state === 'converting' || state === 'suggestions'
  const showReceive = state === 'dragover'

  return (
    <div
      className="relative overflow-hidden rounded-full"
      style={{ width: size, height: size }}
      aria-label={`ORB ${state}`}
      role="img"
    >
      <motion.div
        className="relative h-full w-full overflow-hidden rounded-full"
        animate={{
          scale: reduceMotion
            ? 1
            : state === 'idle' || state === 'hover' || state === 'dragover'
              ? [1, 1.03, 1]
              : state === 'success'
                ? [1, 1.08, 1]
                : state === 'error'
                  ? [1, 0.97, 1.02, 1]
                  : 1
        }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : state === 'idle' || state === 'hover' || state === 'dragover'
              ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
              : state === 'success'
                ? { duration: 0.55, ease: 'easeOut' }
                : state === 'error'
                  ? { duration: 0.45, ease: 'easeInOut' }
                  : { type: 'spring', stiffness: 280, damping: 18 }
        }
      >
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          aria-hidden
        >
          <defs>
            <radialGradient id="orbCore" cx="50%" cy="55%" r="55%">
              <stop offset="0%" stopColor={palette.a} stopOpacity="1" />
              <stop offset="42%" stopColor={palette.b} stopOpacity="1" />
              <stop offset="78%" stopColor={palette.c} stopOpacity="1" />
              <stop offset="100%" stopColor="#0B1020" stopOpacity="1" />
            </radialGradient>
            <radialGradient id="orbSpecular" cx="35%" cy="28%" r="35%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.7" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="orbSheen" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
              <stop offset="35%" stopColor="#ffffff" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="orbClip">
              <circle cx="50" cy="50" r="50" />
            </clipPath>
          </defs>
          <g clipPath="url(#orbClip)">
            <circle cx="50" cy="50" r="50" fill="url(#orbCore)" />
            <circle cx="50" cy="50" r="50" fill="url(#orbSpecular)" />
            <circle cx="50" cy="50" r="50" fill="url(#orbSheen)" />
          </g>
          {/* Crisp circular edge — no outer bloom */}
          <circle
            cx="50"
            cy="50"
            r="49.2"
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="0.8"
          />
        </svg>

        <AnimatePresence>
          {showReceive && (
            <motion.div
              className="absolute inset-[6%] rounded-full border border-cyan-200/70"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: [0.35, 0.9, 0.35], scale: [0.96, 1, 0.96] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isBusy && (
            <motion.div
              className="absolute inset-[8%] rounded-full border-2 border-transparent"
              style={{
                borderTopColor: 'rgba(255,255,255,0.9)',
                borderRightColor: `${palette.a}77`
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, rotate: 360 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 0.2 },
                rotate: {
                  duration: state === 'detecting' ? 1.25 : 1.8,
                  repeat: Infinity,
                  ease: 'linear'
                }
              }}
            />
          )}
        </AnimatePresence>

        {state === 'converting' && (
          <motion.svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <motion.circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke={palette.a}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="80 210"
              animate={{ rotate: 360 }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '50% 50%' }}
            />
          </motion.svg>
        )}

        <AnimatePresence>
          {state === 'success' && (
            <motion.div
              className="absolute inset-0 rounded-full"
              initial={{ opacity: 0.85, scale: 0.75 }}
              animate={{ opacity: 0, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              style={{
                background: `radial-gradient(circle, ${palette.a}bb 0%, transparent 68%)`
              }}
            />
          )}
        </AnimatePresence>

        {state === 'error' && (
          <motion.div
            className="absolute inset-[5%] rounded-full border border-rose-300/70"
            animate={{ opacity: [0.3, 0.9, 0.3] }}
            transition={{ duration: 0.9, repeat: Infinity }}
          />
        )}

        {!reduceMotion && <OrbParticles color={palette.a} intensity={intensity} size={size} />}
      </motion.div>
    </div>
  )
}
