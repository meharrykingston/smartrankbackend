import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { startGuestSession } from '../services/workspaceService.js';

const bodySchema = z.object({ guestId: z.string().optional() });

export async function sessionRoutes(app: FastifyInstance) {
  app.post('/actions/session/start', async (request) => {
    const body = bodySchema.parse(request.body ?? {});
    return startGuestSession(body.guestId);
  });
}
