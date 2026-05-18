import { getPostgresPool } from '../storage/postgres.service.js'

export interface OauthTokenRecord {
  id: string
  user_id: string
  provider: string
  access_token: string
  refresh_token: string | null
  expiry: Date | null
  scope: string | null
  created_at: Date
}

export async function ensureOauthTokenSchema(): Promise<void> {
  const query = `
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expiry TIMESTAMPTZ,
      scope TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, provider)
    );

    CREATE INDEX IF NOT EXISTS idx_oauth_tokens_user_provider
    ON oauth_tokens(user_id, provider);
  `

  const pool = getPostgresPool()
  await pool.query(query)
}

export async function upsertOauthToken(params: {
  userId: string
  provider: string
  accessToken: string
  refreshToken?: string | null
  expiry?: Date | null
  scope?: string | null
}): Promise<OauthTokenRecord> {
  const pool = getPostgresPool()

  const result = await pool.query<OauthTokenRecord>(
    `
      INSERT INTO oauth_tokens (user_id, provider, access_token, refresh_token, expiry, scope)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id, provider)
      DO UPDATE SET
        access_token = EXCLUDED.access_token,
        refresh_token = EXCLUDED.refresh_token,
        expiry = EXCLUDED.expiry,
        scope = EXCLUDED.scope
      RETURNING *
    `,
    [
      params.userId,
      params.provider,
      params.accessToken,
      params.refreshToken ?? null,
      params.expiry ?? null,
      params.scope ?? null,
    ],
  )

  return result.rows[0]
}

export async function getOauthToken(
  userId: string,
  provider: string,
): Promise<OauthTokenRecord | null> {
  const pool = getPostgresPool()
  const result = await pool.query<OauthTokenRecord>(
    `SELECT * FROM oauth_tokens WHERE user_id = $1 AND provider = $2 LIMIT 1`,
    [userId, provider],
  )
  return result.rows[0] ?? null
}
