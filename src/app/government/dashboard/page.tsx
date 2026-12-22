import type { Metadata } from 'next'
import { Suspense } from 'react'
import { JsonLd } from '@/components/seo/JsonLd'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { GovernmentDashboardPage } from '@/views/GovernmentDashboardPage'

export const metadata: Metadata = {
  title: 'מדדי הממשלה',
  description:
    'מדדי ביצוע, מדיניות ותקציב של משרדי הממשלה לאורך השנים, ומה השתנה בתקופת כל שר.',
  alternates: { canonical: '/government/dashboard' },
}

export default function Page() {
  const siteUrl = getSiteUrl()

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
      <Suspense fallback={null}>
        <GovernmentDashboardPage />
      </Suspense>
    </>
  )
}
