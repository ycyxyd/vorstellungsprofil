export interface AIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AICompletionOptions {
  messages: AIMessage[]
  model?: string
  maxTokens?: number
  temperature?: number
  stream?: boolean
}

export interface AIProvider {
  complete(options: AICompletionOptions): Promise<string>
  completeStream(options: AICompletionOptions): AsyncGenerator<string>
  embed(text: string): Promise<number[]>
}

export type ProviderType = 'claude' | 'ollama'

export function getDefaultModel(provider: ProviderType, lang?: string): string {
  if (provider === 'claude') return 'claude-sonnet-4-6'
  // Ollama: use Qwen for Chinese, Gemma for German/English
  if (lang === 'zh') return process.env.OLLAMA_ZH_MODEL || 'qwen3.6:27b'
  return process.env.OLLAMA_DEFAULT_MODEL || 'qwen3.6:27b'
}
