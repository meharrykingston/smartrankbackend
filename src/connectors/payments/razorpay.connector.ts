import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class RazorpayConnector extends AbstractConnector {
  constructor() {
    super('payments_razorpay')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
