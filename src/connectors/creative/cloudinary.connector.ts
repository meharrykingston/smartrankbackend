import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class CloudinaryConnector extends AbstractConnector {
  constructor() {
    super('creative_cloudinary')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
