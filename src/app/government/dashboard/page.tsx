import type { Metadata } from 'next'
import { Suspense } from 'react'
import { JsonLd } from '@/components/seo/JsonLd'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { HydrateQueries } from '@/components/QueryProvider'
import { prefetchDashboardPage } from '@/lib/queries/prefetch'
import { GovernmentDashboardPage } from '@/views/GovernmentDashboardPage'

/** Rebuilt in the background at most every 5 minutes; visitors get the cached page. */
export const revalidate = 300

export const metadata: Metadata = {
  title: 'מדדי הממשלה',
  description:
    'מדדי ביצוע, מדיניות ותקציב של משרדי הממשלה לאורך השנים, ומה השתנה בתקופת כל שר.',
  alternates: { canonical: '/government/dashboard' },
}

export default async function Page() {
  const siteUrl = getSiteUrl()
  const queries = await prefetchDashboardPage()

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'מדדי הממשלה',
          description:
            'מדדי ביצוע, מדיניות ותקציב של משרדי הממשלה לאורך השנים, ומה השתנה בתקופת כל שר.',
          url: `${siteUrl}/government/dashboard`,
          inLanguage: 'he',
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'מצב האומה',
                item: siteUrl,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'הממשלה',
                item: `${siteUrl}/government`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: 'מדדי הממשלה',
                item: `${siteUrl}/government/dashboard`,
              },
            ],
          },
        }}
      />
      <HydrateQueries queries={queries}>
        <Suspense fallback={null}>
          <GovernmentDashboardPage />
        </Suspense>
      </HydrateQueries>
    </>
  )
}
