import { getMongoDb, storeAttachmentMirror } from '../services/mongodb.js'
import { getSupabaseClient, hasSupabaseConfig } from '../services/supabase.js'

export type ChatSender = 'user' | 'admin'

export type ChatAttachment = {
  id: string
  name: string
  size: number
  type: 'image' | 'document'
  uploadedAt?: number
  storageId?: string
  contentType?: string
  downloadUrl?: string
}

export type ChatMessage = {
  id: string
  sender: ChatSender
  text: string
  time: string
  createdAt: number
  attachments?: ChatAttachment[]
}

export type ChatConversation = {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
}

type UserChatState = {
  userId: string
  conversations: ChatConversation[]
}

type ChatListener = (event: {
  type: 'message_added' | 'conversation_created'
  userId: string
  conversationId: string
  messageId?: string
}) => void

type ChatUserRow = {
  user_id: string
  created_at?: string
  updated_at?: string
}

type ChatConversationRow = {
  id: string
  user_id: string
  title: string
  created_at: string
  updated_at: string
}

type ChatMessageRow = {
  id: string
  user_id: string
  conversation_id: string
  sender: ChatSender
  text: string
  time: string
  created_at: string
  attachments?: ChatAttachment[] | null
}

const chats = new Map<string, UserChatState>()
const listeners = new Set<ChatListener>()
let mongoUnavailable = false
let supabaseChatUnavailable = false

const nowTime = () =>
  new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })

const makeId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

const toMillis = (value?: string) => (value ? new Date(value).getTime() : Date.now())

const tableNames = () => ({
  users: process.env.SUPABASE_CHAT_USERS_TABLE?.trim() || 'chat_users',
  conversations: process.env.SUPABASE_CHAT_CONVERSATIONS_TABLE?.trim() || 'chat_conversations',
  messages: process.env.SUPABASE_CHAT_MESSAGES_TABLE?.trim() || 'chat_messages',
})

const isSchemaCacheError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: string }).code === 'PGRST205'

const canUseSupabaseChat = () => hasSupabaseConfig() && !supabaseChatUnavailable

function markSupabaseChatUnavailable(error: unknown) {
  if (isSchemaCacheError(error)) {
    supabaseChatUnavailable = true
  }
}

const stateCollection = async () => {
  if (mongoUnavailable) return null
  try {
    const db = await getMongoDb()
    return db.collection<UserChatState>('chat_users')
  } catch {
    mongoUnavailable = true
    return null
  }
}

const attachmentCollection = async () => {
  if (mongoUnavailable) return null
  try {
    const db = await getMongoDb()
    return db.collection<{
      id: string
      userId: string
      conversationId: string
      messageId: string
      name: string
      size: number
      type: 'image' | 'document'
      uploadedAt: number
      storageId?: string | null
      contentType?: string | null
      downloadUrl?: string | null
    }>('chat_attachments')
  } catch {
    mongoUnavailable = true
    return null
  }
}

async function persistUserState(state: UserChatState) {
  const col = await stateCollection()
  if (!col) return
  await col.updateOne({ userId: state.userId }, { $set: state }, { upsert: true })
}

async function persistAttachments(input: {
  userId: string
  conversationId: string
  messageId: string
  attachments?: ChatAttachment[]
}) {
  if (!input.attachments?.length) return []

  const stamped = input.attachments.map((attachment) => ({
    ...attachment,
    uploadedAt: attachment.uploadedAt ?? Date.now(),
  }))

  const col = await attachmentCollection()
  if (!col) {
    await Promise.all(
      stamped.map((attachment) =>
        storeAttachmentMirror({
          attachment,
          userId: input.userId,
          conversationId: input.conversationId,
          messageId: input.messageId,
        }),
      ),
    )
    return stamped
  }

  await col.insertMany(
    stamped.map((attachment) => ({
      id: attachment.id,
      userId: input.userId,
      conversationId: input.conversationId,
      messageId: input.messageId,
      name: attachment.name,
      size: attachment.size,
      type: attachment.type,
      uploadedAt: attachment.uploadedAt as number,
      storageId: attachment.storageId ?? null,
      contentType: attachment.contentType ?? null,
      downloadUrl: attachment.downloadUrl ?? null,
    })),
  )

  await Promise.all(
    stamped.map((attachment) =>
      storeAttachmentMirror({
        attachment,
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
      }),
    ),
  )

  return stamped
}

export function subscribeChatEvents(listener: ChatListener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit(event: Parameters<ChatListener>[0]) {
  for (const listener of listeners) {
    listener(event)
  }
}

async function createDefaultLocalConversation(userId: string) {
  const initialConversation: ChatConversation = {
    id: makeId('conv'),
    title: 'New chat',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  }

  const state: UserChatState = {
    userId,
    conversations: [initialConversation],
  }

  chats.set(userId, state)
  await persistUserState(state)
  return state
}

async function loadLocalState(userId: string) {
  const trimmed = userId.trim()
  if (!trimmed) throw new Error('userId is required')

  const cached = chats.get(trimmed)
  if (cached) return cached

  const col = await stateCollection()
  if (col) {
    const fromDb = await col.findOne({ userId: trimmed })
    if (fromDb) {
      chats.set(trimmed, fromDb)
      return fromDb
    }
  }

  return createDefaultLocalConversation(trimmed)
}

async function upsertSupabaseUser(userId: string) {
  const supabase = getSupabaseClient()
  const tables = tableNames()
  const nowIso = new Date().toISOString()
  const { error } = await supabase.from(tables.users).upsert(
    {
      user_id: userId,
      created_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: 'user_id' },
  )

  if (error) throw error
}

async function createSupabaseConversation(userId: string, title?: string) {
  const supabase = getSupabaseClient()
  const tables = tableNames()
  const nowIso = new Date().toISOString()
  const conversation: ChatConversationRow = {
    id: makeId('conv'),
    user_id: userId,
    title: title?.trim() || 'New chat',
    created_at: nowIso,
    updated_at: nowIso,
  }

  const { error } = await supabase.from(tables.conversations).insert(conversation)
  if (error) throw error
  return conversation
}

function hydrateState(
  userId: string,
  conversations: ChatConversationRow[],
  messages: ChatMessageRow[],
): UserChatState {
  const messagesByConversation = new Map<string, ChatMessage[]>()

  for (const row of messages) {
    const nextMessage: ChatMessage = {
      id: row.id,
      sender: row.sender,
      text: row.text,
      time: row.time,
      createdAt: toMillis(row.created_at),
      attachments: row.attachments ?? [],
    }
    const bucket = messagesByConversation.get(row.conversation_id) ?? []
    bucket.push(nextMessage)
    messagesByConversation.set(row.conversation_id, bucket)
  }

  return {
    userId,
    conversations: conversations
      .sort((a, b) => toMillis(b.updated_at) - toMillis(a.updated_at))
      .map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        createdAt: toMillis(conversation.created_at),
        updatedAt: toMillis(conversation.updated_at),
        messages: (messagesByConversation.get(conversation.id) ?? []).sort(
          (a, b) => a.createdAt - b.createdAt,
        ),
      })),
  }
}

async function loadSupabaseState(userId: string) {
  const trimmed = userId.trim()
  if (!trimmed) throw new Error('userId is required')

  const supabase = getSupabaseClient()
  const tables = tableNames()

  await upsertSupabaseUser(trimmed)

  let conversationsResponse = await supabase
    .from(tables.conversations)
    .select('id, user_id, title, created_at, updated_at')
    .eq('user_id', trimmed)
    .order('updated_at', { ascending: false })

  if (conversationsResponse.error) throw conversationsResponse.error

  let conversationRows = (conversationsResponse.data ?? []) as ChatConversationRow[]

  if (conversationRows.length === 0) {
    await createSupabaseConversation(trimmed, 'New chat')
    conversationsResponse = await supabase
      .from(tables.conversations)
      .select('id, user_id, title, created_at, updated_at')
      .eq('user_id', trimmed)
      .order('updated_at', { ascending: false })
    if (conversationsResponse.error) throw conversationsResponse.error
    conversationRows = (conversationsResponse.data ?? []) as ChatConversationRow[]
  }

  const conversationIds = conversationRows.map((row) => row.id)
  let messageRows: ChatMessageRow[] = []

  if (conversationIds.length > 0) {
    const messagesResponse = await supabase
      .from(tables.messages)
      .select('id, user_id, conversation_id, sender, text, time, created_at, attachments')
      .eq('user_id', trimmed)
      .in('conversation_id', conversationIds)
      .order('created_at', { ascending: true })

    if (messagesResponse.error) throw messagesResponse.error
    messageRows = (messagesResponse.data ?? []) as ChatMessageRow[]
  }

  return hydrateState(trimmed, conversationRows, messageRows)
}

export async function ensureUserState(userId: string) {
  if (!canUseSupabaseChat()) {
    return loadLocalState(userId)
  }

  try {
    return await loadSupabaseState(userId)
  } catch (error) {
    markSupabaseChatUnavailable(error)
    return loadLocalState(userId)
  }
}

export async function createConversation(userId: string, title?: string) {
  const trimmed = userId.trim()
  if (!trimmed) throw new Error('userId is required')

  if (canUseSupabaseChat()) {
    try {
      await upsertSupabaseUser(trimmed)
      const row = await createSupabaseConversation(trimmed, title)
      emit({ type: 'conversation_created', userId: trimmed, conversationId: row.id })
      return {
        id: row.id,
        title: row.title,
        createdAt: toMillis(row.created_at),
        updatedAt: toMillis(row.updated_at),
        messages: [],
      }
    } catch (error) {
      markSupabaseChatUnavailable(error)
    }
  }

  const state = await loadLocalState(trimmed)
  const conversation: ChatConversation = {
    id: makeId('conv'),
    title: title?.trim() || 'New chat',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  }
  state.conversations.unshift(conversation)
  await persistUserState(state)
  emit({ type: 'conversation_created', userId: state.userId, conversationId: conversation.id })
  return conversation
}

export async function listConversations(userId: string) {
  const state = await ensureUserState(userId)
  return state.conversations
}

async function getLocalConversation(userId: string, conversationId: string) {
  const state = await loadLocalState(userId)
  return {
    state,
    conversation: state.conversations.find((conversation) => conversation.id === conversationId),
  }
}

export async function addMessage(input: {
  userId: string
  conversationId: string
  sender: ChatSender
  text: string
  attachments?: ChatAttachment[]
}) {
  const userId = input.userId.trim()
  const conversationId = input.conversationId.trim()
  const trimmed = input.text.trim()

  if (!userId) throw new Error('userId is required')
  if (!conversationId) throw new Error('conversationId is required')
  if (!trimmed) throw new Error('Message text is required')

  const messageId = makeId('msg')
  const persistedAttachments = await persistAttachments({
    userId,
    conversationId,
    messageId,
    attachments: input.attachments,
  })

  if (canUseSupabaseChat()) {
    try {
      const supabase = getSupabaseClient()
      const tables = tableNames()
      const nowIso = new Date().toISOString()
      const time = nowTime()

      const conversationLookup = await supabase
        .from(tables.conversations)
        .select('id, title')
        .eq('id', conversationId)
        .eq('user_id', userId)
        .maybeSingle()

      if (conversationLookup.error) throw conversationLookup.error
      if (!conversationLookup.data) throw new Error('Conversation not found')

      const messageRow: ChatMessageRow = {
        id: messageId,
        user_id: userId,
        conversation_id: conversationId,
        sender: input.sender,
        text: trimmed,
        time,
        created_at: nowIso,
        attachments: persistedAttachments,
      }

      const insertResult = await supabase.from(tables.messages).insert(messageRow)
      if (insertResult.error) throw insertResult.error

      const nextTitle =
        conversationLookup.data.title === 'New chat' && input.sender === 'user'
          ? trimmed.slice(0, 48)
          : conversationLookup.data.title

      const updateConversation = await supabase
        .from(tables.conversations)
        .update({
          title: nextTitle,
          updated_at: nowIso,
        })
        .eq('id', conversationId)
        .eq('user_id', userId)

      if (updateConversation.error) throw updateConversation.error

      const touchUser = await supabase
        .from(tables.users)
        .update({ updated_at: nowIso })
        .eq('user_id', userId)

      if (touchUser.error) throw touchUser.error

      emit({
        type: 'message_added',
        userId,
        conversationId,
        messageId,
      })

      return {
        id: messageId,
        sender: input.sender,
        text: trimmed,
        time,
        createdAt: toMillis(nowIso),
        attachments: persistedAttachments,
      }
    } catch (error) {
      markSupabaseChatUnavailable(error)
    }
  }

  const { state, conversation } = await getLocalConversation(userId, conversationId)
  if (!conversation) throw new Error('Conversation not found')

  const message: ChatMessage = {
    id: messageId,
    sender: input.sender,
    text: trimmed,
    time: nowTime(),
    createdAt: Date.now(),
    attachments: persistedAttachments,
  }

  conversation.messages.push(message)
  conversation.updatedAt = Date.now()
  if (conversation.title === 'New chat' && input.sender === 'user') {
    conversation.title = trimmed.slice(0, 48)
  }
  await persistUserState(state)
  emit({
    type: 'message_added',
    userId: state.userId,
    conversationId: conversation.id,
    messageId: message.id,
  })
  return message
}

export async function listMessages(userId: string, conversationId: string) {
  const state = await ensureUserState(userId)
  const conversation = state.conversations.find((entry) => entry.id === conversationId)
  if (!conversation) throw new Error('Conversation not found')
  return conversation.messages
}

export async function listAdminUsers() {
  if (canUseSupabaseChat()) {
    try {
      const supabase = getSupabaseClient()
      const tables = tableNames()

      const usersResponse = await supabase
        .from(tables.users)
        .select('user_id, created_at, updated_at')
        .order('updated_at', { ascending: false })

      if (usersResponse.error) throw usersResponse.error

      const conversationResponse = await supabase
        .from(tables.conversations)
        .select('id, user_id, title, created_at, updated_at')
        .order('updated_at', { ascending: false })

      if (conversationResponse.error) throw conversationResponse.error

      const messageResponse = await supabase
        .from(tables.messages)
        .select('id, user_id, conversation_id, sender, text, time, created_at, attachments')
        .order('created_at', { ascending: true })

      if (messageResponse.error) throw messageResponse.error

      const conversationRows = (conversationResponse.data ?? []) as ChatConversationRow[]
      const messageRows = (messageResponse.data ?? []) as ChatMessageRow[]

      return ((usersResponse.data ?? []) as ChatUserRow[])
        .map((user) => {
          const state = hydrateState(
            user.user_id,
            conversationRows.filter((conversation) => conversation.user_id === user.user_id),
            messageRows.filter((message) => message.user_id === user.user_id),
          )
          const latestConversation = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt)[0]
          const latestMessage = latestConversation?.messages[latestConversation.messages.length - 1]
          return {
            userId: user.user_id,
            latestConversationId: latestConversation?.id ?? null,
            latestMessage: latestMessage?.text ?? '',
            latestTime: latestMessage?.time ?? '',
            updatedAt: latestConversation?.updatedAt ?? toMillis(user.updated_at),
          }
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
    } catch (error) {
      markSupabaseChatUnavailable(error)
    }
  }

  const col = await stateCollection()
  if (col) {
    const all = await col.find({}).toArray()
    for (const entry of all) {
      chats.set(entry.userId, entry)
    }
  }

  return Array.from(chats.values())
    .map((state) => {
      const latestConversation = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt)[0]
      const latestMessage = latestConversation?.messages[latestConversation.messages.length - 1]
      return {
        userId: state.userId,
        latestConversationId: latestConversation?.id ?? null,
        latestMessage: latestMessage?.text ?? '',
        latestTime: latestMessage?.time ?? '',
        updatedAt: latestConversation?.updatedAt ?? 0,
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt)
}
