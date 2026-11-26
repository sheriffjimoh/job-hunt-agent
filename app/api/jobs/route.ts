import { NextResponse } from 'next/server'
import { BOARDS } from '@/lib/boards'
import { fetchAllJobs, filterJobs } from '@/lib/ats'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)

  const titleKeywords = (searchParams.get('q') ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
  const remoteOnly = searchParams.get('remote') === 'true'

  const all     = await fetchAllJobs(BOARDS)
  const matches = filterJobs(all, { titleKeywords, remoteOnly })

  return NextResponse.json({
    boards:  BOARDS.length,
    scanned: all.length,
    matched: matches.length,
    jobs:    matches.slice(0, 20),
  })
}