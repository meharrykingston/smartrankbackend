import type { ScoredCreative } from './creative.scorer.js'

export function selectTopCreatives<T extends { score: number }>(
  creatives: T[],
  limit: number,
): T[] {
  const safeLimit = Math.max(1, limit)
  return [...creatives].sort((a, b) => b.score - a.score).slice(0, safeLimit)
}

export function resolveSelectionLimit(creativesRequested: number): {
  selectionLimit: number
  explanation?: string
} {
  const requested = Number(creativesRequested || 0)
  if (requested > 20) {
    return {
      selectionLimit: 10,
      explanation:
        'Selected highest-probability variants based on performance scoring model',
    }
  }
  return { selectionLimit: Math.max(1, requested || 5) }
}
