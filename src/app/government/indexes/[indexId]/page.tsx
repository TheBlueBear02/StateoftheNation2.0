import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { HydrateQueries } from '@/components/QueryProvider'
import { JsonLd } from '@/components/seo/JsonLd'
import { sourceName } from '@/components/share/shareCardModel'
import { siteSeries } from '@/components/share/siteSeries'
import { indexDescription, indexPageHref, parseIndexId } from '@/lib/indexPageMeta'
import { fetchIndexPage } from '@/lib/queries/indexPage'
import { prefetchTerms } from '@/lib/queries/prefetch'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { IndexPage } from '@/views/IndexPage'

/** Rebuilt in the background at most every 5 minutes; visitors get the cached page. */
export const revalidate = 300

/** No index is built ahead; each is built on its first visit, then cached like the rest. */
export function generateStaticParams(): { indexId: string }[] {
  return []
}

type Props = { params: Promise<{ indexId: string }> }

/** Cached per request: metadata and the page both need it. */
const loadIndex = cache(async (raw: string) => {
  const id = parseIndexId(raw)
  return id == null ? null : fetchIndexPage(id)
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadIndex((await params).indexId)
  if (!data) return { title: 'המדד לא נמצא', robots: { index: false } }
  const title = `${data.index.name}: הנתון האחרון והשינוי לאורך השנים`
  const description = indexDescription(siteSeries(data.office, data.index))
  const path = indexPageHref(data.index.id)
  // The image comes from opengraph-image.tsx and twitter-image.tsx beside this file.
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'article',
      locale: 'he_IL',
      siteName: 'מצב האומה',
      title: `${data.index.name} | מצב האומה`,
      description,
      url: path,
    },
    twitter: { card: 'summary_large_image', title: `${data.index.name} | מצב האומה`, description },
  }
}

export default async function Page({ params }: Props) {
  const [data, queries] = await Promise.all([loadIndex((await params).indexId), prefetchTerms()])
  if (!data) notFound()

  const siteUrl = getSiteUrl()
  const url = `${siteUrl}${indexPageHref(data.index.id)}`
  const series = siteSeries(data.office, data.index)
  const source = sourceName(series.source)
  const crumb = (position: number, name: string, item: string) => ({ '@type': 'ListItem', position, name, item })

  return (
    <>
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: data.index.name,
            description: indexDescription(series),
            url,
            inLanguage: 'he',
            breadcrumb: {
              '@type': 'BreadcrumbList',
              itemListElement: [
                crumb(1, 'הממשלה', `${siteUrl}/government`),
                crumb(2, 'מדדי הממשלה', `${siteUrl}/government/dashboard`),
                crumb(3, data.index.name, url),
              ],
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Dataset',
            name: data.index.name,
            description: `${series.title}. ${indexDescription(series)}`,
            url,
            inLanguage: 'he',
            spatialCoverage: 'ישראל',
            temporalCoverage: `${data.index.points[0]!.recordedAt.slice(0, 10)}/${data.index.points.at(-1)!.recordedAt.slice(0, 10)}`,
            ...(source ? { creator: { '@type': 'Organization', name: source } } : {}),
            ...(series.source?.startsWith('http') ? { isBasedOn: series.source } : {}),
          },
        ]}
      />
      <HydrateQueries queries={queries}>
        <IndexPage data={data} shareUrl={url} />
      </HydrateQueries>
    </>
  )
}
