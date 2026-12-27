import sharp from 'sharp'
import { getSharpConcurrency } from './resourceProfile'

/** Apply Sharp/libvips thread limits for the current resource profile. */
export function applyEngineRuntime(): void {
  sharp.concurrency(getSharpConcurrency())
  sharp.simd(true)
}
