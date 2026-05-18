import { getMongoDb } from '../services/mongodb.js'
import { listConversations } from './chat.store.js'

export type UserProfile = {
  userId: string
  tempName: string
  isAuthenticated: boolean
  provider: 'guest' | 'google'
  email?: string
  name?: string
  ipHistory: string[]
  createdAt: number
  updatedAt: number
}

const makeTempName = () => `Guest-${Math.random().toString(36).slice(2, 8)}`

async function collection() {
  const db = await getMongoDb()
  return db.collection<UserProfile>('chat_user_profiles')
}

export async function ensureUserProfile(userId: string, ip?: string) {
  const col = await collection()
  const existing = await col.findOne({ userId })
  if (existing) {
    if (ip && !existing.ipHistory.includes(ip)) {
      existing.ipHistory.push(ip)
      existing.updatedAt = Date.now()
      await col.updateOne(
        { userId },
        {
          $set: {
            ipHistory: existing.ipHistory,
            updatedAt: existing.updatedAt,
          },
        },
      )
    }
    return existing
  }

  const now = Date.now()
  const profile: UserProfile = {
    userId,
    tempName: makeTempName(),
    isAuthenticated: false,
    provider: 'guest',
    ipHistory: ip ? [ip] : [],
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(profile)
  return profile
}

export async function markGoogleAuthenticated(input: {
  userId: string
  ip?: string
  email?: string
  name?: string
}) {
  const profile = await ensureUserProfile(input.userId, input.ip)
  const next: UserProfile = {
    ...profile,
    isAuthenticated: true,
    provider: 'google',
    email: input.email ?? profile.email ?? `user.${input.userId.slice(-6)}@gmail.com`,
    name: input.name ?? profile.name ?? 'SmartRank User',
    updatedAt: Date.now(),
    ipHistory:
      input.ip && !profile.ipHistory.includes(input.ip)
        ? [...profile.ipHistory, input.ip]
        : profile.ipHistory,
  }

  const col = await collection()
  await col.updateOne({ userId: input.userId }, { $set: next }, { upsert: true })
  return next
}

export async function getUserProfile(userId: string) {
  return ensureUserProfile(userId)
}

export async function getMessageUsage(userId: string) {
  const profile = await ensureUserProfile(userId)
  const conversations = await listConversations(userId)
  const used = conversations.reduce(
    (sum, conversation) => sum + conversation.messages.filter((message) => message.sender === 'user').length,
    0,
  )
  const limit = profile.isAuthenticated ? 20 : 10
  return {
    profile,
    used,
    remaining: Math.max(limit - used, 0),
    limit,
  }
}

export async function assertCanSendUserMessage(userId: string) {
  const usage = await getMessageUsage(userId)
  if (usage.used >= usage.limit) {
    const error = new Error(
      usage.profile.isAuthenticated
        ? 'You have reached the 20 message limit for this session.'
        : 'You have reached the 10 message guest limit. Sign in to continue.',
    ) as Error & { statusCode?: number; code?: string; usage?: typeof usage }
    error.statusCode = 429
    error.code = 'MESSAGE_LIMIT_REACHED'
    error.usage = usage
    throw error
  }
  return usage
}
