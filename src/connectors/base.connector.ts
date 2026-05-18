export interface ConnectorResponse<T = unknown> {
  ok: boolean
  connector: string
  action: string
  userId?: string
  data?: T
  error?: string
  meta?: Record<string, unknown>
}

export interface BaseConnector {
  connect(userId: string): Promise<ConnectorResponse>
  disconnect(userId: string): Promise<ConnectorResponse>
  execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse>
  status(userId: string): Promise<ConnectorResponse>
  refreshToken(userId: string): Promise<ConnectorResponse>
}

export abstract class AbstractConnector implements BaseConnector {
  constructor(protected readonly connectorName: string) {}

  async connect(userId: string): Promise<ConnectorResponse> {
    return {
      ok: true,
      connector: this.connectorName,
      action: 'connect',
      userId,
      data: { connected: true },
    }
  }

  async disconnect(userId: string): Promise<ConnectorResponse> {
    return {
      ok: true,
      connector: this.connectorName,
      action: 'disconnect',
      userId,
      data: { disconnected: true },
    }
  }

  async status(userId: string): Promise<ConnectorResponse> {
    return {
      ok: true,
      connector: this.connectorName,
      action: 'status',
      userId,
      data: { connected: true, healthy: true },
    }
  }

  async refreshToken(userId: string): Promise<ConnectorResponse> {
    return {
      ok: true,
      connector: this.connectorName,
      action: 'refreshToken',
      userId,
      data: { refreshed: true },
    }
  }

  abstract execute(action: string, payload: unknown, userId?: string): Promise<ConnectorResponse>

  protected response(action: string, data: unknown, userId?: string): ConnectorResponse {
    return {
      ok: true,
      connector: this.connectorName,
      action,
      userId,
      data,
    }
  }
}
