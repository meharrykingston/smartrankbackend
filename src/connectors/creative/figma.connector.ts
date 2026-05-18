import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class FigmaConnector extends AbstractConnector {
  constructor() {
    super('creative_figma')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
