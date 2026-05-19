import {
  Binary,
  GridFSBucket,
  MongoClient,
  ObjectId,
  type Db,
  type Document,
  type GridFSFile,
} from 'mongodb'

export type StoredChatUpload = {
  attachment: {
    id: string
    name: string
    size: number
    type: 'image' | 'document'
    uploadedAt: number
    storageId: string
    contentType: string
    downloadUrl: string
  }
}

let client: MongoClient | null = null
let dbInstance: Db | null = null
let bucketInstance: GridFSBucket | null = null

function resetMongoState() {
  client = null
  dbInstance = null
  bucketInstance = null
}

async function ensureClient() {
  const uri = process.env.MONGODB_URI?.trim() ?? ''
  if (!uri) {
    throw new Error('Missing MONGODB_URI')
  }

  const dbName = process.env.MONGODB_DB?.trim() || 'growthai'

  if (!client) {
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
    })
  }

  try {
    await client.connect()
    await client.db(dbName).command({ ping: 1 })
    return client
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : ''
    if (message.includes('topology is closed') || message.includes('pool is closed')) {
      resetMongoState()
      client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 3000,
        connectTimeoutMS: 3000,
      })
      await client.connect()
      await client.db(dbName).command({ ping: 1 })
      return client
    }
    throw error
  }
}

export async function getMongoDb() {
  if (dbInstance) return dbInstance

  const dbName = process.env.MONGODB_DB?.trim() || 'growthai'
  const mongoClient = await ensureClient()
  dbInstance = mongoClient.db(dbName)
  return dbInstance
}

export async function getUploadBucket() {
  if (bucketInstance) return bucketInstance
  const db = await getMongoDb()
  bucketInstance = new GridFSBucket(db, { bucketName: 'chat_uploads' })
  return bucketInstance
}

export async function storeChatUpload(input: {
  userId: string
  conversationId?: string
  uploader: 'user' | 'admin'
  attachmentType: 'image' | 'document'
  fileName: string
  mimeType: string
  bytes: Uint8Array
}) {
  const bucket = await getUploadBucket()
  const uploadedAt = Date.now()

  const uploadStream = bucket.openUploadStream(input.fileName, {
    contentType: input.mimeType,
    metadata: {
      userId: input.userId,
      conversationId: input.conversationId ?? null,
      uploader: input.uploader,
      attachmentType: input.attachmentType,
      uploadedAt,
      size: input.bytes.byteLength,
    },
  })

  const fileId = uploadStream.id instanceof ObjectId ? uploadStream.id : new ObjectId(String(uploadStream.id))

  await new Promise<void>((resolve, reject) => {
    uploadStream.on('finish', () => resolve())
    uploadStream.on('error', reject)
    uploadStream.end(Buffer.from(input.bytes))
  })

  return {
    attachment: {
      id: fileId.toString(),
      storageId: fileId.toString(),
      name: input.fileName,
      size: input.bytes.byteLength,
      type: input.attachmentType,
      uploadedAt,
      contentType: input.mimeType,
      downloadUrl: `/api/chat/uploads/${fileId.toString()}`,
    },
  } satisfies StoredChatUpload
}

async function findUploadFile(id: string) {
  const bucket = await getUploadBucket()
  const files = await bucket.find({ _id: new ObjectId(id) }).toArray()
  return files[0] ?? null
}

export async function getStoredChatUpload(id: string) {
  const bucket = await getUploadBucket()
  const file = await findUploadFile(id)
  if (!file) {
    throw new Error('Upload not found')
  }

  return {
    file,
    stream: bucket.openDownloadStream(new ObjectId(id)),
  }
}

export async function mongoHealth() {
  const db = await getMongoDb()
  await db.command({ ping: 1 })
  const bucket = await getUploadBucket()
  await bucket.find({}).limit(1).toArray()
  return { ok: true }
}

export function serializeUploadFromFile(file: GridFSFile & Document) {
  const metadata = (file.metadata ?? {}) as {
    attachmentType?: 'image' | 'document'
    uploadedAt?: number
    size?: number
  }

  return {
    id: String(file._id),
    storageId: String(file._id),
    name: file.filename,
    size: metadata.size ?? file.length,
    type: metadata.attachmentType ?? 'document',
    uploadedAt: metadata.uploadedAt ?? Date.now(),
    contentType: file.contentType ?? 'application/octet-stream',
    downloadUrl: `/api/chat/uploads/${String(file._id)}`,
  }
}

export async function storeAttachmentMirror(input: {
  attachment: {
    id: string
    name: string
    size: number
    type: 'image' | 'document'
    uploadedAt?: number
    storageId?: string
    contentType?: string
    downloadUrl?: string
  }
  userId: string
  conversationId: string
  messageId: string
}) {
  const db = await getMongoDb()
  await db.collection('chat_attachment_refs').updateOne(
    { id: input.attachment.id },
    {
      $set: {
        ...input.attachment,
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        uploadedAt: input.attachment.uploadedAt ?? Date.now(),
      },
    },
    { upsert: true },
  )
}

export async function storeLegacyAttachmentBlob(input: {
  userId: string
  conversationId: string
  messageId: string
  attachment: {
    id: string
    name: string
    size: number
    type: 'image' | 'document'
    uploadedAt?: number
  }
}) {
  const db = await getMongoDb()
  await db.collection('chat_attachments').updateOne(
    { id: input.attachment.id },
    {
      $set: {
        id: input.attachment.id,
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        name: input.attachment.name,
        size: input.attachment.size,
        type: input.attachment.type,
        uploadedAt: input.attachment.uploadedAt ?? Date.now(),
        raw: new Binary(Buffer.alloc(0)),
      },
    },
    { upsert: true },
  )
}
