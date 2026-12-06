/** Shared ZIP creation settings (safe for renderer + main). */

export type ZipCompressionLevel = 'store' | 'fast' | 'normal' | 'maximum'

/**
 * Bundled 7-Zip (`7za`) supports AES-256 ZIP encryption via `-mem=AES256`.
 * Keep this in sync with the create path in `zipCreate.ts`.
 */
export const ZIP_AES256_SUPPORTED = true
