import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

type ShopifyPayload = Record<string, unknown>

export default class ShopifyConnector extends AbstractConnector {
  constructor() {
    super('shopify')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    const body = (payload ?? {}) as ShopifyPayload
    switch (action) {
      case 'getProducts':
      case 'getOrders':
      case 'getCustomers':
      case 'createDiscount':
        return this.response(action, { accepted: true, payload: body }, userId)
      default:
        return {
          ok: false,
          connector: 'shopify',
          action,
          userId,
          error: `Unsupported action: ${action}`,
        }
    }
  }
}
