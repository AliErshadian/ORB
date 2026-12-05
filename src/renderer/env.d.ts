/// <reference types="vite/client" />

import type { OrbApi } from '../preload/index'

declare global {
  interface Window {
    orb: OrbApi
  }
}

export {}
