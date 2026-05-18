import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class RdsmmConnector extends AbstractConnector {
  constructor() {
    super('rdsmm')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    if (action === 'services' || action === 'addOrder' || action === 'status' || action === 'balance') {
      return this.response(action, { accepted: true, payload }, userId)
    }
    return { ok: false, connector: 'rdsmm', action, userId, error: `Unsupported action: ${action}` }
  }
}
