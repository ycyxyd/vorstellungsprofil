export function withTimeout<T>(promise: Promise<T>, ms = 30000, fallback?: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`AI request timed out after ${ms}ms`)), ms)
  })
  return Promise.race([promise, timeout]).then(
    val => { clearTimeout(timer); return val },
    err => { clearTimeout(timer); if (fallback !== undefined) return fallback; throw err }
  )
}

export class AppError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message)
    this.name = 'AppError'
  }
}
