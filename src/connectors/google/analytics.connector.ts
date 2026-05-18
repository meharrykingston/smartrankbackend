import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class AnalyticsConnector extends AbstractConnector {
  constructor() {
    super('google_analytics')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
