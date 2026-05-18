import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class ClaudeConnector extends AbstractConnector {
  constructor() {
    super('geo_claude')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
