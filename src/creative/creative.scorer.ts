import type { CreativeClassification } from './creative.classifier.js'
import type { CreativeVariant } from './creative.generator.js'

export interface ScoredCreative {
  creativeId: string
  score: number
  breakdown: {
    hookStrengthScore: number
    audienceMatchScore: number
    platformFitScore: number
    visualStructureScore: number
    historicalSimilarityScore: number
  }
}

function scoreFromHook(hook: string): number {
  switch (hook) {
    case 'aspiration':
      return 8.8
    case 'social_proof':
      return 8.4
    case 'offer':
      return 8.3
    case 'urgency':
      return 8.0
    default:
      return 7.4
  }
}

export function scoreCreative(
  creative: CreativeVariant,
  classification: CreativeClassification,
  businessContext: { industry: string; platform: string; audience: string },
): ScoredCreative {
  const platform = businessContext.platform.toLowerCase()
  const audience = businessContext.audience.toLowerCase()
  const industry = businessContext.industry.toLowerCase()

  const hookStrengthScore = scoreFromHook(classification.hookType)

  const audienceMatchScore =
    creative.headline.toLowerCase().includes(audience.split(' ')[0] || 'audience') ? 8.5 : 7.2

  const platformFitScore =
    (platform.includes('meta') && classification.platformFit === 'meta') ||
    (platform.includes('google') && classification.platformFit === 'google_ads')
      ? 8.8
      : 6.9

  const visualStructureScore =
    classification.layoutStructure === 'testimonial' || classification.layoutStructure === 'ugc'
      ? 8.6
      : classification.layoutStructure === 'before_after'
        ? 8.0
        : 7.5

  const historicalSimilarityScore =
    industry === 'education' && classification.hookType === 'aspiration'
      ? 8.9
      : industry === 'ecommerce' && classification.hookType === 'offer'
        ? 8.8
        : 7.6

  const score = Number(
    (
      hookStrengthScore * 0.25 +
      audienceMatchScore * 0.2 +
      platformFitScore * 0.2 +
      visualStructureScore * 0.2 +
      historicalSimilarityScore * 0.15
    ).toFixed(2),
  )

  return {
    creativeId: creative.id,
    score,
    breakdown: {
      hookStrengthScore,
      audienceMatchScore,
      platformFitScore,
      visualStructureScore,
      historicalSimilarityScore,
    },
  }
}
