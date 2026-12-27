import type { Metadata } from 'next'
import { HomePage } from '@/components/home/HomePage'
import { faqJsonLd } from '@/lib/homeFaq'
import { JsonLd } from '@/components/seo/JsonLd'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { HydrateQueries } from '@/components/QueryProvider'
import { prefetchHomePage } from '@/lib/queries/prefetch'

/** Rebuilt in the background at most every 5 minutes; visitors get the cached page. */
export const revalidate = 300

export const metadata: Metadata = {
  title: {
    absolute: 'מצב האומה | State of the Nation IL',
  },
  description:
    'הבית של המידע הפוליטי בישראל: כל הנתונים על מצב המדינה במקום אחד: תפקוד חברי הכנסת ושרי הממשלה, מדדי משרדי ממשלה, סיכומי ישיבות בוועדות הכנסת ועוד.',
  alternates: { canonical: '/' },
}

export default async function Page() {
  const siteUrl = getSiteUrl()
  const queries = await prefetchHomePage()
  return (
    <>
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'מצב האומה | State of the Nation IL',
            url: siteUrl,
            inLanguage: 'he',
            description:
              'הבית של המידע הפוליטי בישראל: כל הנתונים על מצב המדינה במקום אחד: תפקוד חברי הכנסת ושרי הממשלה, מדדי משרדי ממשלה, סיכומי ישיבות בוועדות הכנסת ועוד.',
            publisher: {
              '@type': 'Organization',
              name: 'מצב האומה',
              url: siteUrl,
            },
          },
          faqJsonLd(),
        ]}
      />
      <HydrateQueries queries={queries}>
        <HomePage />
      </HydrateQueries>
    </>
  )
}
