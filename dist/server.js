import 'dotenv/config';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import { bootstrapAndValidateChatSchema } from './services/chat-schema.js';
import { registerRoutes } from './routes/index.js';
const server = Fastify({ logger: true });
await server.register(cookie, {
    secret: process.env.ADMIN_COOKIE_SECRET?.trim() || 'smartrank-admin-cookie-secret-change-me',
});
await server.register(multipart, {
    limits: {
        fileSize: 20 * 1024 * 1024,
        files: 1,
    },
});
await server.register(websocket);
await registerRoutes(server);
const host = process.env.HOST ?? '0.0.0.0';
const port = process.env.PORT ? Number(process.env.PORT) : 4100;
try {
    const chatSchema = await bootstrapAndValidateChatSchema();
    if (!chatSchema.ok) {
        server.log.warn({
            validation: chatSchema.validation,
        }, 'Chat schema validation failed, relational chat storage will fall back until schema is available');
    }
    else {
        server.log.info({
            validation: chatSchema.validation,
            bootstrappedWithPostgres: chatSchema.bootstrappedWithPostgres,
        }, 'Chat schema validated');
    }
    const address = await server.listen({ host, port });
    server.log.info(`Backend running at ${address}`);
}
catch (error) {
    server.log.error(error);
    process.exit(1);
}
