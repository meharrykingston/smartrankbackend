import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { adminInbox, operatorReply } from '../services/workspaceService.js';

const replySchema = z.object({
  workspaceId: z.string().min(1),
  text: z.string().min(1).max(50000),
  mode: z.enum(['queue', 'stream', 'merge', 'publish'])
});

export async function operatorRoutes(app: FastifyInstance) {
  app.get('/actions/admin/inbox', async () => adminInbox());

  app.post('/actions/operator/reply', async (request, reply) => {
    try {
      const body = replySchema.parse(request.body);
      return await operatorReply(body);
    } catch (error) {
      request.log.error(error);
      return reply.code(400).send({ error: 'Unable to send operator reply' });
    }
  });
}
