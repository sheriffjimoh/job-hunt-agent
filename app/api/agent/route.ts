import { NextResponse } from 'next/server'
import { z } from 'zod'
import { runAgent } from '@/lib/agent'

export const maxDuration = 60

const ProfileSchema = z.object({
  roles: z.array(z.string().min(1)).min(1).max(8),
  remoteOnly: z.boolean(),
  locations: z.array(z.string()).max(8),
  basedIn: z.string().max(80),
  openToRelocation: z.boolean(),
  cv: z.string().min(200, 'CV looks too short').max(20000, 'CV is too long'),
})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = ProfileSchema.safeParse(body)

  if (!parsed.success) {
    const message = parsed.error.issues
      .map(i => `${i.path.join('.')}: ${i.message}`)
      .join('; ')
    return NextResponse.json({ error: `Check your inputs: ${message}` }, { status: 400 })
  }

  try {
    const result = await runAgent(parsed.data)
    return NextResponse.json(result)
  } catch (err) {
    console.error('[api/agent]', err)
    return NextResponse.json(
      { error: 'The agent could not finish. Try again in a minute.' },
      { status: 500 }
    )
  }
}