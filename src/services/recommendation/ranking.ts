import type { FormatId } from '../../shared/formats'
import type { FileAnalysis } from '../detection/types'
import { categoryOf } from './compatibility'

export interface RecommendationReason {
  code: string
  message: string
}

export interface RankedRecommendation {
  format: FormatId
  score: number
  reasons: RecommendationReason[]
  tags: string[]
}

type RankContext = {
  analysis: FileAnalysis
  candidate: FormatId
}

/**
 * Score a single candidate output for the given source analysis.
 * Higher is better. Pure function — no I/O.
 */
export function scoreCandidate(ctx: RankContext): RankedRecommendation {
  const { analysis, candidate } = ctx
  const source = analysis.format
  let score = 50
  const reasons: RecommendationReason[] = []
  const tags: string[] = []

  const sourceCat = categoryOf(source)
  const outCat = categoryOf(candidate)

  // Prefer staying in-category unless extracting (video→audio, doc→image/text)
  if (sourceCat === outCat) {
    score += 8
  }

  // Same-format "re-encode / optimize" is valid but ranked lower than alternatives
  if (candidate === source || (source === 'jpeg' && candidate === 'jpg')) {
    score -= 12
    reasons.push({
      code: 'same_format',
      message: 'Re-encode in the same format for compression or compatibility tweaks'
    })
    tags.push('re-encode')
  }

  // Image-specific heuristics
  if (sourceCat === 'image') {
    if (candidate === 'webp') {
      score += 28
      reasons.push({
        code: 'web_optimized',
        message: 'Optimized web images with strong compression'
      })
      tags.push('web', 'size')
      if (analysis.image?.hasAlpha) {
        score += 6
        reasons.push({
          code: 'keeps_alpha',
          message: 'Preserves transparency'
        })
        tags.push('transparency')
      }
    }

    if (candidate === 'avif') {
      score += 26
      reasons.push({
        code: 'modern_web',
        message: 'Modern web optimization with excellent compression'
      })
      tags.push('web', 'modern')
    }

    if (candidate === 'jpg' || candidate === 'jpeg') {
      score += 18
      reasons.push({
        code: 'compatibility',
        message: 'Broad compatibility for photos and sharing'
      })
      tags.push('compatibility')
      if (analysis.image?.hasAlpha) {
        score -= 10
        reasons.push({
          code: 'loses_alpha',
          message: 'JPEG does not support transparency'
        })
      }
    }

    if (candidate === 'png') {
      score += 16
      reasons.push({
        code: 'lossless',
        message: 'Lossless quality; preserves transparency'
      })
      tags.push('lossless', 'transparency')
      if (analysis.image?.hasAlpha) score += 8
    }

    if (candidate === 'tiff') {
      score += 6
      reasons.push({
        code: 'archival',
        message: 'Suitable for archival or print workflows'
      })
      tags.push('archival')
    }

    if (source === 'heic' && (candidate === 'jpg' || candidate === 'jpeg')) {
      score += 18
      reasons.push({
        code: 'heic_compat',
        message: 'JPEG is the most compatible replacement for HEIC photos'
      })
      tags.push('compatibility')
    }

    if (source === 'svg' && (candidate === 'png' || candidate === 'webp')) {
      score += 12
      reasons.push({
        code: 'rasterize',
        message: 'Rasterize vector artwork for universal display'
      })
      tags.push('rasterize')
    }
  }

  // Video
  if (sourceCat === 'video') {
    if (candidate === 'webm') {
      score += 24
      reasons.push({
        code: 'web_playback',
        message: 'Efficient web playback'
      })
      tags.push('web')
    }
    if (candidate === 'mkv') {
      score += 20
      reasons.push({
        code: 'flexible_container',
        message: 'Flexible media container for archives'
      })
      tags.push('flexible')
    }
    if (candidate === 'mp4') {
      score += 22
      reasons.push({
        code: 'compatibility',
        message: 'Best compatibility across devices'
      })
      tags.push('compatibility')
    }
    if (outCat === 'audio') {
      score += 10
      reasons.push({
        code: 'extract_audio',
        message: 'Extract audio track from video'
      })
      tags.push('extract')
    }
  }

  // Audio
  if (sourceCat === 'audio') {
    if (candidate === 'mp3') {
      score += 24
      reasons.push({
        code: 'smaller_size',
        message: 'Smaller file size with universal support'
      })
      tags.push('size', 'compatibility')
    }
    if (candidate === 'flac') {
      score += 22
      reasons.push({
        code: 'lossless',
        message: 'Lossless compression'
      })
      tags.push('lossless')
    }
    if (candidate === 'aac' || candidate === 'm4a') {
      score += 20
      reasons.push({
        code: 'efficient_audio',
        message: 'Efficient audio for devices and streaming'
      })
      tags.push('efficient')
    }
    if (candidate === 'wav') {
      score += 12
      reasons.push({
        code: 'uncompressed',
        message: 'Uncompressed PCM for editing'
      })
      tags.push('editing')
    }
  }

  // Documents
  if (sourceCat === 'document') {
    if (candidate === 'pdf') {
      score += 28
      reasons.push({
        code: 'sharing',
        message: 'Ideal for document sharing and print-ready output'
      })
      tags.push('sharing')
    }
    if (candidate === 'txt') {
      score += 14
      reasons.push({
        code: 'extract_text',
        message: 'Plain text extraction where possible'
      })
      tags.push('extract')
    }
    if (source === 'pdf' && (candidate === 'png' || candidate === 'jpg')) {
      score += 18
      reasons.push({
        code: 'page_images',
        message: 'Render PDF pages as images'
      })
      tags.push('pages')
    }
    if (source === 'xlsx' && candidate === 'csv') {
      score += 22
      reasons.push({
        code: 'tabular_export',
        message: 'Export spreadsheet data as CSV'
      })
      tags.push('data')
    }
    if (source === 'csv' && candidate === 'xlsx') {
      score += 20
      reasons.push({
        code: 'spreadsheet',
        message: 'Open tabular data in a spreadsheet'
      })
      tags.push('spreadsheet')
    }
  }

  // Archives
  if (sourceCat === 'archive') {
    if (candidate === 'zip') {
      score += 20
      reasons.push({
        code: 'compatibility',
        message: 'Widely supported archive format'
      })
      tags.push('compatibility')
    }
    if (candidate === '7z') {
      score += 18
      reasons.push({
        code: 'compression',
        message: 'High compression ratio'
      })
      tags.push('size')
    }
  }

  // Size-aware nudge: large files prefer compressing formats
  if (analysis.size > 5 * 1024 * 1024) {
    if (['webp', 'avif', 'mp3', 'aac', 'webm', '7z'].includes(candidate)) {
      score += 6
      tags.push('large_file')
    }
  }

  if (reasons.length === 0) {
    reasons.push({
      code: 'supported',
      message: `Supported conversion to ${candidate.toUpperCase()}`
    })
  }

  return {
    format: candidate === 'jpeg' ? 'jpg' : candidate,
    score,
    reasons,
    tags: [...new Set(tags)]
  }
}

export function rankRecommendations(
  analysis: FileAnalysis,
  candidates: FormatId[]
): RankedRecommendation[] {
  return candidates
    .map((candidate) => scoreCandidate({ analysis, candidate }))
    .sort((a, b) => b.score - a.score || a.format.localeCompare(b.format))
}
