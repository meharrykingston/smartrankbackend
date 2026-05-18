import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class GmailConnector extends AbstractConnector {
  constructor() {
    super('gmail')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    if (action === 'sendEmail' || action === 'listThreads') {
      return this.response(action, { accepted: true, payload }, userId)
    }
    return { ok: false, connector: 'gmail', action, userId, error: `Unsupported action: ${action}` }
  }
}
