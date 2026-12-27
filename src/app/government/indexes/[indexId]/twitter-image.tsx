import { indexOgImage, OG_SIZE } from '@/server/indexOgImage'

export const alt = 'המדד, הנתון האחרון והגרף לאורך השנים'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ indexId: string }> }) {
  return indexOgImage((await params).indexId)
}
