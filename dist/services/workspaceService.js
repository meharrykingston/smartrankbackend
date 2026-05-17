import { collections } from '../db/mongo.js';
import { broadcastStatus, broadcastWorkspace } from './realtime.js';
import { guestName, now, uid } from '../utils/id.js';
const introMessage = (workspaceId) => ({
    id: uid(),
    workspaceId,
    role: 'assistant',
    text: 'Tell me what you need done. You can ask for more enquiries, better pages, ad fixes, launch posts, email sequences, or search visibility.',
    createdAt: now()
});
function toSession(workspace) {
    return {
        guestId: workspace.guestId,
        username: workspace.username,
        workspaceId: workspace.id,
        messageCount: workspace.messageCount,
        requiresLogin: workspace.requiresLogin
    };
}
export async function startGuestSession(guestId) {
    const { workspaces, messages } = await collections();
    let workspace = guestId ? await workspaces.findOne({ guestId }) : null;
    if (!workspace) {
        const workspaceId = uid();
        const newWorkspace = {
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
export async function sendUserMessage({ workspaceId, guestId, text }) {
    const { workspaces, messages } = await collections();
    const workspace = await workspaces.findOne({ id: workspaceId, guestId });
    if (!workspace)
        throw new Error('Workspace not found');
    const userMessage = {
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
    const nextStatus = 'working';
    await workspaces.updateOne({ id: workspaceId }, { $set: { messageCount, requiresLogin, title, status: nextStatus, updatedAt: now() } });
    broadcastWorkspace(workspaceId, userMessage);
    broadcastStatus(workspaceId, 'working');
    const updated = await workspaces.findOne({ id: workspaceId });
    if (!updated)
        throw new Error('Workspace update failed');
    const allMessages = await messages.find({ workspaceId }).sort({ createdAt: 1 }).toArray();
    return { session: toSession(updated), messages: allMessages };
}
export async function operatorReply({ workspaceId, text, mode }) {
    const { workspaces, messages } = await collections();
    const statusMap = {
        queue: 'queued',
        stream: 'working',
        merge: 'review',
        publish: 'published'
    };
    const operatorMessage = {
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
export async function adminInbox() {
    const { workspaces, messages } = await collections();
    const all = await workspaces.find({}).sort({ updatedAt: -1 }).limit(50).toArray();
    const rows = [];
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
