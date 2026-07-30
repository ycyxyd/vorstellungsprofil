import type { AIProvider, ProviderType } from './provider'
import { ClaudeProvider } from './claude'
import { OllamaProvider } from './ollama'

let _instance: AIProvider | null = null

export function getAIProvider(type?: ProviderType): AIProvider {
  const providerType: ProviderType =
    type || (process.env.AI_PROVIDER as ProviderType) || 'ollama'

  if (!_instance) {
    _instance = providerType === 'claude' ? new ClaudeProvider() : new OllamaProvider()
  }
  return _instance
}

export { ClaudeProvider, OllamaProvider }
export type { AIProvider, AIMessage, AICompletionOptions, ProviderType } from './provider'
