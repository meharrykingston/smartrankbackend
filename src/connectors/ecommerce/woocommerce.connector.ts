import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class WoocommerceConnector extends AbstractConnector {
  constructor() {
    super('ecommerce_woocommerce')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
