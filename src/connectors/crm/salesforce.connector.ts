import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class SalesforceConnector extends AbstractConnector {
  constructor() {
    super('crm_salesforce')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
