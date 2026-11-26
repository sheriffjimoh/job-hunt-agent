export type Ats = 'greenhouse' | 'lever' | 'ashby'

export type Board = {
  ats: Ats
  slug: string
  company: string
}

export type Job = {
  id: string
  ats: Ats
  slug: string          // board slug, needed to fetch details later
  externalId: string    // the ATS's own job id
  company: string
  title: string
  location: string
  remote: boolean
  url: string
  description: string | null
  postedAt: string | null
}

export type JobFilter = {
  titleKeywords: string[]
  remoteOnly?: boolean
  locations?: string[]
}

export type Profile = {
  roles: string[]
  remoteOnly: boolean
  locations: string[]
  basedIn: string
  openToRelocation: boolean
  cv: string
}

export type Match = {
  job: Job
  score: number
  reasons: string[]
  concerns: string[]
}

export type AgentResult = {
  matches: Match[]
  scanned: number
  steps: number
  model: string
}