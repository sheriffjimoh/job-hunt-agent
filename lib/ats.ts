import type { Board, Job, JobFilter } from './types'

type GhJob = {
  id: number
  title: string
  absolute_url: string
  location?: { name?: string }
  updated_at?: string
}

type LeverJob = {
  id: string
  text: string
  hostedUrl: string
  createdAt?: number
  descriptionPlain?: string
  workplaceType?: string
  categories?: { location?: string }
}

type AshbyJob = {
  id: string
  title: string
  jobUrl: string
  location?: string
  isRemote?: boolean
  isListed?: boolean
  publishedAt?: string
  descriptionPlain?: string
}

const TIMEOUT_MS = 8000
const MAX_DESCRIPTION = 4000

// One bad board must never break the whole search, so failures return null.
async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 900 }, // cache 15 min so repeat runs don't hammer boards
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

const mentionsRemote = (text: string) => /\bremote\b/i.test(text)
const clip = (text?: string) => (text ? text.slice(0, MAX_DESCRIPTION) : null)

async function fromGreenhouse(b: Board): Promise<Job[]> {
  const data = await getJson<{ jobs?: GhJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${b.slug}/jobs`
  )
  return (data?.jobs ?? []).map((j): Job => {
    const location = j.location?.name ?? 'Not specified'
    return {
      id: `gh-${b.slug}-${j.id}`,
      ats: 'greenhouse',
      company: b.company,
      title: j.title,
      location,
      remote: mentionsRemote(location),
      url: j.absolute_url,
      description: null, // fetched later, only for shortlisted jobs
      postedAt: j.updated_at ?? null,
      slug: b.slug,
      externalId: String(j.id)
    }
  })
}

async function fromLever(b: Board): Promise<Job[]> {
  const data = await getJson<LeverJob[]>(
    `https://api.lever.co/v0/postings/${b.slug}?mode=json`
  )
  if (!Array.isArray(data)) return []
  return data.map((j): Job => {
    const location = j.categories?.location ?? 'Not specified'
    return {
      id: `lv-${b.slug}-${j.id}`,
      ats: 'lever',
      company: b.company,
      title: j.text,
      location,
      remote: j.workplaceType === 'remote' || mentionsRemote(location),
      url: j.hostedUrl,
      description: clip(j.descriptionPlain),
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
      slug: b.slug,
      externalId: String(j.id),
    }
  })
}

async function fromAshby(b: Board): Promise<Job[]> {
  const data = await getJson<{ jobs?: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${b.slug}`
  )
  return (data?.jobs ?? [])
    .filter(j => j.isListed !== false)
    .map((j): Job => {
      const location = j.location ?? 'Not specified'
      return {
        id: `ab-${b.slug}-${j.id}`,
        ats: 'ashby',
        company: b.company,
        title: j.title,
        location,
        remote: Boolean(j.isRemote) || mentionsRemote(location),
        url: j.jobUrl,
        description: clip(j.descriptionPlain),
        postedAt: j.publishedAt ?? null,
        slug: b.slug,
        externalId: String(j.id),
      }
    })
}

export function fetchBoard(b: Board): Promise<Job[]> {
  switch (b.ats) {
    case 'greenhouse': return fromGreenhouse(b)
    case 'lever':      return fromLever(b)
    case 'ashby':      return fromAshby(b)
  }
}

export async function fetchAllJobs(boards: Board[]): Promise<Job[]> {
  const results = await Promise.all(boards.map(fetchBoard))
  return results.flat()
}

export function filterJobs(jobs: Job[], f: JobFilter): Job[] {
  const keywords  = f.titleKeywords.map(k => k.toLowerCase())
  const locations = (f.locations ?? []).map(l => l.toLowerCase())

  return jobs.filter(job => {
    const title = job.title.toLowerCase()
    if (keywords.length && !keywords.some(k => title.includes(k))) return false
    if (f.remoteOnly && !job.remote) return false
    if (locations.length && !locations.some(l => job.location.toLowerCase().includes(l))) return false
    return true
  })
}





function htmlToText(html: string): string {
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function fetchDescription(job: Job): Promise<string | null> {
  if (job.description) return job.description
  if (job.ats !== 'greenhouse') return null

  const data = await getJson<{ content?: string }>(
    `https://boards-api.greenhouse.io/v1/boards/${job.slug}/jobs/${job.externalId}`
  )
  return data?.content ? clip(htmlToText(data.content)) : null
}