export interface CreativeVariant {
  id: string
  hookType: string
  layoutType: string
  headline: string
  primaryText: string
  cta: string
}

const hookTypes = ['aspiration', 'urgency', 'social_proof', 'benefit', 'offer']
const layoutTypes = ['testimonial', 'ugc', 'product_focus', 'before_after', 'founder_story']
const ctas = ['Learn More', 'Get Started', 'Book Now', 'Shop Now', 'Apply Today']

function normalizeIndustry(industry: string): string {
  return (industry || 'business').trim().toLowerCase()
}

export function generateCreativeVariants(input: {
  industry: string
  platform: string
  audience: string
  creativesRequested: number
}): CreativeVariant[] {
  const industry = normalizeIndustry(input.industry)
  const platform = input.platform.toLowerCase()
  const audience = input.audience || 'general_audience'
  const requested = Math.max(1, Math.min(Number(input.creativesRequested || 10), 500))

  const variants: CreativeVariant[] = []

  for (let i = 0; i < requested; i += 1) {
    const hookType = hookTypes[i % hookTypes.length]
    const layoutType = layoutTypes[i % layoutTypes.length]
    const cta = ctas[i % ctas.length]
    variants.push({
      id: `cr_${Date.now()}_${i + 1}`,
      hookType,
      layoutType,
      headline: `${industry.toUpperCase()} Growth for ${audience} - ${hookType.replace('_', ' ')}`,
      primaryText: `Platform ${platform}: This ${layoutType.replace('_', ' ')} creative highlights ${hookType.replace('_', ' ')} outcomes for ${audience}.`,
      cta,
    })
  }

  return variants
}
