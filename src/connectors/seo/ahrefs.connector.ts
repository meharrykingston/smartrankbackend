import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class AhrefsConnector extends AbstractConnector {
  constructor() {
    super('seo_ahrefs')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
