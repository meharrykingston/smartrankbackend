import { getMongoDb } from '../services/mongodb.js'
import { listConversations } from './chat.store.js'

export type UserProfile = {
  userId: string
  tempName: string
  isAuthenticated: boolean
  provider: 'guest' | 'google' | 'email'
  plan: 'free' | 'premium'
  email?: string
  name?: string
  ipHistory: string[]
  createdAt: number
  updatedAt: number
}

const makeTempName = () => `Guest-${Math.random().toString(36).slice(2, 8)}`
const profileCache = new Map<string, UserProfile>()
let mongoProfileUnavailable = false

async function collection() {
  if (mongoProfileUnavailable) return null
  try {
    const db = await getMongoDb()
    return db.collection<UserProfile>('chat_user_profiles')
  } catch {
    mongoProfileUnavailable = true
    return null
  }
}

export async function ensureUserProfile(userId: string, ip?: string) {
  const col = await collection()
  const cached = profileCache.get(userId)
  if (cached) {
    if (ip && !cached.ipHistory.includes(ip)) {
      cached.ipHistory.push(ip)
      cached.updatedAt = Date.now()
      if (col) {
        await col.updateOne(
          { userId },
          {
            $set: {
              ipHistory: cached.ipHistory,
              updatedAt: cached.updatedAt,
            },
          },
        )
      }
    }
    return cached
  }

  const existing = col ? await col.findOne({ userId }) : null
  if (existing) {
    profileCache.set(userId, existing)
    if (ip && !existing.ipHistory.includes(ip)) {
      existing.ipHistory.push(ip)
      existing.updatedAt = Date.now()
      if (col) {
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
    }
    return existing
  }

  const now = Date.now()
  const profile: UserProfile = {
    userId,
    tempName: makeTempName(),
    isAuthenticated: false,
    provider: 'guest',
    plan: 'free',
    ipHistory: ip ? [ip] : [],
    createdAt: now,
    updatedAt: now,
  }
  profileCache.set(userId, profile)
  if (col) {
    await col.insertOne(profile)
  }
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
    plan: profile.plan ?? 'free',
    email: input.email ?? profile.email ?? `user.${input.userId.slice(-6)}@gmail.com`,
    name: input.name ?? profile.name ?? 'SmartRank User',
    updatedAt: Date.now(),
    ipHistory:
      input.ip && !profile.ipHistory.includes(input.ip)
        ? [...profile.ipHistory, input.ip]
        : profile.ipHistory,
  }

  const col = await collection()
  profileCache.set(input.userId, next)
  if (col) {
    await col.updateOne({ userId: input.userId }, { $set: next }, { upsert: true })
  }
  return next
}

export async function markEmailAuthenticated(input: {
  userId: string
  ip?: string
  email: string
  name?: string
}) {
  const profile = await ensureUserProfile(input.userId, input.ip)
  const next: UserProfile = {
    ...profile,
    isAuthenticated: true,
    provider: 'email',
    plan: profile.plan ?? 'free',
    email: input.email,
    name: input.name ?? profile.name ?? input.email.split('@')[0] ?? 'SmartRank User',
    updatedAt: Date.now(),
    ipHistory:
      input.ip && !profile.ipHistory.includes(input.ip)
        ? [...profile.ipHistory, input.ip]
        : profile.ipHistory,
  }

  const col = await collection()
  profileCache.set(input.userId, next)
  if (col) {
    await col.updateOne({ userId: input.userId }, { $set: next }, { upsert: true })
  }
  return next
}

export async function updateUserPlan(userId: string, plan: 'free' | 'premium') {
  const profile = await ensureUserProfile(userId)
  const next: UserProfile = {
    ...profile,
    plan,
    updatedAt: Date.now(),
  }

  const col = await collection()
  profileCache.set(userId, next)
  if (col) {
    await col.updateOne({ userId }, { $set: next }, { upsert: true })
  }
  return next
}

export async function resetUserToGuest(userId: string, ip?: string) {
  const profile = await ensureUserProfile(userId, ip)
  const next: UserProfile = {
    ...profile,
    isAuthenticated: false,
    provider: 'guest',
    email: undefined,
    name: undefined,
    plan: 'free',
    updatedAt: Date.now(),
    ipHistory: ip && !profile.ipHistory.includes(ip) ? [...profile.ipHistory, ip] : profile.ipHistory,
  }

  const col = await collection()
  profileCache.set(userId, next)
  const updateRecord: Record<string, unknown> = {
    tempName: next.tempName,
    isAuthenticated: next.isAuthenticated,
    provider: next.provider,
    plan: next.plan,
    ipHistory: next.ipHistory,
    createdAt: next.createdAt,
    updatedAt: next.updatedAt,
    email: null,
    name: null,
  }

  if (col) {
    await col.updateOne(
      { userId },
      {
        $set: updateRecord,
      },
      { upsert: true },
    )
  }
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
  const limit = profile.plan === 'premium' ? 1000 : profile.isAuthenticated ? 40 : 20
  return {
    profile,
    used,
    remaining: Math.max(limit - used, 0),
    limit,
  }
}

export async function getConversationUsage(userId: string) {
  const profile = await ensureUserProfile(userId)
  const conversations = await listConversations(userId)
  const limit = profile.plan === 'premium' ? 100 : 1
  return {
    profile,
    used: conversations.length,
    remaining: Math.max(limit - conversations.length, 0),
    limit,
  }
}

export async function assertCanCreateConversation(userId: string) {
  const usage = await getConversationUsage(userId)
  if (usage.used >= usage.limit) {
    const error = new Error(
      usage.profile.plan === 'premium'
        ? 'Conversation limit reached for this workspace.'
        : 'Free users can create one conversation. Upgrade to Premium for more workspaces.',
    ) as Error & { statusCode?: number; code?: string; usage?: typeof usage }
    error.statusCode = 429
    error.code = 'CONVERSATION_LIMIT_REACHED'
    error.usage = usage
    throw error
  }
  return usage
}

export async function assertCanSendUserMessage(userId: string) {
  const usage = await getMessageUsage(userId)
  if (usage.used >= usage.limit) {
    const error = new Error(
      usage.profile.plan === 'premium'
        ? 'You have reached the message limit for this workspace.'
        : usage.profile.isAuthenticated
          ? 'You have reached the 40 message free account limit. Upgrade to continue.'
          : 'You have reached the 20 message guest limit. Sign in to continue.',
    ) as Error & { statusCode?: number; code?: string; usage?: typeof usage }
    error.statusCode = 429
    error.code = 'MESSAGE_LIMIT_REACHED'
    error.usage = usage
    throw error
  }
  return usage
}
