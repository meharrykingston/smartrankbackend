import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class MozConnector extends AbstractConnector {
  constructor() {
    super('seo_moz')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
