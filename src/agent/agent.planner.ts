import { getPostgresPool } from '../storage/postgres.service.js'
import { runWorkflow } from '../workflows/n8n.bridge.js'
import { classifyCreative } from '../creative/creative.classifier.js'
import { generateCreativeVariants } from '../creative/creative.generator.js'
import { saveCreativeMemoryRows } from '../creative/creative.memory.js'
import { resolveSelectionLimit, selectTopCreatives } from '../creative/creative.selector.js'
import { scoreCreative } from '../creative/creative.scorer.js'
import { detectBusinessType } from './business.detector.js'
import type { BusinessType } from './business.detector.js'
import { buildExecutionGraph } from './execution.graph.js'
import type { ExecutionGraph } from './execution.graph.js'
import { routeModel } from './model.router.js'
import { scoreCampaign } from './campaign.scorer.js'
import { selectStrategy } from './strategy.selector.js'
import type { FunnelType } from './strategy.selector.js'

export interface AgentCampaignRequest {
  goal: string
  industry: string
  platform: string
  budget: number
  audience?: string
  hook?: string
  userId?: string
}

export interface AgentExecutionResponse {
  ok: boolean
  connector: 'agent_planner'
  action: 'execute_campaign_plan'
  data: {
    platform: string
    businessType: BusinessType
    funnel: FunnelType
    audience: string
    hook: string
    workflow: string
    modelRouting: {
      planning: string
      json: string
      reasoning: string
    }
    executionGraph: ExecutionGraph
    scoring: ReturnType<typeof scoreCampaign>
    selectedCreatives: Array<{
      id: string
      hookType: string
      layoutType: string
      headline: string
      primaryText: string
      cta: string
      classification: ReturnType<typeof classifyCreative>
      score: number
      scoreBreakdown: ReturnType<typeof scoreCreative>['breakdown']
    }>
    creativeSelectionNote?: string
    workflowStatus: 'submitted_to_n8n' | 'n8n_skipped'
    workflowResult: unknown
  }
}

export async function ensureCampaignMemorySchema(): Promise<void> {
  const query = `
    CREATE TABLE IF NOT EXISTS campaign_memory (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      industry TEXT NOT NULL,
      hook TEXT NOT NULL,
      platform TEXT NOT NULL,
      funnel TEXT NOT NULL,
      confidence_score NUMERIC(4,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_campaign_memory_platform_industry
    ON campaign_memory(platform, industry);
  `

  const pool = getPostgresPool()
  await pool.query(query)
}

async function saveCampaignMemory(params: {
  industry: string
  hook: string
  platform: string
  funnel: string
  confidenceScore: number
}): Promise<void> {
  await ensureCampaignMemorySchema()
  const pool = getPostgresPool()
  await pool.query(
    `
      INSERT INTO campaign_memory (industry, hook, platform, funnel, confidence_score)
      VALUES ($1, $2, $3, $4, $5)
    `,
    [params.industry, params.hook, params.platform, params.funnel, params.confidenceScore],
  )
}

function chooseAudience(industry: BusinessType): string {
  switch (industry) {
    case 'education':
      return 'students'
    case 'healthcare':
      return 'patients'
    case 'ecommerce':
      return 'online_shoppers'
    case 'local_business':
      return 'nearby_customers'
    case 'agency':
      return 'brand_owners'
    default:
      return 'decision_makers'
  }
}

function chooseHook(industry: BusinessType, goal: string): string {
  const g = goal.toLowerCase()
  if (industry === 'education') return 'aspiration'
  if (industry === 'ecommerce') return 'offer'
  if (industry === 'local_business') return 'urgency'
  if (/(lead|signup|appointment)/.test(g)) return 'social proof'
  return 'benefit'
}

function chooseWorkflow(platform: string, funnel: FunnelType): string {
  const p = platform.toLowerCase()
  if (p.includes('meta')) return 'meta_campaign_launch'
  if (p.includes('google')) return 'google_campaign_launch'
  if (funnel === 'product_campaign') return 'ecommerce_campaign_launch'
  return 'generic_campaign_launch'
}

export async function executeAgentPlan(
  input: AgentCampaignRequest,
): Promise<AgentExecutionResponse> {
  const businessType = detectBusinessType(input)
  const funnel = selectStrategy(businessType, Number(input.budget ?? 0))
  const audience = input.audience ?? chooseAudience(businessType)
  const hook = input.hook ?? chooseHook(businessType, input.goal)
  const workflow = chooseWorkflow(input.platform, funnel)
  const platformConnector = input.platform.toLowerCase().includes('meta') ? 'meta_ads' : 'google_ads'

  const plan = {
    platform: platformConnector,
    businessType,
    funnel,
    audience,
    hook,
    workflow,
  }

  const executionGraph = buildExecutionGraph(plan)

  const generatedCreatives = generateCreativeVariants({
    industry: input.industry,
    platform: input.platform,
    audience,
    creativesRequested: 30,
  })

  const scoredCreatives = generatedCreatives.map((creative) => {
    const classification = classifyCreative(creative, input.platform)
    const scoring = scoreCreative(creative, classification, {
      industry: input.industry,
      platform: input.platform,
      audience,
    })
    return {
      ...creative,
      classification,
      score: scoring.score,
      scoreBreakdown: scoring.breakdown,
    }
  })

  const selectionRule = resolveSelectionLimit(generatedCreatives.length)
  const selectedCreatives = selectTopCreatives(scoredCreatives, selectionRule.selectionLimit)

  await saveCreativeMemoryRows(
    selectedCreatives.map((creative) => ({
      creative_id: creative.id,
      hook_type: creative.hookType,
      layout_type: creative.layoutType,
      industry: input.industry,
      platform: input.platform,
      score: creative.score,
      timestamp: new Date(),
    })),
  )

  const scoring = scoreCampaign({
    businessType,
    platform: input.platform,
    funnel,
    budget: Number(input.budget ?? 0),
    audience,
    hook,
  })

  let workflowResult: unknown = { skipped: true }
  let workflowStatus: 'submitted_to_n8n' | 'n8n_skipped' = 'n8n_skipped'

  if (process.env.N8N_WEBHOOK_URL) {
    workflowResult = await runWorkflow(executionGraph.workflow, {
      request: input,
      plan,
      executionGraph,
      selectedCreatives,
      scoring,
      modelRouting: {
        planning: routeModel('planning'),
        json: routeModel('json'),
        reasoning: routeModel('reasoning'),
      },
    })
    workflowStatus = 'submitted_to_n8n'
  }

  await saveCampaignMemory({
    industry: input.industry,
    hook,
    platform: platformConnector,
    funnel,
    confidenceScore: scoring.confidenceScore,
  })

  return {
    ok: true,
    connector: 'agent_planner',
    action: 'execute_campaign_plan',
    data: {
      platform: platformConnector,
      businessType,
      funnel,
      audience,
      hook,
      workflow: executionGraph.workflow,
      modelRouting: {
        planning: routeModel('planning'),
        json: routeModel('json'),
        reasoning: routeModel('reasoning'),
      },
      executionGraph,
      scoring,
      selectedCreatives,
      creativeSelectionNote: selectionRule.explanation,
      workflowStatus,
      workflowResult,
    },
  }
}
