import type { FunnelType } from './strategy.selector.js'

export interface PlannerDraft {
  platform: string
  funnel: FunnelType
  audience: string
  hook: string
  workflow: string
}

export interface ExecutionGraph {
  workflow: string
  connectors: string[]
  steps: string[]
}

export function buildExecutionGraph(plan: PlannerDraft): ExecutionGraph {
  const platform = plan.platform.toLowerCase()

  if (platform.includes('meta')) {
    return {
      workflow: plan.workflow || 'meta_campaign_launch',
      connectors: ['cloudinary', 'meta_ads'],
      steps: ['generate_creatives', 'generate_copy', 'deploy_campaign'],
    }
  }

  if (platform.includes('google')) {
    return {
      workflow: plan.workflow || 'google_campaign_launch',
      connectors: ['sheets', 'google_ads'],
      steps: ['keyword_plan', 'generate_copy', 'deploy_campaign'],
    }
  }

  if (plan.funnel === 'product_campaign') {
    return {
      workflow: 'ecommerce_campaign_launch',
      connectors: ['shopify', 'meta_ads'],
      steps: ['fetch_products', 'generate_creatives', 'deploy_campaign'],
    }
  }

  return {
    workflow: plan.workflow || 'generic_campaign_launch',
    connectors: ['meta_ads'],
    steps: ['generate_copy', 'deploy_campaign'],
  }
}
