import { getPostgresPool } from '../storage/postgres.service.js'

export interface CreativeMemoryRow {
  creative_id: string
  hook_type: string
  layout_type: string
  industry: string
  platform: string
  score: number
  timestamp: Date
}

export async function ensureCreativeMemorySchema(): Promise<void> {
  const query = `
    CREATE TABLE IF NOT EXISTS creative_memory (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      creative_id TEXT NOT NULL,
      hook_type TEXT NOT NULL,
      layout_type TEXT NOT NULL,
      industry TEXT NOT NULL,
      platform TEXT NOT NULL,
      score NUMERIC(4,2) NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_creative_memory_platform_industry
    ON creative_memory(platform, industry);
  `

  const pool = getPostgresPool()
  await pool.query(query)
}

export async function saveCreativeMemoryRows(rows: CreativeMemoryRow[]): Promise<void> {
  if (!rows.length) return
  await ensureCreativeMemorySchema()
  const pool = getPostgresPool()

  const values: unknown[] = []
  const tuples = rows
    .map((row, idx) => {
      const base = idx * 7
      values.push(
        row.creative_id,
        row.hook_type,
        row.layout_type,
        row.industry,
        row.platform,
        row.score,
        row.timestamp,
      )
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`
    })
    .join(', ')

  await pool.query(
    `
      INSERT INTO creative_memory
        (creative_id, hook_type, layout_type, industry, platform, score, timestamp)
      VALUES ${tuples}
    `,
    values,
  )
}
