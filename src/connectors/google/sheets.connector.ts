import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class SheetsConnector extends AbstractConnector {
  constructor() {
    super('sheets')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    if (action === 'appendRows' || action === 'readRange') {
      return this.response(action, { accepted: true, payload }, userId)
    }
    return { ok: false, connector: 'sheets', action, userId, error: `Unsupported action: ${action}` }
  }
}
