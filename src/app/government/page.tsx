import type { Metadata } from 'next'
import { HydrateQueries } from '@/components/QueryProvider'
import { prefetchGovernmentPage } from '@/lib/queries/prefetch'
import { GovernmentPage } from '@/views/GovernmentPage'

/** Rebuilt in the background at most every 5 minutes; visitors get the cached page. */
export const revalidate = 300

export const metadata: Metadata = {
  title: 'הממשלה',
  description: 'מבנה הממשלה, שרים ומשרדים — דשבורד ממשלה של מצב האומה.',
  alternates: { canonical: '/government' },
}

export default async function Page() {
  const queries = await prefetchGovernmentPage()
  return (
    <HydrateQueries queries={queries}>
      <GovernmentPage />
    </HydrateQueries>
  )
}
