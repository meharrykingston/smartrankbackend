import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class InstagramConnector extends AbstractConnector {
  constructor() {
    super('meta_instagram')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
