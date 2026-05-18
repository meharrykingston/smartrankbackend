export type ModelTask = 'planning' | 'json' | 'reasoning'
export type ModelName = 'grok' | 'gpt-4.1-mini' | 'claude'

export function routeModel(task: ModelTask): ModelName {
  if (task === 'planning') return 'grok'
  if (task === 'json') return 'gpt-4.1-mini'
  return 'claude'
}
