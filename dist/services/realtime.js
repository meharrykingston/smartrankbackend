const clients = new Set();
export function addRealtimeClient(client) {
    clients.add(client);
    client.socket.on('close', () => clients.delete(client));
}
export function broadcastWorkspace(workspaceId, message) {
    const payload = JSON.stringify({ type: 'message', workspaceId, message });
    for (const client of clients) {
        if (client.workspaceId === workspaceId || client.admin)
            client.socket.send(payload);
    }
}
export function broadcastStatus(workspaceId, status) {
    const payload = JSON.stringify({ type: 'status', workspaceId, status });
    for (const client of clients) {
        if (client.workspaceId === workspaceId || client.admin)
            client.socket.send(payload);
    }
}
