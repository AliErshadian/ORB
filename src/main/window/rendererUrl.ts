/**
 * Decide whether an ELECTRON_RENDERER_URL may be loaded into the orb window.
 * Packaged builds never load remote/dev URLs — only the bundled HTML file.
 */
export function resolveAllowedRendererUrl(
  envUrl: string | undefined,
  isPackaged: boolean
): string | null {
  if (isPackaged) return null
  if (!envUrl || typeof envUrl !== 'string') return null

  let parsed: URL
  try {
    parsed = new URL(envUrl)
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null

  const host = parsed.hostname.toLowerCase()
  const loopback =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host === '::1'

  if (!loopback) return null
  return parsed.toString()
}
