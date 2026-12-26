import type { Metadata } from 'next'
import { HydrateQueries } from '@/components/QueryProvider'
import { prefetchKnessetPage } from '@/lib/queries/prefetch'
import { KnessetPage } from '@/views/KnessetPage'

/** Rebuilt in the background at most every 5 minutes; visitors get the cached page. */
export const revalidate = 300

export const metadata: Metadata = {
  title: 'הכנסת',
  description:
    'המיצייקל של הכנסת — סיעות, חברי כנסת ופריסת קואליציה מול אופוזיציה.',
  alternates: { canonical: '/knesset' },
}

export default async function Page() {
  const queries = await prefetchKnessetPage()
  return (
    <HydrateQueries queries={queries}>
      <KnessetPage />
    </HydrateQueries>
  )
}
