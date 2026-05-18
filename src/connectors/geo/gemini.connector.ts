import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class GeminiConnector extends AbstractConnector {
  constructor() {
    super('geo_gemini')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
