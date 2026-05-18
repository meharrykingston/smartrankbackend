import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class PinterestConnector extends AbstractConnector {
  constructor() {
    super('social_pinterest')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
