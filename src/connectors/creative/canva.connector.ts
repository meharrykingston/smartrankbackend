import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class CanvaConnector extends AbstractConnector {
  constructor() {
    super('creative_canva')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
