import type { OrbState } from '@shared/types'

const DEMO_STATES: OrbState[] = [
  'idle',
  'hover',
  'dragover',
  'detecting',
  'suggestions',
  'converting',
  'success',
  'error'
]

interface OrbStateDemoProps {
  current: OrbState
  onSelect: (state: OrbState) => void
}

/**
 * Dev-only state cycler so Phase 2 animations can be reviewed without
 * waiting for later workflow phases. Hidden outside development.
 */
export function OrbStateDemo({ current, onSelect }: OrbStateDemoProps): JSX.Element | null {
  if (!import.meta.env.DEV) return null

  return (
    <div className="no-drag absolute bottom-1 left-1/2 z-40 flex -translate-x-1/2 gap-0.5 rounded-full border border-white/10 bg-slate-950/70 p-0.5 backdrop-blur-md">
      {DEMO_STATES.map((state) => (
        <button
          key={state}
          type="button"
          title={state}
          className={`h-2 w-2 rounded-full transition ${
            current === state ? 'bg-cyan-300 scale-125' : 'bg-slate-500/70 hover:bg-slate-300'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(state)
          }}
        />
      ))}
    </div>
  )
}
