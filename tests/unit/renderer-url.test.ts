import { describe, expect, it } from 'vitest'
import { resolveAllowedRendererUrl } from '../../src/main/window/rendererUrl'

describe('resolveAllowedRendererUrl', () => {
  it('rejects any URL when the app is packaged', () => {
    expect(
      resolveAllowedRendererUrl('http://localhost:5173/', true)
    ).toBeNull()
    expect(
      resolveAllowedRendererUrl('https://attacker.example/', true)
    ).toBeNull()
  })

  it('allows only loopback http(s) URLs in development', () => {
    expect(resolveAllowedRendererUrl('http://localhost:5173/', false)).toBe(
      'http://localhost:5173/'
    )
    expect(resolveAllowedRendererUrl('http://127.0.0.1:5173/', false)).toBe(
      'http://127.0.0.1:5173/'
    )
    expect(resolveAllowedRendererUrl('https://attacker.example/', false)).toBeNull()
    expect(resolveAllowedRendererUrl('file:///tmp/x.html', false)).toBeNull()
    expect(resolveAllowedRendererUrl('not a url', false)).toBeNull()
  })
})
