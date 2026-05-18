import type { CreativeVariant } from './creative.generator.js'

export interface CreativeClassification {
  hookType: string
  emotionType: string
  layoutStructure: string
  textDensity: 'low' | 'medium' | 'high'
  facePresence: 'low' | 'medium' | 'high'
  platformFit: string
}

export function classifyCreative(
  creative: CreativeVariant,
  platformHint?: string,
): CreativeClassification {
  const hook = creative.hookType.toLowerCase()
  const layout = creative.layoutType.toLowerCase()
  const textLength = `${creative.headline} ${creative.primaryText}`.length

  const emotionType =
    hook === 'aspiration'
      ? 'transformation'
      : hook === 'urgency'
        ? 'fear_of_missing_out'
        : hook === 'social_proof'
          ? 'trust'
          : hook === 'offer'
            ? 'value'
            : 'confidence'

  const textDensity: 'low' | 'medium' | 'high' =
    textLength > 220 ? 'high' : textLength > 140 ? 'medium' : 'low'

  const facePresence: 'low' | 'medium' | 'high' =
    layout === 'testimonial' || layout === 'ugc' || layout === 'founder_story'
      ? 'high'
      : layout === 'before_after'
        ? 'medium'
        : 'low'

  const platformFit = (platformHint || 'meta').toLowerCase().includes('google')
    ? 'google_ads'
    : 'meta'

  return {
    hookType: creative.hookType,
    emotionType,
    layoutStructure: creative.layoutType,
    textDensity,
    facePresence,
    platformFit,
  }
}
