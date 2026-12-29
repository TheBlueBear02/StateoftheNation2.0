import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ShareCard } from '@/components/share/ShareCard'
import { PortraitShareCard } from '@/components/share/PortraitShareCard'
import { PORTRAIT_CARD_SIZE, toPortraitCard } from '@/components/share/portraitCardModel'
import { SHARE_CARD_SIZE, buildShareCardModel } from '@/components/share/shareCardModel'
import { siteSeries } from '@/components/share/siteSeries'
import { buildEraEndsCardModel, buildErasCardModel, eraSummaries } from '@/components/share/shareErasModel'
import { fetchOfficeDashboardData } from '@/lib/queries/officeDashboard'

/**
 * Bare share card at its exact pixel size, for the social-post renderer (Playwright screenshots
 * `[data-share-card]` once it carries `data-ready`). Not linked from the site and not indexed.
 *
 *   /share/render/chart?index=42            whole series, the office's ministers
 *   /share/render/chart?index=42&from=2016  from 2016 on
 *   /share/render/chart?index=42&eras=pm    prime ministers under the chart
 *   /share/render/chart?index=42&format=portrait  4:5, for Instagram and Facebook
 *   /share/render/eras?index=42             average per minister (the eras comparison post)
 *   /share/render/era_ends?index=42         value at the end of each minister's term
 */
export const metadata: Metadata = {
  title: 'כרטיס שיתוף',
  robots: { index: false, follow: false },
}

type PageProps = {
  params: Promise<{ template: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function ShareRenderPage({ params, searchParams }: PageProps) {
  const { template } = await params
  if (template !== 'chart' && template !== 'eras' && template !== 'era_ends') notFound()
  const query = await searchParams
  const indexId = Number(one(query.index))
  if (!Number.isInteger(indexId)) notFound()

  const { offices, primeMinisterHistory } = await fetchOfficeDashboardData()
  const office = offices.find((o) => [...o.indexes, ...o.kpis, ...o.policies].some((i) => i.id === indexId))
  const index = office && [...office.indexes, ...office.kpis, ...office.policies].find((i) => i.id === indexId)
  if (!office || !index || index.points.length === 0) notFound()

  const series = siteSeries(office, index)
  const fromYear = Number(one(query.from))
  const start = Number.isInteger(fromYear)
    ? Math.max(0, series.labels.findIndex((l) => Number(/(\d{4})\s*$/.exec(l)?.[1]) >= fromYear))
    : 0
  const eras = one(query.eras) === 'pm' ? primeMinisterHistory : office.ministerHistory
  const model =
    template === 'eras'
      ? buildErasCardModel(series, eras, eraSummaries(series, eras))
      : template === 'era_ends'
        ? buildEraEndsCardModel(series, eras, eraSummaries(series, eras))
        : buildShareCardModel(series, eras, { start })

  const portrait = one(query.format) === 'portrait'
  const size = portrait ? PORTRAIT_CARD_SIZE : SHARE_CARD_SIZE

  return (
    <main
      data-share-card={template}
      data-ready="true"
      style={{ width: size.width, height: size.height, margin: 0, overflow: 'hidden' }}
    >
      {portrait ? <PortraitShareCard model={toPortraitCard(model)} /> : <ShareCard model={model} />}
    </main>
  )
}
