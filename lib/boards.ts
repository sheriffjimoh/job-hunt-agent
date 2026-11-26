import type { Board } from './types'

// Starter list. Only slugs that appeared in the public docs I checked.
// To add a company, open its careers page: if the URL is
// jobs.lever.co/acme, then the slug is "acme".
export const BOARDS: Board[] = [
  { ats: 'greenhouse', slug: 'gitlab',    company: 'GitLab'    },
  { ats: 'greenhouse', slug: 'robinhood', company: 'Robinhood' },
  { ats: 'greenhouse', slug: 'stripe',    company: 'Stripe'    },
  { ats: 'lever',      slug: 'palantir',  company: 'Palantir'  },
  { ats: 'ashby',      slug: 'Ashby',     company: 'Ashby'     },
]