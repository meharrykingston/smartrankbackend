import { MongoClient } from 'mongodb';
import { env } from '../config/env.js';
let client = null;
let database = null;
export async function connectMongo() {
    if (database)
        return database;
    client = new MongoClient(env.mongodbUri);
    await client.connect();
    database = client.db(env.mongodbDb);
    await database.collection('workspaces').createIndex({ id: 1 }, { unique: true });
    await database.collection('workspaces').createIndex({ guestId: 1 });
    await database.collection('messages').createIndex({ workspaceId: 1, createdAt: 1 });
    await database.collection('uploads').createIndex({ workspaceId: 1, createdAt: 1 });
    return database;
}
export async function closeMongo() {
    await client?.close();
    client = null;
    database = null;
}
export async function collections() {
    const db = await connectMongo();
    return {
        workspaces: db.collection('workspaces'),
        messages: db.collection('messages'),
        uploads: db.collection('uploads')
    };
}
