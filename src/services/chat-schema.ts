import { readFile } from 'node:fs/promises'
import { getPostgresPool } from './postgres.js'
import { hasSupabaseConfig, validateSupabaseChatSchema, type ChatSchemaValidation } from './supabase.js'

const schemaFileUrl = new URL('../../supabase/chat_schema.sql', import.meta.url)

export type ChatBootstrapResult = {
  ok: boolean
  bootstrappedWithPostgres: boolean
  validation: ChatSchemaValidation
}

async function bootstrapWithPostgres() {
  const connectionString = process.env.POSTGRES_URL?.trim() || process.env.DATABASE_URL?.trim() || ''
  if (!connectionString) return false

  const sql = await readFile(schemaFileUrl, 'utf-8')
  const pool = getPostgresPool()
  await pool.query(sql)
  return true
}

export async function bootstrapAndValidateChatSchema(): Promise<ChatBootstrapResult> {
  const bootstrappedWithPostgres = await bootstrapWithPostgres()
  const validation = hasSupabaseConfig()
    ? await validateSupabaseChatSchema()
    : {
        ok: false,
        configured: false,
        tables: {},
        missingTables: [],
      }

  return {
    ok: bootstrappedWithPostgres || validation.ok,
    bootstrappedWithPostgres,
    validation,
  }
}
