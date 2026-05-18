import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class WhatsappConnector extends AbstractConnector {
  constructor() {
    super('messaging_whatsapp')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
