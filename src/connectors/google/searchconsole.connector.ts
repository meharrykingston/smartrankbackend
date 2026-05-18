import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class SearchconsoleConnector extends AbstractConnector {
  constructor() {
    super('google_searchconsole')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
