import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class BusinessprofileConnector extends AbstractConnector {
  constructor() {
    super('google_businessprofile')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
