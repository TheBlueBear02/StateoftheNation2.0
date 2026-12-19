import type { Metadata } from 'next'
import { HomePage } from '@/components/home/HomePage'
import { faqJsonLd } from '@/lib/homeFaq'
import { JsonLd } from '@/components/seo/JsonLd'
import { getSiteUrl } from '@/lib/runtimeEnv'

export const metadata: Metadata = {
  title: {
    absolute: 'מצב האומה | State of the Nation IL',
  },
  description:
    'הבית של המידע הפוליטי בישראל — כנסת, ממשלה, בחירות 2026 וסקרי מנדטים.',
  alternates: { canonical: '/' },
}

export default function Page() {
  const siteUrl = getSiteUrl()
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
              'הבית של המידע הפוליטי בישראל — כנסת, ממשלה, בחירות 2026 וסקרי מנדטים.',
            publisher: {
              '@type': 'Organization',
              name: 'מצב האומה',
              url: siteUrl,
            },
          },
          faqJsonLd(),
        ]}
      />
      <HomePage />
    </>
  )
}
