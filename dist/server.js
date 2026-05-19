import 'dotenv/config';
import { writeFile } from 'node:fs/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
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
const preferredPort = process.env.PORT ? Number(process.env.PORT) : 4100;
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portFilePath = path.join(backendDir, '.port');
async function canListenOnPort(port) {
    return new Promise((resolve) => {
        const tester = net.createServer();
        tester.once('error', () => resolve(false));
        tester.once('listening', () => {
            tester.close(() => resolve(true));
        });
        tester.listen(port, host);
    });
}
async function resolvePort(startPort) {
    for (let port = startPort; port < startPort + 50; port += 1) {
        if (await canListenOnPort(port)) {
            return port;
        }
    }
    throw new Error(`Unable to find an open port starting from ${startPort}`);
}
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
    const port = await resolvePort(preferredPort);
    const address = await server.listen({ host, port });
    await writeFile(portFilePath, String(port), 'utf8');
    server.log.info(`Backend running at ${address}`);
}
catch (error) {
    server.log.error(error);
    process.exit(1);
}
