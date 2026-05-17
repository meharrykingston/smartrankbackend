import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendUserMessage } from '../services/workspaceService.js';

const sendSchema = z.object({
  workspaceId: z.string().min(1),
  guestId: z.string().min(1),
  text: z.string().min(1).max(12000)
});

export async function messageRoutes(app: FastifyInstance) {
  app.post('/actions/messages/send', async (request, reply) => {
    try {
      const body = sendSchema.parse(request.body);
      return await sendUserMessage(body);
    } catch (error) {
      request.log.error(error);
      return reply.code(400).send({ error: 'Unable to send message' });
    }
  });
}
