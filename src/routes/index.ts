import type { FastifyInstance } from 'fastify'
import { executeAgentPlan } from '../agent/agent.planner.js'
import { classifyCreative } from '../creative/creative.classifier.js'
import { generateCreativeVariants } from '../creative/creative.generator.js'
import { saveCreativeMemoryRows } from '../creative/creative.memory.js'
import { resolveSelectionLimit, selectTopCreatives } from '../creative/creative.selector.js'
import { scoreCreative } from '../creative/creative.scorer.js'
import { bootstrapAndValidateChatSchema } from '../services/chat-schema.js'
import {
  createCaptchaChallenge,
  destroyAdminSession,
  getAdminSessionFromRequest,
  requireAdminAuth,
  setAdminSessionCookie,
  validateAdminCredentials,
} from '../services/admin-auth.js'
import { getStoredChatUpload, mongoHealth, storeChatUpload } from '../services/mongodb.js'
import { postgresHealth } from '../services/postgres.js'
import { signInWithEmailPassword, signUpWithEmailPassword, supabaseHealth } from '../services/supabase.js'
import {
  addMessage,
  type ChatAttachment,
  createConversation,
  ensureUserState,
  listAdminUsers,
  listConversations,
  listMessages,
  subscribeChatEvents,
} from './chat.store.js'
import { cancelConversationTasks, configureChatTaskRunner, enqueueConversationTask } from './chat.tasks.js'
import {
  assertCanCreateConversation,
  assertCanSendUserMessage,
  getConversationUsage,
  ensureUserProfile,
  getMessageUsage,
  getUserProfile,
  markEmailAuthenticated,
  markGoogleAuthenticated,
  resetUserToGuest,
  updateUserPlan,
} from './user-profiles.js'

export async function registerRoutes(server: FastifyInstance) {
  const socketsByUser = new Map<string, Set<{ send: (data: string) => void; readyState: number }>>()
  const AGENT_STATE_PREFIX = '[[state]] '
  const toAgentState = (text: string) => `${AGENT_STATE_PREFIX}${text}`

  const publishUserEvent = (userId: string, payload: Record<string, unknown>) => {
    const sockets = socketsByUser.get(userId)
    if (!sockets) return
    const message = JSON.stringify(payload)
    for (const socket of sockets) {
      if (socket.readyState === 1) {
        socket.send(message)
      }
    }
  }

  subscribeChatEvents((event) => {
    publishUserEvent(event.userId, {
      type: 'chat_event',
      event,
    })
  })

  configureChatTaskRunner(async ({ userId, conversationId, sender, text, attachments }) => {
    await addMessage({ userId, conversationId, sender, text, attachments })
  })

  server.get('/health', async () => ({ ok: true }))

  server.get('/db/postgres', async () => {
    return postgresHealth()
  })

  server.get('/db/mongo', async () => {
    return mongoHealth()
  })

  server.get('/db/supabase', async () => {
    return supabaseHealth()
  })

  server.get('/db/chat-schema', async () => {
    return bootstrapAndValidateChatSchema()
  })

  server.get('/api/seo', async () => ({ ok: true, module: 'seo' }))
  server.get('/api/ads', async () => ({ ok: true, module: 'ads' }))
  server.get('/api/login', async () => ({ ok: true, module: 'login' }))

  server.get('/api/auth/session', async (request, reply) => {
    const query = request.query as { userId?: string }
    const userId = query.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }
    const profile = await getUserProfile(userId)
    const usage = await getMessageUsage(userId)
    const conversationUsage = await getConversationUsage(userId)
    return {
      ok: true,
      session: {
        userId,
        isAuthenticated: profile.isAuthenticated,
        provider: profile.provider,
        plan: profile.plan,
        email: profile.email ?? null,
        name: profile.name ?? null,
        limit: usage.limit,
        used: usage.used,
        remaining: usage.remaining,
        conversationLimit: conversationUsage.limit,
        conversationCount: conversationUsage.used,
        canCreateConversation: conversationUsage.used < conversationUsage.limit,
      },
    }
  })

  server.post('/api/auth/register', async (request, reply) => {
    const body = (request.body ?? {}) as {
      userId?: string
      email?: string
      password?: string
      name?: string
    }
    const userId = body.userId?.trim()
    const email = body.email?.trim().toLowerCase()
    const password = body.password?.trim()
    const name = body.name?.trim()

    if (!userId || !email || !password) {
      return reply.code(400).send({ ok: false, error: 'userId, email, and password are required' })
    }

    try {
      const auth = await signUpWithEmailPassword({ email, password, name })
      const profile = await markEmailAuthenticated({
        userId,
        ip: request.ip,
        email,
        name: name ?? auth.user.user_metadata?.name,
      })
      const usage = await getMessageUsage(userId)
      const conversationUsage = await getConversationUsage(userId)
      return reply.send({
        ok: true,
        session: {
          userId,
          isAuthenticated: profile.isAuthenticated,
          provider: profile.provider,
          plan: profile.plan,
          email: profile.email ?? null,
          name: profile.name ?? null,
          limit: usage.limit,
          used: usage.used,
          remaining: usage.remaining,
          conversationLimit: conversationUsage.limit,
          conversationCount: conversationUsage.used,
          canCreateConversation: conversationUsage.used < conversationUsage.limit,
        },
        auth: {
          email: auth.user.email ?? email,
          accessToken: auth.session?.access_token ?? null,
        },
      })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to create account',
      })
    }
  })

  server.post('/api/auth/login', async (request, reply) => {
    const body = (request.body ?? {}) as {
      userId?: string
      email?: string
      password?: string
    }
    const userId = body.userId?.trim()
    const email = body.email?.trim().toLowerCase()
    const password = body.password?.trim()

    if (!userId || !email || !password) {
      return reply.code(400).send({ ok: false, error: 'userId, email, and password are required' })
    }

    try {
      const auth = await signInWithEmailPassword({ email, password })
      const profile = await markEmailAuthenticated({
        userId,
        ip: request.ip,
        email,
        name: auth.user.user_metadata?.name,
      })
      const usage = await getMessageUsage(userId)
      const conversationUsage = await getConversationUsage(userId)
      return reply.send({
        ok: true,
        session: {
          userId,
          isAuthenticated: profile.isAuthenticated,
          provider: profile.provider,
          plan: profile.plan,
          email: profile.email ?? null,
          name: profile.name ?? null,
          limit: usage.limit,
          used: usage.used,
          remaining: usage.remaining,
          conversationLimit: conversationUsage.limit,
          conversationCount: conversationUsage.used,
          canCreateConversation: conversationUsage.used < conversationUsage.limit,
        },
        auth: {
          email: auth.user.email ?? email,
          accessToken: auth.session?.access_token ?? null,
        },
      })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 401
          : 401
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to sign in',
      })
    }
  })

  server.post('/api/auth/logout', async (request, reply) => {
    const body = (request.body ?? {}) as { userId?: string }
    const userId = body.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }
    const profile = await resetUserToGuest(userId, request.ip)
    const usage = await getMessageUsage(userId)
    const conversationUsage = await getConversationUsage(userId)
    return reply.send({
      ok: true,
      session: {
        userId,
        isAuthenticated: profile.isAuthenticated,
        provider: profile.provider,
        plan: profile.plan,
        email: null,
        name: null,
        limit: usage.limit,
        used: usage.used,
        remaining: usage.remaining,
        conversationLimit: conversationUsage.limit,
        conversationCount: conversationUsage.used,
        canCreateConversation: conversationUsage.used < conversationUsage.limit,
      },
    })
  })

  server.post('/api/auth/upgrade', async (request, reply) => {
    const body = (request.body ?? {}) as { userId?: string }
    const userId = body.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }
    const profile = await updateUserPlan(userId, 'premium')
    const usage = await getMessageUsage(userId)
    const conversationUsage = await getConversationUsage(userId)
    return reply.send({
      ok: true,
      session: {
        userId,
        isAuthenticated: profile.isAuthenticated,
        provider: profile.provider,
        plan: profile.plan,
        email: profile.email ?? null,
        name: profile.name ?? null,
        limit: usage.limit,
        used: usage.used,
        remaining: usage.remaining,
        conversationLimit: conversationUsage.limit,
        conversationCount: conversationUsage.used,
        canCreateConversation: conversationUsage.used < conversationUsage.limit,
      },
    })
  })

  server.post('/api/auth/google-demo', async (request, reply) => {
    const body = (request.body ?? {}) as { userId?: string; email?: string; name?: string }
    const userId = body.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }
    const profile = await markGoogleAuthenticated({
      userId,
      ip: request.ip,
      email: body.email,
      name: body.name,
    })
    const usage = await getMessageUsage(userId)
    const conversationUsage = await getConversationUsage(userId)
    return {
      ok: true,
      session: {
        userId,
        isAuthenticated: profile.isAuthenticated,
        provider: profile.provider,
        plan: profile.plan,
        email: profile.email ?? null,
        name: profile.name ?? null,
        limit: usage.limit,
        used: usage.used,
        remaining: usage.remaining,
        conversationLimit: conversationUsage.limit,
        conversationCount: conversationUsage.used,
        canCreateConversation: conversationUsage.used < conversationUsage.limit,
      },
    }
  })

  server.get('/api/admin/auth/session', async (request) => {
    const session = getAdminSessionFromRequest(request)
    return {
      ok: true,
      authenticated: Boolean(session),
      username: session?.username ?? null,
    }
  })

  server.get('/api/admin/auth/challenge', async () => {
    const challenge = createCaptchaChallenge()
    return {
      ok: true,
      challenge,
    }
  })

  server.post('/api/admin/auth/login', async (request, reply) => {
    try {
      const body = (request.body ?? {}) as {
        username?: string
        password?: string
        challengeId?: string
        captchaAnswer?: string
      }
      const session = validateAdminCredentials(body)
      setAdminSessionCookie(reply, session)
      return reply.send({
        ok: true,
        authenticated: true,
        username: session.username,
      })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 401
          : 401
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to log in as admin',
      })
    }
  })

  server.post('/api/admin/auth/logout', async (request, reply) => {
    destroyAdminSession(request, reply)
    return reply.send({ ok: true })
  })

  server.get('/ws/chat', { websocket: true }, (connection, request) => {
    const query = request.query as { userId?: string }
    const userId = query.userId?.trim()
    if (!userId) {
      connection.socket.send(JSON.stringify({ type: 'error', error: 'userId is required' }))
      connection.socket.close()
      return
    }

    const socketSet = socketsByUser.get(userId) ?? new Set()
    socketSet.add(connection.socket)
    socketsByUser.set(userId, socketSet)
    connection.socket.send(JSON.stringify({ type: 'connected', userId }))

    connection.socket.on('close', () => {
      const current = socketsByUser.get(userId)
      if (!current) return
      current.delete(connection.socket)
      if (current.size === 0) {
        socketsByUser.delete(userId)
      }
    })
  })

  server.get('/api/chat/conversations', async (request, reply) => {
    const query = request.query as { userId?: string }
    const userId = query.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }

    try {
      await ensureUserProfile(userId, request.ip)
      const conversations = (await listConversations(userId)).map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        messageCount: conversation.messages.length,
      }))

      return reply.send({ ok: true, conversations })
    } catch (error) {
      return reply.code(500).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to load conversations',
      })
    }
  })

  server.post('/api/chat/conversations', async (request, reply) => {
    const body = (request.body ?? {}) as { userId?: string; title?: string }
    const userId = body.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }

    try {
      await ensureUserProfile(userId, request.ip)
      await ensureUserState(userId)
      await assertCanCreateConversation(userId)
      const conversation = await createConversation(userId, body.title)
      return reply.code(201).send({ ok: true, conversation })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to create conversation',
        code:
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: string }).code
            : undefined,
      })
    }
  })

  server.get('/api/chat/messages', async (request, reply) => {
    const query = request.query as { userId?: string; conversationId?: string }
    const userId = query.userId?.trim()
    const conversationId = query.conversationId?.trim()
    if (!userId || !conversationId) {
      return reply.code(400).send({ ok: false, error: 'userId and conversationId are required' })
    }

    try {
      await ensureUserProfile(userId, request.ip)
      const messages = await listMessages(userId, conversationId)
      return reply.send({ ok: true, messages })
    } catch (error) {
      return reply.code(404).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Conversation not found',
      })
    }
  })

  server.post('/api/chat/uploads', async (request, reply) => {
    try {
      const upload = await (request as typeof request & {
        file: () => Promise<{
          filename: string
          mimetype: string
          fields: Record<string, unknown>
          toBuffer: () => Promise<Buffer>
        } | undefined>
      }).file()

      if (!upload) {
        return reply.code(400).send({ ok: false, error: 'file is required' })
      }

      const getFieldValue = (fieldName: string) => {
        const field = upload.fields[fieldName] as { value?: string } | { value?: string }[] | undefined
        if (Array.isArray(field)) return field[0]?.value?.trim()
        return field?.value?.trim()
      }

      const userId = getFieldValue('userId')
      const conversationId = getFieldValue('conversationId') || undefined
      const sender = (getFieldValue('sender') as 'user' | 'admin' | undefined) ?? 'user'
      const attachmentType =
        ((getFieldValue('attachmentType') as 'image' | 'document' | undefined) ??
          (upload.mimetype.startsWith('image/') ? 'image' : 'document'))

      if (!userId) {
        return reply.code(400).send({ ok: false, error: 'userId is required' })
      }

      if (sender === 'admin') {
        requireAdminAuth(request)
        if (conversationId) {
          cancelConversationTasks(conversationId)
        }
      }

      await ensureUserProfile(userId, request.ip)

      const buffer = await upload.toBuffer()
      const stored = await storeChatUpload({
        userId,
        conversationId,
        uploader: sender,
        attachmentType,
        fileName: upload.filename,
        mimeType: upload.mimetype || 'application/octet-stream',
        bytes: buffer,
      })

      return reply.code(201).send({ ok: true, attachment: stored.attachment })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to upload file',
      })
    }
  })

  server.get('/api/chat/uploads/:attachmentId', async (request, reply) => {
    try {
      const params = request.params as { attachmentId: string }
      const result = await getStoredChatUpload(params.attachmentId)
      reply.header('Content-Type', result.file.contentType ?? 'application/octet-stream')
      reply.header('Content-Length', String(result.file.length))
      reply.header('Content-Disposition', `inline; filename="${result.file.filename}"`)
      return reply.send(result.stream)
    } catch (error) {
      return reply.code(404).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Upload not found',
      })
    }
  })

  server.post('/api/chat/messages', async (request, reply) => {
    const body = (request.body ?? {}) as {
      userId?: string
      conversationId?: string
      sender?: 'user' | 'admin'
      text?: string
      attachments?: ChatAttachment[]
    }
    const userId = body.userId?.trim()
    const conversationId = body.conversationId?.trim()
    const sender = body.sender
    const text = body.text?.trim()

    if (!userId || !conversationId || !sender || !text) {
      return reply
        .code(400)
        .send({ ok: false, error: 'userId, conversationId, sender, and text are required' })
    }
    if (sender !== 'user' && sender !== 'admin') {
      return reply.code(400).send({ ok: false, error: 'sender must be user or admin' })
    }

    try {
      await ensureUserProfile(userId, request.ip)
      if (sender === 'admin') {
        requireAdminAuth(request)
      }
      if (sender === 'user') {
        await assertCanSendUserMessage(userId)
      }
      const message = await addMessage({
        userId,
        conversationId,
        sender,
        text,
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
      })
      if (sender === 'user' || (Array.isArray(body.attachments) && body.attachments.length > 0)) {
        enqueueConversationTask({
          userId,
          conversationId,
          sender,
          sourceMessageId: message.id,
          attachments: Array.isArray(body.attachments) ? body.attachments : [],
        })
      }
      return reply.code(201).send({ ok: true, message })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 404
          : 404
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to add message',
        code:
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: string }).code
            : undefined,
        usage:
          typeof error === 'object' && error !== null && 'usage' in error
            ? (error as { usage?: unknown }).usage
            : undefined,
      })
    }
  })

  server.get('/api/admin/chats', async (request, reply) => {
    try {
      requireAdminAuth(request)
      return { ok: true, users: await listAdminUsers() }
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to load users',
      })
    }
  })

  server.get('/api/admin/chats/:userId/conversations', async (request, reply) => {
    const params = request.params as { userId: string }
    const userId = params.userId?.trim()
    if (!userId) {
      return reply.code(400).send({ ok: false, error: 'userId is required' })
    }
    try {
      requireAdminAuth(request)
      await ensureUserState(userId)
      const conversations = (await listConversations(userId)).map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        messageCount: conversation.messages.length,
      }))
      return { ok: true, conversations }
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to load conversations',
      })
    }
  })

  server.get('/api/admin/chats/:userId/messages', async (request, reply) => {
    const params = request.params as { userId: string }
    const query = request.query as { conversationId?: string }
    const userId = params.userId?.trim()
    const conversationId = query.conversationId?.trim()
    if (!userId || !conversationId) {
      return reply.code(400).send({ ok: false, error: 'userId and conversationId are required' })
    }

    try {
      requireAdminAuth(request)
      const messages = await listMessages(userId, conversationId)
      return { ok: true, messages }
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to load messages',
      })
    }
  })

  server.post('/api/admin/chats/:userId/premium-prompt', async (request, reply) => {
    const params = request.params as { userId: string }
    const body = (request.body ?? {}) as { conversationId?: string }
    const userId = params.userId?.trim()
    const conversationId = body.conversationId?.trim()
    if (!userId || !conversationId) {
      return reply.code(400).send({ ok: false, error: 'userId and conversationId are required' })
    }

    try {
      requireAdminAuth(request)
      const message = await addMessage({
        userId,
        conversationId,
        sender: 'admin',
        text: 'Upgrade your plan to Premium and let SmartRank run your ads, strategy, and optimization on automation.',
      })

      return reply.code(201).send({ ok: true, message })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to send premium prompt',
      })
    }
  })

  server.post('/api/admin/chats/:userId/state', async (request, reply) => {
    const params = request.params as { userId: string }
    const body = (request.body ?? {}) as { conversationId?: string; text?: string }
    const userId = params.userId?.trim()
    const conversationId = body.conversationId?.trim()
    const text = body.text?.trim()
    if (!userId || !conversationId || !text) {
      return reply.code(400).send({ ok: false, error: 'userId, conversationId, and text are required' })
    }

    try {
      requireAdminAuth(request)
      const message = await addMessage({
        userId,
        conversationId,
        sender: 'admin',
        text: toAgentState(text),
        attachments: [],
      })
      return reply.code(201).send({ ok: true, message })
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode) || 500
          : 500
      return reply.code(statusCode).send({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to update agent state',
      })
    }
  })

  server.post('/creative/rank', async (request, reply) => {
    try {
      const body = (request.body ?? {}) as {
        industry?: string
        platform?: string
        audience?: string
        creativesRequested?: number
      }

      if (!body.industry || !body.platform || !body.audience) {
        return reply.code(400).send({
          ok: false,
          connector: 'creative_intelligence',
          action: 'rank_creatives',
          error: 'Missing required fields: industry, platform, audience',
        })
      }

      const requested = Math.max(1, Math.min(Number(body.creativesRequested ?? 10), 500))
      const generated = generateCreativeVariants({
        industry: body.industry,
        platform: body.platform,
        audience: body.audience,
        creativesRequested: requested,
      })

      const scored = generated.map((creative) => {
        const classification = classifyCreative(creative, body.platform)
        const scoring = scoreCreative(creative, classification, {
          industry: body.industry as string,
          platform: body.platform as string,
          audience: body.audience as string,
        })
        return {
          ...creative,
          classification,
          score: scoring.score,
          scoreBreakdown: scoring.breakdown,
        }
      })

      const { selectionLimit, explanation } = resolveSelectionLimit(requested)
      const selectedCreatives = selectTopCreatives(scored, selectionLimit)
      const averageScore = Number(
        (
          selectedCreatives.reduce((sum, item) => sum + item.score, 0) /
          Math.max(selectedCreatives.length, 1)
        ).toFixed(2),
      )

      await saveCreativeMemoryRows(
        selectedCreatives.map((creative) => ({
          creative_id: creative.id,
          hook_type: creative.hookType,
          layout_type: creative.layoutType,
          industry: body.industry as string,
          platform: body.platform as string,
          score: creative.score,
          timestamp: new Date(),
        })),
      )

      return reply.code(200).send({
        ok: true,
        connector: 'creative_intelligence',
        action: 'rank_creatives',
        selectedCreatives,
        averageScore,
        explanation,
      })
    } catch (error) {
      request.log.error(error)
      return reply.code(500).send({
        ok: false,
        connector: 'creative_intelligence',
        action: 'rank_creatives',
        error: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  })

  server.post('/agent/execute', async (request, reply) => {
    try {
      const body = (request.body ?? {}) as {
        goal?: string
        industry?: string
        platform?: string
        budget?: number
        audience?: string
        hook?: string
        userId?: string
      }

      if (!body.goal || !body.industry || !body.platform || typeof body.budget !== 'number') {
        return reply.code(400).send({
          ok: false,
          connector: 'agent_planner',
          action: 'execute_campaign_plan',
          error: 'Missing required fields: goal, industry, platform, budget(number)',
        })
      }

      const result = await executeAgentPlan({
        goal: body.goal,
        industry: body.industry,
        platform: body.platform,
        budget: body.budget,
        audience: body.audience,
        hook: body.hook,
        userId: body.userId,
      })

      return reply.code(200).send({
        workflow: result.data.workflow,
        confidenceScore: result.data.scoring.confidenceScore,
        status: result.data.workflowStatus,
        executionGraph: result.data.executionGraph,
        plan: {
          platform: result.data.platform,
          businessType: result.data.businessType,
          funnel: result.data.funnel,
          audience: result.data.audience,
          hook: result.data.hook,
        },
        selectedCreatives: result.data.selectedCreatives,
        creativeSelectionNote: result.data.creativeSelectionNote,
        scoring: result.data.scoring,
        workflowResult: result.data.workflowResult,
      })
    } catch (error) {
      request.log.error(error)
      return reply.code(500).send({
        ok: false,
        connector: 'agent_planner',
        action: 'execute_campaign_plan',
        error: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  })
}
