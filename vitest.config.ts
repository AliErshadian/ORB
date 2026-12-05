import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.{test,spec}.ts']
  },
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@services': resolve('src/services'),
      '@main': resolve('src/main')
    }
  }
})
