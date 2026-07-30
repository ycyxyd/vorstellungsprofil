import axios from 'axios'
import type { AIProvider, AICompletionOptions } from './provider'

export class OllamaProvider implements AIProvider {
  private baseUrl: string

  constructor(baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434') {
    this.baseUrl = baseUrl
  }

  async complete(options: AICompletionOptions): Promise<string> {
    const model = options.model || process.env.OLLAMA_DEFAULT_MODEL || 'qwen3.6:27b'
    const messages = options.messages.map(m => ({ role: m.role, content: m.content }))

    const response = await axios.post(`${this.baseUrl}/api/chat`, {
      model,
      messages,
      stream: false,
      options: {
        temperature: options.temperature ?? 0.7,
        num_predict: options.maxTokens ?? 4096,
      },
    })

    return response.data.message?.content || ''
  }

  async *completeStream(options: AICompletionOptions): AsyncGenerator<string> {
    const model = options.model || process.env.OLLAMA_DEFAULT_MODEL || 'qwen3.6:27b'
    const messages = options.messages.map(m => ({ role: m.role, content: m.content }))

    const response = await axios.post(
      `${this.baseUrl}/api/chat`,
      { model, messages, stream: true, options: { temperature: options.temperature ?? 0.7 } },
      { responseType: 'stream' }
    )

    for await (const chunk of response.data) {
      const lines = chunk.toString().split('\n').filter(Boolean)
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line)
          if (parsed.message?.content) yield parsed.message.content
        } catch { /* skip malformed chunks */ }
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    const model = process.env.EMBEDDING_MODEL || 'nomic-embed-text'
    const response = await axios.post(`${this.baseUrl}/api/embeddings`, {
      model,
      prompt: text,
    })
    return response.data.embedding || []
  }
}
