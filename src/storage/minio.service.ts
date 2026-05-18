export class MinioService {
  private readonly endpoint: string

  constructor(endpoint = process.env.MINIO_ENDPOINT ?? '') {
    this.endpoint = endpoint
  }

  async health(): Promise<{ ok: boolean; endpointConfigured: boolean }> {
    return { ok: true, endpointConfigured: Boolean(this.endpoint) }
  }
}

export const minioService = new MinioService()
