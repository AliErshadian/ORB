import { existsSync, mkdirSync, renameSync, rmSync, statSync, unlinkSync } from 'fs'
import { basename, join } from 'path'
import type { FormatId } from '../../../shared/formats'
import { isConversionSupported } from '../../recommendation/compatibility'
import { getSevenZipPath, runSevenZip } from '../engines/sevenZip'
import { getSevenZipThreadArgs } from '../resourceProfile'
import { extractRarArchive } from '../engines/unrar'
import {
  assertSafeArchiveMembers,
  parseSevenZipTechnicalListing
} from '../archiveSafety'
import {
  assertSafeExtractedTree,
  ensureParentDir,
  makeTempDirSafe,
  withClaimedOutputPath
} from '../pathUtils'
import type {
  ArchiveConversionSettings,
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult
} from '../types'
import { DEFAULT_ARCHIVE_SETTINGS } from '../types'

/** Formats we can extract from. RAR uses node-unrar-js; others use 7za. */
const ARCHIVE_INPUTS: FormatId[] = ['zip', '7z', 'tar', 'gz', 'rar']
/** Formats we can create (7za cannot write RAR). */
const ARCHIVE_OUTPUTS: FormatId[] = ['zip', '7z', 'tar', 'gz']

function asArchiveSettings(raw: ConversionRequest['settings']): ArchiveConversionSettings {
  const s = raw as Partial<ArchiveConversionSettings>
  return {
    compressionLevel:
      typeof s.compressionLevel === 'number'
        ? Math.min(9, Math.max(0, Math.round(s.compressionLevel)))
        : DEFAULT_ARCHIVE_SETTINGS.compressionLevel
  }
}

function sevenZipType(format: FormatId): string {
  switch (format) {
    case 'zip':
      return 'zip'
    case '7z':
      return '7z'
    case 'tar':
      return 'tar'
    case 'gz':
      return 'gzip'
    default:
      return format
  }
}

export const archiveAdapter: ConversionAdapter = {
  id: 'archive-7zip',
  category: 'archive',

  supports(input: FormatId, output: FormatId): boolean {
    // RAR→* still needs 7za to repack the extracted tree.
    if (!getSevenZipPath()) return false
    if (!ARCHIVE_INPUTS.includes(input) || !ARCHIVE_OUTPUTS.includes(output)) return false
    return isConversionSupported(input, output)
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

    if (!getSevenZipPath()) {
      return fail('7-Zip engine is missing', 'MISSING_ENGINE')
    }
    if (signal?.aborted) return fail('Conversion cancelled', 'CANCELLED')
    if (!existsSync(request.sourcePath)) return fail('Source file not found', 'SOURCE_MISSING')
    if (!this.supports(request.sourceFormat, request.outputFormat)) {
      return fail(
        `Archive adapter does not support ${request.sourceFormat} → ${request.outputFormat}`,
        'UNSUPPORTED'
      )
    }

    const settings = asArchiveSettings(request.settings)
    return withClaimedOutputPath(request.outputPath, async (outputPath) => {
    ensureParentDir(outputPath)

    const workDir = makeTempDirSafe('orb-arc-')
    const extractDir = join(workDir, 'extracted')
    mkdirSync(extractDir, { recursive: true })

    try {
      onProgress?.({
        jobId: request.jobId,
        progress: 0.08,
        stage: 'inspecting',
        message: 'Inspecting archive'
      })

      onProgress?.({
        jobId: request.jobId,
        progress: 0.2,
        stage: 'extracting',
        message:
          request.sourceFormat === 'rar'
            ? 'Extracting RAR archive'
            : 'Extracting archive'
      })

      if (request.sourceFormat === 'rar') {
        try {
          await extractRarArchive(request.sourcePath, extractDir, signal)
        } catch (error) {
          if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'CANCELLED') {
            return fail('Conversion cancelled', 'CANCELLED')
          }
          const message = error instanceof Error ? error.message : 'RAR extraction failed'
          const code =
            /password|Unsafe|exceeded|Multi-volume|size limit/i.test(message)
              ? 'UNSAFE_ARCHIVE'
              : 'CONVERSION_FAILED'
          return fail(message, code)
        }
      } else {
        // Preflight listing — reject Zip-Slip / bombs / encryption before writing any files.
        const listed = await runSevenZip({
          args: ['l', '-slt', '-y', request.sourcePath],
          signal,
          timeoutMs: 60_000
        })
        if (listed.cancelled) return fail('Conversion cancelled', 'CANCELLED')
        if (listed.code !== 0) {
          return fail(
            listed.stderr.trim() || listed.stdout.trim() || 'Archive listing failed',
            'CONVERSION_FAILED'
          )
        }
        try {
          const members = parseSevenZipTechnicalListing(listed.stdout)
          assertSafeArchiveMembers(members)
        } catch (error) {
          return fail(
            error instanceof Error ? error.message : 'Unsafe archive contents',
            'UNSAFE_ARCHIVE'
          )
        }

        const extract = await runSevenZip({
          args: ['x', request.sourcePath, `-o${extractDir}`, '-y', ...getSevenZipThreadArgs()],
          signal,
          timeoutMs: 180_000
        })

        if (extract.cancelled) return fail('Conversion cancelled', 'CANCELLED')
        if (extract.code !== 0) {
          return fail(
            extract.stderr.trim() || extract.stdout.trim() || 'Archive extraction failed',
            'CONVERSION_FAILED'
          )
        }

        try {
          assertSafeExtractedTree(extractDir)
        } catch (error) {
          return fail(
            error instanceof Error ? error.message : 'Unsafe archive contents',
            'UNSAFE_ARCHIVE'
          )
        }
      }

      onProgress?.({
        jobId: request.jobId,
        progress: 0.55,
        stage: 'compressing',
        message: `Creating ${request.outputFormat.toUpperCase()}`
      })

      if (existsSync(outputPath)) unlinkSync(outputPath)

      if (request.outputFormat === 'gz') {
        const tarPath = join(workDir, `${basename(request.sourcePath)}.tar`)
        const tarResult = await runSevenZip({
          args: ['a', '-ttar', tarPath, join(extractDir, '*'), '-y', ...getSevenZipThreadArgs()],
          signal,
          timeoutMs: 180_000
        })
        if (tarResult.cancelled) return fail('Conversion cancelled', 'CANCELLED')
        if (tarResult.code !== 0) {
          return fail(tarResult.stderr || 'TAR creation failed', 'CONVERSION_FAILED')
        }

        const gzResult = await runSevenZip({
          args: ['a', '-tgzip', outputPath, tarPath, '-y', ...getSevenZipThreadArgs()],
          signal,
          timeoutMs: 180_000
        })
        if (gzResult.cancelled) return fail('Conversion cancelled', 'CANCELLED')
        if (!existsSync(outputPath)) {
          const maybe = `${tarPath}.gz`
          if (existsSync(maybe)) renameSync(maybe, outputPath)
          else {
            return fail(gzResult.stderr || 'GZIP creation failed', 'CONVERSION_FAILED')
          }
        }
      } else {
        const type = sevenZipType(request.outputFormat)
        const compress = await runSevenZip({
          args: [
            'a',
            `-t${type}`,
            outputPath,
            join(extractDir, '*'),
            `-mx=${settings.compressionLevel}`,
            '-y',
            ...getSevenZipThreadArgs()
          ],
          signal,
          timeoutMs: 180_000
        })

        if (compress.cancelled) return fail('Conversion cancelled', 'CANCELLED')
        if (compress.code !== 0 || !existsSync(outputPath)) {
          return fail(
            compress.stderr.trim() || compress.stdout.trim() || 'Archive creation failed',
            'CONVERSION_FAILED'
          )
        }
      }

      if (!existsSync(outputPath) || statSync(outputPath).size === 0) {
        return fail('Archive conversion produced an empty file', 'CONVERSION_FAILED')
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
      if (existsSync(outputPath)) {
        try {
          unlinkSync(outputPath)
        } catch {
          // ignore
        }
      }
      return fail(
        error instanceof Error ? error.message : 'Archive conversion failed',
        'CONVERSION_FAILED'
      )
    } finally {
      try {
        rmSync(workDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
    })
  }
}
