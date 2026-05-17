import { MongoClient, type Collection, type Db } from 'mongodb';
import { env } from '../config/env.js';
import type { ChatMessage, UploadedFile, Workspace } from '../types/domain.js';

let client: MongoClient | null = null;
let database: Db | null = null;

export async function connectMongo() {
  if (database) return database;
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

export async function collections(): Promise<{
  workspaces: Collection<Workspace>;
  messages: Collection<ChatMessage>;
  uploads: Collection<UploadedFile>;
}> {
  const db = await connectMongo();
  return {
    workspaces: db.collection<Workspace>('workspaces'),
    messages: db.collection<ChatMessage>('messages'),
    uploads: db.collection<UploadedFile>('uploads')
  };
}
