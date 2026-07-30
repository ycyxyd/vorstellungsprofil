import axios from 'axios'
import * as cheerio from 'cheerio'
import { getAIProvider } from './ai'

const USER_AGENT = process.env.SCRAPER_USER_AGENT || 'InterviewAce/1.0'

export async function scrapeUrl(url: string): Promise<string> {
  try {
    const response = await axios.get(url, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 15000,
    })
    const $ = cheerio.load(response.data)
    $('script, style, nav, footer, header, .cookie-banner, [aria-hidden="true"]').remove()
    const text = $('body').text().replace(/\s+/g, ' ').trim()
    return text.slice(0, 10000)
  } catch (error) {
    throw new Error(`Failed to scrape URL: ${url}`)
  }
}

export async function extractCompanyInfo(url: string, language = 'en'): Promise<{
  name: string
  description: string
  culture: string
  size: string
  industry: string
}> {
  const rawText = await scrapeUrl(url)
  const ai = getAIProvider()

  const langMap: Record<string, string> = {
    en: 'Respond in English.',
    de: 'Antworte auf Deutsch.',
    zh: '请用中文回答。',
  }

  const response = await ai.complete({
    messages: [{
      role: 'user',
      content: `Extract company information from this website text.

TEXT: ${rawText.slice(0, 5000)}

Return JSON with:
{
  "name": "company name",
  "description": "2-3 sentence company description",
  "culture": "company culture and values",
  "size": "company size estimate",
  "industry": "main industry/sector"
}

${langMap[language] || ''}
Return ONLY the JSON.`,
    }],
    temperature: 0.2,
  })

  try {
    return JSON.parse(response.replace(/```json\n?|\n?```/g, '').trim())
  } catch {
    return { name: '', description: rawText.slice(0, 300), culture: '', size: '', industry: '' }
  }
}

export async function extractProfileFromSocialUrl(url: string, language = 'en'): Promise<{
  name: string
  summary: string
  skills: string[]
  experience: string
  education: string
}> {
  const rawText = await scrapeUrl(url)
  const ai = getAIProvider()

  const response = await ai.complete({
    messages: [{
      role: 'user',
      content: `Extract professional profile information from this social media page.

PAGE TEXT: ${rawText.slice(0, 6000)}

Return JSON:
{
  "name": "full name",
  "summary": "professional summary",
  "skills": ["skill1", "skill2", ...],
  "experience": "work experience summary",
  "education": "education summary"
}

Return ONLY the JSON.`,
    }],
    temperature: 0.2,
  })

  try {
    return JSON.parse(response.replace(/```json\n?|\n?```/g, '').trim())
  } catch {
    return { name: '', summary: rawText.slice(0, 300), skills: [], experience: '', education: '' }
  }
}
