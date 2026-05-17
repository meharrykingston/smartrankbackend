import { collections, connectMongo, closeMongo } from './db/mongo.js';
import { now, uid } from './utils/id.js';
async function seed() {
    await connectMongo();
    const { workspaces, messages } = await collections();
    await workspaces.deleteMany({});
    await messages.deleteMany({});
    const workspaceId = uid();
    const guestId = uid();
    await workspaces.insertOne({
        id: workspaceId,
        guestId,
        username: 'guest_sr_4821',
        title: 'SaaS enquiry system',
        status: 'new',
        messageCount: 1,
        requiresLogin: false,
        createdAt: now(),
        updatedAt: now()
    });
    await messages.insertMany([
        {
            id: uid(),
            workspaceId,
            role: 'assistant',
            text: 'Tell me what you need done.',
            createdAt: now()
        },
        {
            id: uid(),
            workspaceId,
            role: 'user',
            text: 'I need more qualified enquiries from my website and LinkedIn. Create the full system for me.',
            createdAt: now()
        }
    ]);
    await closeMongo();
    console.log('Seed complete');
}
seed().catch((error) => {
    console.error(error);
    process.exit(1);
});
