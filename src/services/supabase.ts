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
