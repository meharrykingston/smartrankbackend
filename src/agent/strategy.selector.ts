import type { BusinessType } from './business.detector.js'

export type FunnelType =
  | 'landing_page'
  | 'whatsapp'
  | 'product_campaign'
  | 'lead_form'
  | 'consultation'

export function selectStrategy(industry: BusinessType, budget: number): FunnelType {
  if (industry === 'education' && budget > 15000) {
    return 'landing_page'
  }
  if (industry === 'local_business') {
    return 'whatsapp'
  }
  if (industry === 'ecommerce') {
    return 'product_campaign'
  }
  if (industry === 'healthcare') {
    return budget > 10000 ? 'landing_page' : 'lead_form'
  }
  if (industry === 'agency') {
    return 'lead_form'
  }
  return 'consultation'
}
