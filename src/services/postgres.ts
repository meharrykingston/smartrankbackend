import { Pool } from 'pg'

let pool: Pool | null = null

export function getPostgresPool() {
  if (pool) return pool
  const connectionString =
    process.env.POSTGRES_URL ?? process.env.DATABASE_URL ?? ''

  if (!connectionString) {
    throw new Error('Missing POSTGRES_URL or DATABASE_URL')
  }

  pool = new Pool({ connectionString })
  return pool
}

export async function postgresHealth() {
  const client = await getPostgresPool().connect()
  try {
    await client.query('SELECT 1')
    return { ok: true }
  } finally {
    client.release()
  }
}
