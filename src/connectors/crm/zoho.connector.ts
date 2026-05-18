import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class ZohoConnector extends AbstractConnector {
  constructor() {
    super('crm_zoho')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
