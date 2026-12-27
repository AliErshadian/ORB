import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'fs'
import { dirname } from 'path'
import type { FormatId } from '../../../shared/formats'
import { isConversionSupported } from '../../recommendation/compatibility'
import {
  convertWithLibreOffice,
  getLibreOfficePath,
  isLibreOfficeAvailable,
  relocateOutput
} from '../engines/libreOffice'
import {
  copyText,
  csvToTxt,
  csvToXlsx,
  extractDocxText,
  extractPdfText,
  makeTempDir,
  renderPdfPages,
  settleMultiPageOutputs,
  textToPdf,
  csvToPdf,
  pdfCompress,
  xlsxToCsv,
  xlsxToPdf
} from '../engines/documentNative'
import { ensureParentDir, withClaimedOutputPath } from '../pathUtils'
import type {
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult,
  DocumentConversionSettings
} from '../types'
import { DEFAULT_DOCUMENT_SETTINGS } from '../types'

const DOC_INPUTS: FormatId[] = ['pdf', 'docx', 'odt', 'txt', 'xlsx', 'csv', 'pptx']

/** Conversions that work without LibreOffice. */
function nativeSupported(input: FormatId, output: FormatId): boolean {
  const key = `${input}->${output}`
  return new Set([
    'txt->txt',
    'txt->pdf',
    'pdf->txt',
    'pdf->pdf',
    'pdf->png',
    'pdf->jpg',
    'docx->txt',
    'xlsx->csv',
    'xlsx->pdf',
    'csv->xlsx',
    'csv->txt',
    'csv->csv',
    'csv->pdf'
  ]).has(key)
}

/** Conversions that require LibreOffice headless. */
function libreOfficeSupported(input: FormatId, output: FormatId): boolean {
  const key = `${input}->${output}`
  return new Set([
    'docx->pdf',
    'docx->odt',
    'odt->pdf',
    'odt->docx',
    'odt->txt',
    'pptx->pdf',
    'pptx->png',
    'xlsx->pdf'
  ]).has(key)
}

function libreOfficeFilter(output: FormatId): string {
  switch (output) {
    case 'pdf':
      return 'pdf'
    case 'docx':
      return 'docx'
    case 'odt':
      return 'odt'
    case 'txt':
      return 'txt:Text'
    case 'csv':
      return 'csv'
    case 'png':
      return 'png'
    case 'jpg':
      return 'jpg'
    default:
      return output
  }
}

function asDocSettings(raw: ConversionRequest['settings']): DocumentConversionSettings {
  const s = raw as Partial<DocumentConversionSettings>
  const quality =
    typeof s.quality === 'number' && Number.isFinite(s.quality)
      ? Math.min(100, Math.max(1, Math.round(s.quality)))
      : DEFAULT_DOCUMENT_SETTINGS.quality
  const pageScale =
    typeof s.pageScale === 'number' && Number.isFinite(s.pageScale) && s.pageScale > 0
      ? Math.min(4, s.pageScale)
      : DEFAULT_DOCUMENT_SETTINGS.pageScale
  const maxPages =
    typeof s.maxPages === 'number' && Number.isFinite(s.maxPages) && s.maxPages > 0
      ? Math.min(500, Math.round(s.maxPages))
      : DEFAULT_DOCUMENT_SETTINGS.maxPages
  return {
    quality,
    pageScale,
    maxPages,
    stripMetadata: s.stripMetadata === true
  }
}

export const documentAdapter: ConversionAdapter = {
  id: 'document',
  category: 'document',

  supports(input: FormatId, output: FormatId): boolean {
    if (!DOC_INPUTS.includes(input)) return false
    if (!isConversionSupported(input, output)) return false
    if (nativeSupported(input, output)) return true
    if (libreOfficeSupported(input, output)) return isLibreOfficeAvailable()
    return false
  },

  async convert(
    request: ConversionRequest,
    onProgress?: (progress: ConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<ConversionResult> {
    const started = Date.now()
    const sourceSize = existsSync(request.sourcePath)
      ? statSync(request.sourcePath).size
      : 0

    const fail = (error: string, errorCode: string): ConversionResult => ({
      jobId: request.jobId,
      success: false,
      sourceSize,
      durationMs: Date.now() - started,
      error,
      errorCode
    })

    if (signal?.aborted) return fail('Conversion cancelled', 'CANCELLED')
    if (!existsSync(request.sourcePath)) return fail('Source file not found', 'SOURCE_MISSING')
    if (!isConversionSupported(request.sourceFormat, request.outputFormat)) {
      return fail('Unsupported document conversion', 'UNSUPPORTED')
    }

    const settings = asDocSettings(request.settings)
    return withClaimedOutputPath(request.outputPath, async (outputPath) => {
    ensureParentDir(outputPath)

    const canNative = nativeSupported(request.sourceFormat, request.outputFormat)
    const canLibre = libreOfficeSupported(request.sourceFormat, request.outputFormat)
    const librePath = getLibreOfficePath()
    // Prefer LibreOffice for fidelity when installed; otherwise use native fallback.
    const useLibreOffice = canLibre && Boolean(librePath)
    const useNative = !useLibreOffice && canNative

    if (!useLibreOffice && !useNative) {
      return fail(
        canLibre
          ? 'LibreOffice is required for this conversion. Install LibreOffice or set LIBREOFFICE_BIN.'
          : `No conversion engine available for ${request.sourceFormat} → ${request.outputFormat}`,
        'MISSING_ENGINE'
      )
    }

    try {
      onProgress?.({
        jobId: request.jobId,
        progress: 0.1,
        stage: 'preparing',
        message: useLibreOffice ? 'Preparing document (LibreOffice)' : 'Preparing document'
      })

      if (useLibreOffice) {
        await runLibreOffice(request, outputPath, onProgress, signal)
      } else {
        await runNative(request, outputPath, settings, onProgress, signal)
      }

      if (signal?.aborted) {
        cleanup(outputPath)
        return fail('Conversion cancelled', 'CANCELLED')
      }

      if (!existsSync(outputPath)) {
        return fail('Document conversion produced no output', 'CONVERSION_FAILED')
      }

      onProgress?.({
        jobId: request.jobId,
        progress: 1,
        stage: 'done',
        message: 'Complete'
      })

      return {
        jobId: request.jobId,
        success: true,
        outputPath,
        sourceSize,
        outputSize: statSync(outputPath).size,
        durationMs: Date.now() - started
      }
    } catch (error) {
      cleanup(outputPath)
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: string }).code)
          : 'CONVERSION_FAILED'
      if (code === 'CANCELLED') return fail('Conversion cancelled', 'CANCELLED')
      return fail(
        error instanceof Error ? error.message : 'Document conversion failed',
        code === 'MISSING_ENGINE' ? 'MISSING_ENGINE' : 'CONVERSION_FAILED'
      )
    }
    })
  }
}

async function runNative(
  request: ConversionRequest,
  outputPath: string,
  settings: DocumentConversionSettings,
  onProgress?: (progress: ConversionProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  const { sourceFormat, outputFormat, sourcePath } = request

  if (signal?.aborted) throw Object.assign(new Error('cancelled'), { code: 'CANCELLED' })

  onProgress?.({
    jobId: request.jobId,
    progress: 0.35,
    stage: 'converting',
    message: `${sourceFormat.toUpperCase()} → ${outputFormat.toUpperCase()}`
  })

  if (sourceFormat === 'txt' && outputFormat === 'txt') {
    copyText(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'txt' && outputFormat === 'pdf') {
    await textToPdf(readFileSync(sourcePath, 'utf8'), outputPath)
    return
  }
  if (sourceFormat === 'pdf' && outputFormat === 'pdf') {
    await pdfCompress(sourcePath, outputPath, {
      stripMetadata: settings.stripMetadata === true,
      imageScale: settings.pageScale > 0 ? Math.min(1, settings.pageScale / 2) : 1,
      quality: settings.quality
    })
    return
  }
  if (sourceFormat === 'pdf' && outputFormat === 'txt') {
    const text = await extractPdfText(sourcePath)
    writeFileSync(outputPath, text || '(No extractable text)', 'utf8')
    return
  }
  if (sourceFormat === 'pdf' && (outputFormat === 'png' || outputFormat === 'jpg')) {
    const temp = makeTempDir('orb-pdf-')
    try {
      const pages = await renderPdfPages(sourcePath, temp, {
        format: outputFormat === 'jpg' ? 'jpg' : 'png',
        quality: settings.quality,
        scale: settings.pageScale,
        maxPages: settings.maxPages
      })
      settleMultiPageOutputs(pages, outputPath)
    } finally {
      try {
        rmSync(temp, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
    return
  }
  if (sourceFormat === 'docx' && outputFormat === 'txt') {
    const text = await extractDocxText(sourcePath)
    writeFileSync(outputPath, text || '(No extractable text)', 'utf8')
    return
  }
  if (sourceFormat === 'xlsx' && outputFormat === 'csv') {
    await xlsxToCsv(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'xlsx' && outputFormat === 'pdf') {
    await xlsxToPdf(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'csv' && outputFormat === 'xlsx') {
    await csvToXlsx(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'csv' && outputFormat === 'txt') {
    csvToTxt(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'csv' && outputFormat === 'pdf') {
    await csvToPdf(sourcePath, outputPath)
    return
  }
  if (sourceFormat === 'csv' && outputFormat === 'csv') {
    copyText(sourcePath, outputPath)
    return
  }

  throw new Error(`No native handler for ${sourceFormat} → ${outputFormat}`)
}

async function runLibreOffice(
  request: ConversionRequest,
  outputPath: string,
  onProgress?: (progress: ConversionProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  onProgress?.({
    jobId: request.jobId,
    progress: 0.3,
    stage: 'libreoffice',
    message: 'Converting with LibreOffice'
  })

  const outDir = dirname(outputPath)
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })

  const { outputPath: produced } = await convertWithLibreOffice({
    sourcePath: request.sourcePath,
    outFilter: libreOfficeFilter(request.outputFormat),
    outputDir: outDir,
    signal,
    timeoutMs: 180_000
  })

  if (produced !== outputPath) {
    if (existsSync(outputPath)) unlinkSync(outputPath)
    relocateOutput(produced, outputPath)
  }

  onProgress?.({
    jobId: request.jobId,
    progress: 0.9,
    stage: 'finalizing',
    message: 'Finalizing'
  })
}

function cleanup(path: string): void {
  if (existsSync(path)) {
    try {
      unlinkSync(path)
    } catch {
      // ignore
    }
  }
}
