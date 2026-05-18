export type BusinessType =
  | 'education'
  | 'healthcare'
  | 'ecommerce'
  | 'local_business'
  | 'agency'
  | 'consulting'

export function detectBusinessType(input: {
  industry?: string
  goal?: string
  platform?: string
}): BusinessType {
  const haystack = `${input.industry ?? ''} ${input.goal ?? ''} ${input.platform ?? ''}`.toLowerCase()

  if (/(school|college|university|edtech|education|course|student)/.test(haystack)) {
    return 'education'
  }
  if (/(clinic|doctor|hospital|health|wellness|medical|dental)/.test(haystack)) {
    return 'healthcare'
  }
  if (/(ecommerce|e-commerce|shop|store|product|cart|d2c)/.test(haystack)) {
    return 'ecommerce'
  }
  if (/(local|near me|restaurant|salon|gym|real estate|maps|gmb)/.test(haystack)) {
    return 'local_business'
  }
  if (/(agency|client|marketing agency|performance agency)/.test(haystack)) {
    return 'agency'
  }
  return 'consulting'
}
