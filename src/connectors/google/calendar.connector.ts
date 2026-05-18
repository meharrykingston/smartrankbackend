import { AbstractConnector, type ConnectorResponse } from '../base.connector.js'

export default class CalendarConnector extends AbstractConnector {
  constructor() {
    super('google_calendar')
  }

  async execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse> {
    return this.response(action, { accepted: true, payload }, userId)
  }
}
