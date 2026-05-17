import { addRealtimeClient } from '../services/realtime.js';
export async function websocketRoutes(app) {
    app.get('/ws', { websocket: true }, (connection, request) => {
        const query = request.query;
        addRealtimeClient({
            workspaceId: query.workspaceId,
            admin: query.admin === 'true',
            socket: connection.socket
        });
        connection.socket.send(JSON.stringify({ type: 'connected', workspaceId: query.workspaceId ?? null }));
    });
}
