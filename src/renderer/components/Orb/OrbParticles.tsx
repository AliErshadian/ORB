import { motion } from 'framer-motion'
import type { AnimationIntensity } from '@shared/types'

interface OrbParticlesProps {
  color: string
  intensity: AnimationIntensity
  size: number
}

interface ParticleSpec {
  x: number
  y: number
  r: number
  delay: number
  duration: number
  drift: number
}

const PARTICLE_SETS: Record<AnimationIntensity, ParticleSpec[]> = {
  low: [
    { x: 0.35, y: 0.55, r: 1.4, delay: 0, duration: 3.2, drift: 3 },
    { x: 0.62, y: 0.42, r: 1.2, delay: 0.5, duration: 2.8, drift: 2 }
  ],
  medium: [
    { x: 0.32, y: 0.58, r: 1.8, delay: 0, duration: 2.8, drift: 4 },
    { x: 0.64, y: 0.4, r: 1.5, delay: 0.4, duration: 3.1, drift: 3 },
    { x: 0.5, y: 0.66, r: 1.6, delay: 0.8, duration: 2.6, drift: 4 },
    { x: 0.42, y: 0.44, r: 1.3, delay: 1.2, duration: 3.4, drift: 3 }
  ],
  high: [
    { x: 0.3, y: 0.52, r: 2, delay: 0, duration: 2.4, drift: 5 },
    { x: 0.66, y: 0.36, r: 1.7, delay: 0.2, duration: 2.7, drift: 4 },
    { x: 0.48, y: 0.64, r: 1.8, delay: 0.5, duration: 2.3, drift: 5 },
    { x: 0.38, y: 0.4, r: 1.4, delay: 0.9, duration: 3.0, drift: 3 },
    { x: 0.7, y: 0.55, r: 1.6, delay: 0.35, duration: 2.5, drift: 4 },
    { x: 0.54, y: 0.3, r: 1.3, delay: 1.1, duration: 2.8, drift: 3 }
  ]
}

/** Soft sparks kept inside the circle — no outer orbit trails. */
export function OrbParticles({
  color,
  intensity
}: OrbParticlesProps): JSX.Element {
  const particles = PARTICLE_SETS[intensity]

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
      {particles.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{
            left: `${p.x * 100}%`,
            top: `${p.y * 100}%`,
            width: p.r,
            height: p.r,
            marginLeft: -p.r / 2,
            marginTop: -p.r / 2,
            background: color,
            opacity: 0.85
          }}
          animate={{
            opacity: [0.15, 0.9, 0.15],
            y: [0, -p.drift, 0],
            x: [0, (i % 2 === 0 ? 1 : -1) * (p.drift * 0.3), 0]
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
        />
      ))}
    </div>
  )
}
