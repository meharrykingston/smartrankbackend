import type { FastifyReply, FastifyRequest } from 'fastify'
import crypto from 'node:crypto'

type CaptchaChallenge = {
  id: string
  answer: string
  prompt: string
  expiresAt: number
}

type AdminSession = {
  token: string
  username: string
  createdAt: number
  expiresAt: number
}

const captchaChallenges = new Map<string, CaptchaChallenge>()
const adminSessions = new Map<string, AdminSession>()

const COOKIE_NAME = 'smartrank_admin_session'
const CAPTCHA_TTL_MS = 5 * 60 * 1000
const SESSION_TTL_MS = 12 * 60 * 60 * 1000

const defaultUsername = process.env.ADMIN_USERNAME?.trim() || 'admin'
const defaultPassword = process.env.ADMIN_PASSWORD?.trim() || 'SmartRank@2026!'

const now = () => Date.now()

const makeId = (prefix: string) => `${prefix}_${crypto.randomBytes(12).toString('hex')}`

function pruneExpiredState() {
  const timestamp = now()

  for (const [id, challenge] of captchaChallenges.entries()) {
    if (challenge.expiresAt <= timestamp) {
      captchaChallenges.delete(id)
    }
  }

  for (const [token, session] of adminSessions.entries()) {
    if (session.expiresAt <= timestamp) {
      adminSessions.delete(token)
    }
  }
}

function buildCaptchaPrompt() {
  const left = Math.floor(Math.random() * 8) + 2
  const right = Math.floor(Math.random() * 8) + 2
  const useAddition = Math.random() > 0.5
  const prompt = useAddition ? `${left} + ${right}` : `${left + right} - ${right}`
  const answer = String(useAddition ? left + right : left)
  return { prompt, answer }
}

export function getAdminDefaults() {
  return {
    username: defaultUsername,
    password: defaultPassword,
  }
}

export function createCaptchaChallenge() {
  pruneExpiredState()
  const id = makeId('captcha')
  const { prompt, answer } = buildCaptchaPrompt()
  const challenge: CaptchaChallenge = {
    id,
    prompt,
    answer,
    expiresAt: now() + CAPTCHA_TTL_MS,
  }
  captchaChallenges.set(id, challenge)
  return {
    challengeId: id,
    prompt,
    expiresInMs: CAPTCHA_TTL_MS,
  }
}

export function validateAdminCredentials(input: {
  username?: string
  password?: string
  challengeId?: string
  captchaAnswer?: string
}) {
  pruneExpiredState()

  const username = input.username?.trim()
  const password = input.password?.trim()
  const challengeId = input.challengeId?.trim()
  const captchaAnswer = input.captchaAnswer?.trim()

  if (!username || !password || !challengeId || !captchaAnswer) {
    const error = new Error('Username, password, and captcha are required.')
    ;(error as Error & { statusCode: number }).statusCode = 400
    throw error
  }

  const challenge = captchaChallenges.get(challengeId)
  if (!challenge || challenge.expiresAt <= now()) {
    captchaChallenges.delete(challengeId)
    const error = new Error('Captcha expired. Please try again.')
    ;(error as Error & { statusCode: number }).statusCode = 400
    throw error
  }

  captchaChallenges.delete(challengeId)

  if (captchaAnswer !== challenge.answer) {
    const error = new Error('Captcha answer is incorrect.')
    ;(error as Error & { statusCode: number }).statusCode = 401
    throw error
  }

  if (username !== defaultUsername || password !== defaultPassword) {
    const error = new Error('Invalid admin username or password.')
    ;(error as Error & { statusCode: number }).statusCode = 401
    throw error
  }

  const token = makeId('admin_session')
  const session: AdminSession = {
    token,
    username,
    createdAt: now(),
    expiresAt: now() + SESSION_TTL_MS,
  }
  adminSessions.set(token, session)
  return session
}

export function setAdminSessionCookie(reply: FastifyReply, session: AdminSession) {
  reply.setCookie(COOKIE_NAME, session.token, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
    signed: true,
  })
}

export function clearAdminSessionCookie(reply: FastifyReply) {
  reply.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    signed: true,
  })
}

export function getAdminSessionFromRequest(request: FastifyRequest) {
  pruneExpiredState()
  const signedCookie = request.cookies[COOKIE_NAME]
  if (!signedCookie) return null
  const result = request.unsignCookie(signedCookie)
  if (!result.valid || !result.value) return null
  const session = adminSessions.get(result.value)
  if (!session || session.expiresAt <= now()) {
    adminSessions.delete(result.value)
    return null
  }
  return session
}

export function destroyAdminSession(request: FastifyRequest, reply: FastifyReply) {
  const signedCookie = request.cookies[COOKIE_NAME]
  if (signedCookie) {
    const result = request.unsignCookie(signedCookie)
    if (result.valid && result.value) {
      adminSessions.delete(result.value)
    }
  }
  clearAdminSessionCookie(reply)
}

export function requireAdminAuth(request: FastifyRequest) {
  const session = getAdminSessionFromRequest(request)
  if (!session) {
    const error = new Error('Admin authentication required.')
    ;(error as Error & { statusCode: number }).statusCode = 401
    throw error
  }
  return session
}
