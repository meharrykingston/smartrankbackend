import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

type AdsPayload = Record<string, unknown>

export default class GoogleAdsConnector extends AbstractConnector {
  constructor() {
    super('google_ads')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    const body = (payload ?? {}) as AdsPayload
    switch (action) {
      case 'createCampaign':
      case 'updateCampaign':
      case 'pauseCampaign':
      case 'getInsights':
        return this.response(action, { accepted: true, payload: body }, userId)
      default:
        return {
          ok: false,
          connector: 'google_ads',
          action,
          userId,
          error: `Unsupported action: ${action}`,
        }
    }
  }
}
