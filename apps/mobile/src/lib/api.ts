import axios from 'axios'
import { router } from 'expo-router'
import { useAuthStore } from './store'

// Physical devices and Android emulators can't reach "localhost" — it resolves to the device
// itself, not your dev machine. Override with EXPO_PUBLIC_API_URL (e.g. your machine's LAN IP)
// when testing on a device; the Android emulator specifically wants 10.0.2.2 instead of localhost.
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000'

export const api = axios.create({ baseURL: API_URL })

api.interceptors.request.use(config => {
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  res => res,
  error => {
    const isAuthEndpoint = error.config?.url?.startsWith('/api/auth/')
    if (error.response?.status === 401 && !isAuthEndpoint) {
      useAuthStore.getState().clearAuth()
      router.replace('/login')
    }
    return Promise.reject(error)
  }
)

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ user: unknown; token: string }>('/api/auth/login', { email, password }),
  register: (data: { email: string; password: string; name: string; language: string }) =>
    api.post<{ user: unknown; token: string }>('/api/auth/register', data),
  me: () => api.get('/api/auth/me'),
}

// Profile
export const profileApi = {
  get: () => api.get('/api/profile'),
  update: (data: unknown) => api.put('/api/profile', data),
  uploadResume: (resumeText: string) => api.post('/api/profile/resume', { resumeText }),
  importFromUrl: (url: string) => api.post('/api/profile/import-url', { url }),
}

// Jobs
export const jobsApi = {
  list: () => api.get('/api/jobs'),
  get: (id: string) => api.get(`/api/jobs/${id}`),
  create: (data: unknown) => api.post('/api/jobs', data),
  delete: (id: string) => api.delete(`/api/jobs/${id}`),
  generateQuestions: (id: string, count = 30) =>
    api.post(`/api/jobs/${id}/generate-questions`, { count }),
}

// Quiz
export const quizApi = {
  getQuestions: (params: Record<string, string>) =>
    api.get('/api/quiz/questions', { params }),
  getQuestion: (id: string) => api.get(`/api/quiz/questions/${id}`),
  startSession: (data: unknown) => api.post('/api/quiz/sessions', data),
  submitAnswer: (sessionId: string, data: unknown) =>
    api.post(`/api/quiz/sessions/${sessionId}/answer`, data),
}

// Interviews
export const interviewApi = {
  list: () => api.get('/api/interviews'),
  get: (id: string) => api.get(`/api/interviews/${id}`),
  create: (data: unknown) => api.post('/api/interviews', data),
  next: (id: string) => api.post(`/api/interviews/${id}/next`),
  respond: (id: string, text: string) => api.post(`/api/interviews/${id}/respond`, { text }),
  complete: (id: string) => api.post(`/api/interviews/${id}/complete`),
}
