'use client'

import { useEffect, useState } from 'react'
import type { AgentResult } from '@/lib/types'

const STORAGE_KEY = 'jobagent:profile'

type Form = {
  rolesText: string
  locationsText: string
  basedIn: string
  remoteOnly: boolean
  openToRelocation: boolean
  cv: string
}

const DEFAULT_FORM: Form = {
  rolesText: 'Full Stack Engineer, Software Engineer, Backend Engineer',
  locationsText: '',
  basedIn: 'Nigeria',
  remoteOnly: true,
  openToRelocation: true,
  cv: '',
}

const splitList = (s: string) =>
  s.split(',').map(x => x.trim()).filter(Boolean)

export default function Home() {
  const [form, setForm] = useState<Form>(DEFAULT_FORM)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AgentResult | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) setForm({ ...DEFAULT_FORM, ...JSON.parse(saved) })
    } catch {}
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(form))
  }, [form, loaded])

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm(f => ({ ...f, [key]: value }))

  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)

    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roles: splitList(form.rolesText),
          remoteOnly: form.remoteOnly,
          locations: splitList(form.locationsText),
          basedIn: form.basedIn,
          openToRelocation: form.openToRelocation,
          cv: form.cv,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Something went wrong')
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const input =
    'w-full border border-black/15 rounded-lg px-3 py-2.5 text-sm bg-white ' +
    'focus:outline-none focus:border-black/40'

  return (
    <main className="min-h-screen bg-white text-black">
      <header className="border-b border-black/10 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-baseline justify-between">
          <span className="font-semibold tracking-tight">Job Agent</span>
          <span className="text-xs text-black/40">Reads postings and scores them against your CV</span>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-10 grid gap-10 lg:grid-cols-[360px_1fr]">
        {/* Profile */}
        <form onSubmit={run} className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-black/50 mb-1.5">Target roles</label>
            <input className={input} value={form.rolesText}
              onChange={e => set('rolesText', e.target.value)}
              placeholder="Full Stack Engineer, Backend Engineer" required />
            <p className="text-[11px] text-black/35 mt-1">Comma separated</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-black/50 mb-1.5">Based in</label>
              <input className={input} value={form.basedIn}
                onChange={e => set('basedIn', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-black/50 mb-1.5">Locations (optional)</label>
              <input className={input} value={form.locationsText}
                onChange={e => set('locationsText', e.target.value)}
                placeholder="Berlin, London" />
            </div>
          </div>

          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.remoteOnly}
                onChange={e => set('remoteOnly', e.target.checked)} />
              Remote only
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.openToRelocation}
                onChange={e => set('openToRelocation', e.target.checked)} />
              Open to relocation
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-black/50 mb-1.5">Your CV (plain text)</label>
            <textarea className={`${input} h-72 font-mono text-xs leading-relaxed`}
              value={form.cv} onChange={e => set('cv', e.target.value)}
              placeholder="Paste your CV here" required />
            <p className="text-[11px] text-black/35 mt-1">
              Emails, links and phone numbers are removed before it is sent to the model.
            </p>
          </div>

          <button type="submit" disabled={loading}
            className="w-full bg-black text-white rounded-lg py-3 text-sm font-semibold
              hover:opacity-80 transition-opacity disabled:opacity-40">
            {loading ? 'Agent is working…' : 'Find matches'}
          </button>
        </form>

        {/* Results */}
        <section>
          {loading && (
            <div className="py-24 text-center">
              <div className="w-6 h-6 border-2 border-black/10 border-t-black rounded-full animate-spin mx-auto mb-4" />
              <p className="text-sm text-black/50">Searching, reading postings and scoring them.</p>
              <p className="text-xs text-black/30 mt-1">This takes 30 to 90 seconds.</p>
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          {result && (
            <div>
              <p className="text-xs text-black/40 mb-6 font-mono">
                {result.scanned} jobs scanned · {result.steps} agent steps · {result.model}
              </p>

              {result.matches.length === 0 && (
                <p className="text-sm text-black/50">
                  No strong matches in the current company list. Add more boards in
                  src/lib/boards.ts and run again.
                </p>
              )}

              <div className="divide-y divide-black/[0.07]">
                {result.matches.map(m => (
                  <article key={m.job.id} className="py-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs text-black/40">
                          {m.job.company} · {m.job.location}
                        </p>
                        <h2 className="text-base font-semibold mt-0.5">{m.job.title}</h2>
                      </div>
                      <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full border
                        ${m.score >= 75
                          ? 'bg-black text-white border-black'
                          : 'text-black/60 border-black/20'}`}>
                        {m.score}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-1 text-[13px] text-black/70">
                      {m.reasons.map((r, i) => <li key={i}>+ {r}</li>)}
                    </ul>
                    {m.concerns.length > 0 && (
                      <ul className="mt-2 space-y-1 text-[13px] text-black/45">
                        {m.concerns.map((c, i) => <li key={i}>– {c}</li>)}
                      </ul>
                    )}

                    <a href={m.job.url} target="_blank" rel="noopener noreferrer"
                      className="inline-block mt-4 text-[13px] font-medium underline underline-offset-4">
                      View posting →
                    </a>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}