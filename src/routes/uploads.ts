import type { FastifyInstance } from 'fastify';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { collections } from '../db/mongo.js';
import { env } from '../config/env.js';
import { now, uid } from '../utils/id.js';
import type { UploadedFile } from '../types/domain.js';

function fileKind(mimetype: string, filename: string): UploadedFile['kind'] {
  if (mimetype.startsWith('image/')) return 'image';
  if (mimetype === 'application/pdf') return 'pdf';
  if (/\.(ts|tsx|js|jsx|py|json|md|css|html|go|rs|java|php)$/i.test(filename)) return 'code';
  if (/\.(doc|docx|txt|rtf)$/i.test(filename)) return 'doc';
  return 'file';
}

export async function uploadRoutes(app: FastifyInstance) {
  app.post('/actions/uploads', async (request, reply) => {
    const data = await request.file();
    const workspaceId = String((request.query as { workspaceId?: string }).workspaceId ?? '');
    if (!data || !workspaceId) return reply.code(400).send({ error: 'workspaceId and file are required' });

    await mkdir(env.uploadDir, { recursive: true });
    const id = uid();
    const safeName = data.filename.replace(/[^a-z0-9._-]/gi, '_');
    const path = join(env.uploadDir, `${id}-${safeName}`);
    await pipeline(data.file, createWriteStream(path));

    const upload: UploadedFile = {
      id,
      workspaceId,
      filename: data.filename,
      mimetype: data.mimetype,
      size: 0,
      path,
      kind: fileKind(data.mimetype, data.filename),
      createdAt: now()
    };

    const { uploads } = await collections();
    await uploads.insertOne(upload);
    return { upload };
  });
}
