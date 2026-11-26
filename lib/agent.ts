import { generateText, tool, isStepCount } from 'ai'
import { google } from '@ai-sdk/google'
import { z } from 'zod'
import { BOARDS } from './boards'
import { fetchAllJobs, fetchDescription, filterJobs } from './ats'
import type { AgentResult, Job, Match, Profile } from './types'

// Tried in order. If one is overloaded, the whole run restarts on the next.
const MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite']
const MAX_STEPS = 14
const MAX_SEARCH_RESULTS = 30

// The model doesn't need contact details to judge fit, so don't send them.
export function redactContacts(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/https?:\/\/\S+/g, '[link]')
    .replace(/\+?\d[\d\s().-]{8,}\d/g, '[phone]')
}

const compact = (j: Job) => ({
  id: j.id,
  company: j.company,
  title: j.title,
  location: j.location,
  remote: j.remote,
})

const INSTRUCTIONS = `You are a job-matching agent. Find the best open roles for ONE candidate.

Process:
1. Call searchJobs several times with different title keywords. Include spelling variants
   (e.g. "full stack", "full-stack", "fullstack") and close role names.
2. From the results, choose up to 10 promising jobs and call getJobDetails for each
   BEFORE judging it.
3. Judge each job against the CV: required skills, seniority, and location or remote eligibility.
   Be strict. Only recommend roles the candidate could realistically get.
4. Call submitShortlist exactly once with at most 8 jobs, best first.

Rules:
- Use only job ids returned by the tools. Never invent details.
- Remote roles are often limited to certain countries. Read the posting for restrictions and
  compare with where the candidate is based. Put any restriction in "concerns".
- Cite specific CV evidence in "reasons". Put gaps and mismatches in "concerns".
- If nothing fits, submit an empty shortlist.`

function buildPrompt(p: Profile): string {
  return [
    `Target roles: ${p.roles.join(', ')}`,
    `Remote only: ${p.remoteOnly ? 'yes' : 'no'}`,
    p.locations.length ? `Acceptable locations: ${p.locations.join(', ')}` : null,
    `Candidate is based in: ${p.basedIn || 'not specified'}`,
    `Open to relocation: ${p.openToRelocation ? 'yes' : 'no'}`,
    '',
    'CV:',
    redactContacts(p.cv),
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}

type ShortlistEntry = {
  jobId: string
  score: number
  reasons: string[]
  concerns: string[]
}

async function runOnce(profile: Profile, pool: Job[], modelName: string): Promise<AgentResult> {
  const byId = new Map(pool.map(j => [j.id, j]))
  const detailCache = new Map<string, string>()
  const state: { shortlist: ShortlistEntry[] | null } = { shortlist: null }

  const tools = {
    searchJobs: tool({
      description:
        'Search the job pool by title keywords. Returns compact results without descriptions.',
      inputSchema: z.object({
        titleKeywords: z
          .array(z.string())
          .describe('A job matches if its title contains ANY of these words or phrases'),
        remoteOnly: z.boolean().optional().describe('Only return remote jobs'),
      }),
      execute: async ({ titleKeywords, remoteOnly }) => {
        const matches = filterJobs(pool, {
          titleKeywords,
          remoteOnly: remoteOnly ?? profile.remoteOnly,
        })
        return {
          totalMatches: matches.length,
          jobs: matches.slice(0, MAX_SEARCH_RESULTS).map(compact),
        }
      },
    }),

    getJobDetails: tool({
      description: 'Get the full description of one job by id. Call before judging a job.',
      inputSchema: z.object({ jobId: z.string() }),
      execute: async ({ jobId }) => {
        const job = byId.get(jobId)
        if (!job) return { error: 'Unknown jobId. Use an id returned by searchJobs.' }

        let description = detailCache.get(jobId)
        if (!description) {
          description = (await fetchDescription(job)) ?? 'No description available.'
          detailCache.set(jobId, description)
        }
        return { ...compact(job), url: job.url, description }
      },
    }),

    submitShortlist: tool({
      description: 'Submit the final ranked shortlist. Call exactly once when finished.',
      inputSchema: z.object({
        matches: z
          .array(
            z.object({
              jobId: z.string(),
              score: z.number().describe('Fit score from 0 to 100'),
              reasons: z.array(z.string()).describe('Why it fits, citing the CV'),
              concerns: z
                .array(z.string())
                .describe('Gaps, seniority mismatch, location or visa restrictions'),
            })
          )
          .max(8),
      }),
      execute: async ({ matches }) => {
        state.shortlist = matches
        return { received: matches.length }
      },
    }),
  }

  const result = await generateText({
    model: google(modelName),
    instructions: INSTRUCTIONS,
    prompt: buildPrompt(profile),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
  })

  // Watch the loop in your terminal. This is the agent deciding what to do next.
  result.steps.forEach((step, i) => {
    const calls = step.toolCalls.map(c => c.toolName).join(', ')
    console.log(`[agent] step ${i + 1}: ${calls || 'final answer'}`)
  })

  if (!state.shortlist) throw new Error('Agent finished without submitting a shortlist')

  // Drop any job id the model made up
  const matches: Match[] = state.shortlist
    .filter(m => byId.has(m.jobId))
    .map(m => ({
      job: { ...byId.get(m.jobId)!, description: null },
      score: Math.max(0, Math.min(100, Math.round(m.score))),
      reasons: m.reasons,
      concerns: m.concerns,
    }))
    .sort((a, b) => b.score - a.score)

  return { matches, scanned: pool.length, steps: result.steps.length, model: modelName }
}

export async function runAgent(profile: Profile): Promise<AgentResult> {
  const pool = await fetchAllJobs(BOARDS)
  if (pool.length === 0) throw new Error('No jobs could be fetched from the configured boards')

  let lastError: unknown
  for (const modelName of MODELS) {
    try {
      return await runOnce(profile, pool, modelName)
    } catch (err) {
      lastError = err
      console.error(`[agent] ${modelName} failed:`, err instanceof Error ? err.message : err)
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Agent failed')
}