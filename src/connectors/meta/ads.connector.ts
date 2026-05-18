import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

type MetaAdsPayload = Record<string, unknown>

export default class MetaAdsConnector extends AbstractConnector {
  constructor() {
    super('meta_ads')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    const body = (payload ?? {}) as MetaAdsPayload
    switch (action) {
      case 'createCampaign':
      case 'createAdset':
      case 'createAd':
      case 'getLeads':
      case 'getInsights':
        return this.response(action, { accepted: true, payload: body }, userId)
      default:
        return {
          ok: false,
          connector: 'meta_ads',
          action,
          userId,
          error: `Unsupported action: ${action}`,
        }
    }
  }
}
