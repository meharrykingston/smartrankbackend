export async function runWorkflow(workflowId: string, payload: unknown): Promise<unknown> {
  const baseUrl = process.env.N8N_WEBHOOK_URL
  if (!baseUrl) {
    throw new Error('Missing N8N_WEBHOOK_URL')
  }

  const url = `${baseUrl.replace(/\/$/, '')}/${workflowId}`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`n8n workflow call failed (${response.status}): ${text}`)
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return response.json()
  }

  return response.text()
}
