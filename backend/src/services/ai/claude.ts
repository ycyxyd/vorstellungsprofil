import Anthropic from '@anthropic-ai/sdk'
import type { AIProvider, AICompletionOptions } from './provider'

export class ClaudeProvider implements AIProvider {
  private client: Anthropic

  constructor() {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  }

  async complete(options: AICompletionOptions): Promise<string> {
    const systemMsg = options.messages.find(m => m.role === 'system')
    const userMsgs = options.messages.filter(m => m.role !== 'system')

    const response = await this.client.messages.create({
      model: options.model || 'claude-sonnet-4-6',
      max_tokens: options.maxTokens || 4096,
      system: systemMsg?.content,
      messages: userMsgs.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    })

    const block = response.content[0]
    return block.type === 'text' ? block.text : ''
  }

  async *completeStream(options: AICompletionOptions): AsyncGenerator<string> {
    const systemMsg = options.messages.find(m => m.role === 'system')
    const userMsgs = options.messages.filter(m => m.role !== 'system')

    const stream = await this.client.messages.create({
      model: options.model || 'claude-sonnet-4-6',
      max_tokens: options.maxTokens || 4096,
      system: systemMsg?.content,
      messages: userMsgs.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      stream: true,
    })

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text
      }
    }
  }

  // Claude doesn't have a local embedding model — fall back to Ollama for embeddings
  async embed(text: string): Promise<number[]> {
    const { OllamaProvider } = await import('./ollama')
    return new OllamaProvider().embed(text)
  }
}
