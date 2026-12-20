import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/seo/JsonLd'
import { createServerSupabaseClient } from '@/lib/supabaseServer'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { GovernmentOfficePage } from '@/views/GovernmentOfficePage'

type Props = {
  params: Promise<{ officeId: string }>
}

function parseOfficeId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

async function loadOfficeName(officeId: number): Promise<string | null> {
  const client = createServerSupabaseClient()
  if (!client) return null
  const { data } = await client
    .from('offices')
    .select('name, knesset_category_name')
    .eq('id', officeId)
    .maybeSingle()
  if (!data) return null
  return data.knesset_category_name?.trim() || data.name?.trim() || null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { officeId: raw } = await params
  const officeId = parseOfficeId(raw)
  const name = officeId ? await loadOfficeName(officeId) : null
  const title = name ?? 'משרד'
  const description = name
    ? `${name}: שרים, סגני שרים ותקציב בממשלת ישראל.`
    : 'עמוד משרד בממשלת ישראל.'

  return {
    title,
    description,
    alternates: { canonical: officeId ? `/government/${officeId}` : '/government' },
  }
}

export default async function Page({ params }: Props) {
  const { officeId: raw } = await params
  const officeId = parseOfficeId(raw)
  if (officeId == null) notFound()

  const name = await loadOfficeName(officeId)
  const siteUrl = getSiteUrl()

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: name ?? 'משרד',
          url: `${siteUrl}/government/${officeId}`,
          inLanguage: 'he',
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'הממשלה', item: `${siteUrl}/government` },
              {
                '@type': 'ListItem',
                position: 2,
                name: name ?? 'משרד',
                item: `${siteUrl}/government/${officeId}`,
              },
            ],
          },
        }}
      />
      <GovernmentOfficePage officeId={officeId} />
    </>
  )
}
