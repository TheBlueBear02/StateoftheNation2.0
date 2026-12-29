'use client'

import { useEffect, useRef, useState } from 'react'
import type { ShareCardModel } from '@/components/share/shareCardModel'
import { cardForPlatform, PostCard, postCardSize } from '@/components/share/useShareChartImage'
import type { SocialPlatform } from '@/lib/socialRedFlags'
import type { CommitteeCardModel } from '@/components/share/committeeCardModel'

const CARD_W = 1200
const CARD_H = 675

/**
 * Preview of a draft's share card, scaled to the panel: the card stored with the draft (the same
 * numbers as its text), or for older drafts a live one from the site's render page.
 */
export function CardPreview({ visual, platform }: { visual: Record<string, unknown>; platform: SocialPlatform }) {
  const box = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const stored = visual.card as ShareCardModel | CommitteeCardModel | undefined
  const index = Number(visual.index)
  const template = visual.template === 'eras' || visual.template === 'era_ends' ? visual.template : 'chart'
  if (!['chart', 'eras', 'era_ends', 'committee'].includes(String(visual.template)) || (!stored && !Number.isInteger(index))) return null
  const params = new URLSearchParams({ index: String(index) })
  if (typeof visual.from === 'number') params.set('from', String(visual.from))
  const src = `/share/render/${template}?${params}`
  const model = stored ? cardForPlatform(stored, platform) : null
  const size = model ? postCardSize(model) : { width: CARD_W, height: CARD_H }
  const scale = width / size.width

  return (
    <div ref={box} className={size.height > size.width ? 'sc-card sc-card--portrait' : 'sc-card'} style={{ height: width ? size.height * scale : undefined }}>
      {width && model ? (
        <div
          aria-hidden="true"
          style={{ position: 'absolute', top: 0, left: 0, width: size.width, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        >
          <PostCard model={model} />
        </div>
      ) : width ? (
        <iframe
          src={src}
          title="תצוגה מקדימה של כרטיס הפוסט"
          width={CARD_W}
          height={CARD_H}
          loading="lazy"
          style={{ transform: `scale(${scale})` }}
        />
      ) : null}
    </div>
  )
}
