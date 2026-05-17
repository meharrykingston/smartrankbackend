import type { ChatMessage } from '../types/domain.js';

type RealtimeSocket = { send: (payload: string) => void; on: (event: 'close', handler: () => void) => void };
type Client = { workspaceId?: string; admin?: boolean; socket: RealtimeSocket };
const clients = new Set<Client>();

export function addRealtimeClient(client: Client) {
  clients.add(client);
  client.socket.on('close', () => clients.delete(client));
}

export function broadcastWorkspace(workspaceId: string, message: ChatMessage) {
  const payload = JSON.stringify({ type: 'message', workspaceId, message });
  for (const client of clients) {
    if (client.workspaceId === workspaceId || client.admin) client.socket.send(payload);
  }
}

export function broadcastStatus(workspaceId: string, status: string) {
  const payload = JSON.stringify({ type: 'status', workspaceId, status });
  for (const client of clients) {
    if (client.workspaceId === workspaceId || client.admin) client.socket.send(payload);
  }
}
