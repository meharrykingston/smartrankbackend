import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import { env } from './config/env.js';
import { connectMongo, closeMongo } from './db/mongo.js';
import { authRoutes } from './routes/auth.js';
import { messageRoutes } from './routes/messages.js';
import { operatorRoutes } from './routes/operator.js';
import { sessionRoutes } from './routes/session.js';
import { uploadRoutes } from './routes/uploads.js';
import { websocketRoutes } from './routes/ws.js';
export async function buildServer() {
    const app = Fastify({ logger: true });
    await app.register(cors, {
        origin: [env.frontendUrl, env.adminOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
        credentials: true
    });
    await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024 } });
    await app.register(websocket);
    app.get('/health', async () => ({ ok: true, service: 'smart-rank-fastify', time: new Date().toISOString() }));
    await sessionRoutes(app);
    await messageRoutes(app);
    await operatorRoutes(app);
    await authRoutes(app);
    await uploadRoutes(app);
    await websocketRoutes(app);
    app.setErrorHandler((error, request, reply) => {
        request.log.error(error);
        reply.code(500).send({ error: 'Internal server error' });
    });
    return app;
}
async function start() {
    await connectMongo();
    const app = await buildServer();
    const close = async () => {
        await app.close();
        await closeMongo();
        process.exit(0);
    };
    process.on('SIGINT', close);
    process.on('SIGTERM', close);
    await app.listen({ host: env.host, port: env.port });
}
start().catch((error) => {
    console.error(error);
    process.exit(1);
});
