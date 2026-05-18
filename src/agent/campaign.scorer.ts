import type { BusinessType } from './business.detector.js'
import type { FunnelType } from './strategy.selector.js'

export interface PlanScore {
  audienceMatchScore: number
  platformFitScore: number
  hookStrengthScore: number
  budgetCompatibilityScore: number
  conversionProbabilityScore: number
  confidenceScore: number
  recommendation: string
}

export function scoreCampaign(input: {
  businessType: BusinessType
  platform: string
  funnel: FunnelType
  budget: number
  audience: string
  hook: string
}): PlanScore {
  const platform = input.platform.toLowerCase()

  const audienceMatchScore = input.audience.length > 3 ? 8.4 : 6.2
  const platformFitScore =
    (input.businessType === 'ecommerce' && platform.includes('meta')) ||
    (input.businessType === 'local_business' && (platform.includes('meta') || platform.includes('google')))
      ? 8.8
      : 7.4
  const hookStrengthScore = /(aspiration|urgency|social proof|offer)/i.test(input.hook) ? 8.7 : 7.1
  const budgetCompatibilityScore =
    input.budget >= 20000 ? 9.0 : input.budget >= 10000 ? 8.0 : input.budget >= 5000 ? 7.0 : 5.8
  const conversionProbabilityScore =
    input.funnel === 'product_campaign' ? 8.6 : input.funnel === 'landing_page' ? 8.2 : 7.3

  const confidenceScore = Number(
    (
      audienceMatchScore * 0.2 +
      platformFitScore * 0.2 +
      hookStrengthScore * 0.2 +
      budgetCompatibilityScore * 0.2 +
      conversionProbabilityScore * 0.2
    ).toFixed(2),
  )

  const recommendation =
    confidenceScore >= 8.5
      ? 'high probability campaign'
      : confidenceScore >= 7.3
        ? 'moderate probability campaign'
        : 'low probability campaign, improve targeting/hook'

  return {
    audienceMatchScore,
    platformFitScore,
    hookStrengthScore,
    budgetCompatibilityScore,
    conversionProbabilityScore,
    confidenceScore,
    recommendation,
  }
}
