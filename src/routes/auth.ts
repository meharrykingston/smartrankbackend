import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env.js';
import { supabase, supabaseAdmin } from '../config/supabase.js';

const verifySchema = z.object({ accessToken: z.string().min(1) });
const providers = ['google', 'github', 'linkedin_oidc', 'azure', 'apple', 'facebook'] as const;

export async function authRoutes(app: FastifyInstance) {
  app.post('/actions/auth/provider/:provider', async (request, reply) => {
    const provider = (request.params as { provider: string }).provider;
    if (!providers.includes(provider as any)) return reply.code(400).send({ error: 'Unsupported provider' });

    if (!supabase) {
      return reply.code(200).send({ url: `${env.frontendUrl}/#/chat` });
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: provider as any,
      options: { redirectTo: `${env.frontendUrl}/#/chat` }
    });
    if (error || !data.url) return reply.code(500).send({ error: error?.message ?? 'Unable to create login URL' });
    return { url: data.url };
  });

  app.post('/actions/auth/verify', async (request, reply) => {
    const { accessToken } = verifySchema.parse(request.body);
    if (!supabaseAdmin) return reply.code(500).send({ error: 'Supabase admin client is not configured' });
    const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
    if (error || !data.user) return reply.code(401).send({ error: 'Invalid token' });
    return { user: data.user };
  });
}
