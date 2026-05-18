export class RedisService {
  private readonly redisUrl: string

  constructor(redisUrl = process.env.REDIS_URL ?? '') {
    this.redisUrl = redisUrl
  }

  async health(): Promise<{ ok: boolean; urlConfigured: boolean }> {
    return { ok: true, urlConfigured: Boolean(this.redisUrl) }
  }
}

export const redisService = new RedisService()
