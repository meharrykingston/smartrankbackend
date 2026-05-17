import { collections } from '../db/mongo.js';
import type { AdminThread, ChatMessage, GuestSession, OperatorMode, Workspace } from '../types/domain.js';
import { broadcastStatus, broadcastWorkspace } from './realtime.js';
import { guestName, now, uid } from '../utils/id.js';

const introMessage = (workspaceId: string): ChatMessage => ({
  id: uid(),
  workspaceId,
  role: 'assistant',
  text: 'Tell me what you need done. You can ask for more enquiries, better pages, ad fixes, launch posts, email sequences, or search visibility.',
  createdAt: now()
});

function toSession(workspace: Workspace): GuestSession {
  return {
    guestId: workspace.guestId,
    username: workspace.username,
    workspaceId: workspace.id,
    messageCount: workspace.messageCount,
    requiresLogin: workspace.requiresLogin
  };
}

export async function startGuestSession(guestId?: string) {
  const { workspaces, messages } = await collections();
  let workspace: Workspace | null = guestId ? await workspaces.findOne({ guestId }) : null;

  if (!workspace) {
    const workspaceId = uid();
    const newWorkspace: Workspace = {
      id: workspaceId,
      guestId: guestId ?? uid(),
      username: guestName(),
      title: 'Untitled request',
      status: 'new',
      messageCount: 0,
      requiresLogin: false,
      createdAt: now(),
      updatedAt: now()
    };
    await workspaces.insertOne(newWorkspace);
    await messages.insertOne(introMessage(workspaceId));
    workspace = newWorkspace;
  }

  const allMessages = await messages.find({ workspaceId: workspace.id }).sort({ createdAt: 1 }).toArray();
  return { session: toSession(workspace), messages: allMessages };
}

export async function sendUserMessage({ workspaceId, guestId, text }: { workspaceId: string; guestId: string; text: string }) {
  const { workspaces, messages } = await collections();
  const workspace = await workspaces.findOne({ id: workspaceId, guestId });
  if (!workspace) throw new Error('Workspace not found');

  const userMessage: ChatMessage = {
    id: uid(),
    workspaceId,
    role: 'user',
    text,
    createdAt: now()
  };
  await messages.insertOne(userMessage);

  const messageCount = workspace.messageCount + 1;
  const title = workspace.title === 'Untitled request' ? text.slice(0, 52) : workspace.title;
  const requiresLogin = messageCount >= 20;
  const nextStatus = 'working' as const;

  await workspaces.updateOne(
    { id: workspaceId },
    { $set: { messageCount, requiresLogin, title, status: nextStatus, updatedAt: now() } }
  );

  broadcastWorkspace(workspaceId, userMessage);
  broadcastStatus(workspaceId, 'working');

  const updated = await workspaces.findOne({ id: workspaceId });
  if (!updated) throw new Error('Workspace update failed');
  const allMessages = await messages.find({ workspaceId }).sort({ createdAt: 1 }).toArray();
  return { session: toSession(updated), messages: allMessages };
}

export async function operatorReply({ workspaceId, text, mode }: { workspaceId: string; text: string; mode: OperatorMode }) {
  const { workspaces, messages } = await collections();
  const statusMap = {
    queue: 'queued',
    stream: 'working',
    merge: 'review',
    publish: 'published'
  } as const;

  const operatorMessage: ChatMessage = {
    id: uid(),
    workspaceId,
    role: 'operator',
    text,
    createdAt: now(),
    status: mode === 'stream' ? 'streaming' : mode === 'merge' ? 'merged' : mode === 'publish' ? 'published' : 'queued'
  };

  await messages.insertOne(operatorMessage);
  await workspaces.updateOne({ id: workspaceId }, { $set: { status: statusMap[mode], updatedAt: now() } });
  broadcastWorkspace(workspaceId, operatorMessage);
  broadcastStatus(workspaceId, statusMap[mode]);
  return { ok: true, message: operatorMessage };
}

export async function adminInbox(): Promise<AdminThread[]> {
  const { workspaces, messages } = await collections();
  const all = await workspaces.find({}).sort({ updatedAt: -1 }).limit(50).toArray();
  const rows: AdminThread[] = [];
  for (const workspace of all) {
    const last = await messages.find({ workspaceId: workspace.id }).sort({ createdAt: -1 }).limit(1).next();
    rows.push({
      workspaceId: workspace.id,
      username: workspace.username,
      title: workspace.title,
      status: workspace.status,
      lastMessage: last?.text ?? 'No messages yet',
      updatedAt: workspace.updatedAt
    });
  }
  return rows;
}
