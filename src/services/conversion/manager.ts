import { EventEmitter } from 'events'
import type { FormatId } from '../../shared/formats'
import { imageAdapter } from './adapters/imageAdapter'
import { audioAdapter } from './adapters/audioAdapter'
import { videoAdapter } from './adapters/videoAdapter'
import { documentAdapter } from './adapters/documentAdapter'
import { archiveAdapter } from './adapters/archiveAdapter'
import type {
  ConversionAdapter,
  ConversionProgress,
  ConversionRequest,
  ConversionResult
} from './types'

export interface ConvertOptions {
  /** When false, skip complete/error emits (queue owns lifecycle). Progress still emits. */
  emitLifecycle?: boolean
}

class ConversionManager extends EventEmitter {
  private adapters: ConversionAdapter[] = [
    imageAdapter,
    audioAdapter,
    videoAdapter,
    documentAdapter,
    archiveAdapter
  ]
  private abortControllers = new Map<string, AbortController>()

  registerAdapter(adapter: ConversionAdapter): void {
    this.adapters = this.adapters.filter((a) => a.id !== adapter.id)
    this.adapters.push(adapter)
  }

  findAdapter(input: FormatId, output: FormatId): ConversionAdapter | null {
    return this.adapters.find((a) => a.supports(input, output)) ?? null
  }

  listAdapters(): ConversionAdapter[] {
    return [...this.adapters]
  }

  async convert(
    request: ConversionRequest,
    options: ConvertOptions = {}
  ): Promise<ConversionResult> {
    const emitLifecycle = options.emitLifecycle !== false
    const adapter = this.findAdapter(request.sourceFormat, request.outputFormat)
    if (!adapter) {
      const result: ConversionResult = {
        jobId: request.jobId,
        success: false,
        sourceSize: 0,
        durationMs: 0,
        error: `No conversion engine available for ${request.sourceFormat} → ${request.outputFormat}`,
        errorCode: 'NO_ADAPTER'
      }
      if (emitLifecycle) this.emit('error', result)
      return result
    }

    const controller = new AbortController()
    this.abortControllers.set(request.jobId, controller)

    try {
      const result = await adapter.convert(
        request,
        (progress: ConversionProgress) => this.emit('progress', progress),
        controller.signal
      )

      if (emitLifecycle) {
        if (result.success) this.emit('complete', result)
        else this.emit('error', result)
      }
      return result
    } finally {
      this.abortControllers.delete(request.jobId)
    }
  }

  cancel(jobId: string): boolean {
    const controller = this.abortControllers.get(jobId)
    if (!controller) return false
    controller.abort()
    return true
  }

  /** Abort every in-flight conversion (app quit / emergency cleanup). */
  cancelAll(): number {
    let count = 0
    for (const controller of this.abortControllers.values()) {
      controller.abort()
      count += 1
    }
    return count
  }

  activeJobCount(): number {
    return this.abortControllers.size
  }
}

export const conversionManager = new ConversionManager()
