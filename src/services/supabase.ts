import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type ChatSchemaValidation = {
  ok: boolean
  configured: boolean
  tables: Record<string, boolean>
  missingTables: string[]
}

let client: SupabaseClient | null = null

export function getSupabaseClient() {
  if (client) return client

  const url = process.env.SUPABASE_URL?.trim() ?? ''
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ''

  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }

  client = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })

  return client
}

export async function signUpWithEmailPassword(input: {
  email: string
  password: string
  name?: string
}) {
  const supabase = getSupabaseClient()
  const createResult = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: input.name ? { name: input.name } : undefined,
  })

  if (createResult.error) {
    if (createResult.error.message.toLowerCase().includes('already')) {
      const conflict = new Error('An account with this email already exists.')
      ;(conflict as Error & { statusCode?: number }).statusCode = 409
      throw conflict
    }
    throw createResult.error
  }

  return signInWithEmailPassword({
    email: input.email,
    password: input.password,
  })
}

export async function signInWithEmailPassword(input: { email: string; password: string }) {
  const supabase = getSupabaseClient()
  const result = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  })

  if (result.error || !result.data.user) {
    const authError = new Error(result.error?.message ?? 'Unable to sign in with email.')
    ;(authError as Error & { statusCode?: number }).statusCode = 401
    throw authError
  }

  return {
    user: result.data.user,
    session: result.data.session,
  }
}

export function hasSupabaseConfig() {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
}

export function getSupabaseChatTables() {
  return {
    chat_users: process.env.SUPABASE_CHAT_USERS_TABLE?.trim() || 'chat_users',
    chat_conversations: process.env.SUPABASE_CHAT_CONVERSATIONS_TABLE?.trim() || 'chat_conversations',
    chat_messages: process.env.SUPABASE_CHAT_MESSAGES_TABLE?.trim() || 'chat_messages',
  }
}

export async function validateSupabaseChatSchema(): Promise<ChatSchemaValidation> {
  if (!hasSupabaseConfig()) {
    return {
      ok: false,
      configured: false,
      tables: {},
      missingTables: Object.values(getSupabaseChatTables()),
    }
  }

  const supabase = getSupabaseClient()
  const configuredTables = getSupabaseChatTables()
  const checks = await Promise.all(
    Object.entries(configuredTables).map(async ([label, tableName]) => {
      const { error } = await supabase.from(tableName).select('*', { head: true, count: 'exact' }).limit(1)
      return {
        label,
        tableName,
        ok: !error,
      }
    }),
  )

  const tables = Object.fromEntries(checks.map((check) => [check.tableName, check.ok]))
  const missingTables = checks.filter((check) => !check.ok).map((check) => check.tableName)

  return {
    ok: missingTables.length === 0,
    configured: true,
    tables,
    missingTables,
  }
}

export async function supabaseHealth() {
  const validation = await validateSupabaseChatSchema()
  return validation
}
