'use client'

import { useCallback, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { exportNodeToPng } from '../../lib/inlineImagesForExport'
import { sharePngImage } from '../../lib/sharePngImage'
import type { SocialPlatform } from '../../lib/socialRedFlags'
import { CommitteeCard } from './CommitteeCard'
import { COMMITTEE_CARD_SIZE, isCommitteeCard, type CommitteeCardModel } from './committeeCardModel'
import { PortraitShareCard } from './PortraitShareCard'
import { isPortraitCard, PORTRAIT_CARD_SIZE, toPortraitCard, type PortraitCardModel } from './portraitCardModel'
import { ShareCard } from './ShareCard'
import { SHARE_CARD_SIZE, type ShareCardModel } from './shareCardModel'

/** Any card a post image is drawn from: the chart card (wide or portrait), or the committee card. */
export type PostCardModel = ShareCardModel | PortraitCardModel | CommitteeCardModel

/** A draft's stored card at the size its platform shows best: 16:9 on X, 4:5 on Instagram and Facebook. */
export function cardForPlatform(card: ShareCardModel | CommitteeCardModel, platform: SocialPlatform): PostCardModel {
  return platform === 'x' || isCommitteeCard(card) ? card : toPortraitCard(card)
}

export function PostCard({ model, ref }: { model: PostCardModel; ref?: Ref<HTMLDivElement> }) {
  if (isCommitteeCard(model)) return <CommitteeCard ref={ref} model={model} />
  if (isPortraitCard(model)) return <PortraitShareCard ref={ref} model={model} />
  return <ShareCard ref={ref} model={model} />
}

/** The card's size in CSS pixels: the chart card is 16:9, the portrait and committee cards 4:5. */
export function postCardSize(model: PostCardModel | null): { width: number; height: number } {
  if (model && isCommitteeCard(model)) return COMMITTEE_CARD_SIZE
  return model && isPortraitCard(model) ? PORTRAIT_CARD_SIZE : SHARE_CARD_SIZE
}

export type ShareChartRequest = {
  model: ShareCardModel
  /** Absolute link to the chart on the site, sent with the image. */
  url: string
  filename: string
}

/**
 * Share button for a chart: draws the share card off screen, exports it to PNG and hands it to
 * `sharePngImage` (clipboard on desktop, the share sheet on phones, download as the fallback).
 *
 * Returns `share`, which resolves to the status line to show (null when there is nothing to say),
 * and `card`, the off-screen card to render anywhere in the caller's tree while a share runs.
 */
export function useShareChartImage(): {
  share: (request: ShareChartRequest) => Promise<string | null>
  /** Draws a card and returns its PNG at twice its size, for saving a social post's image. */
  render: (model: PostCardModel) => Promise<Blob>
  card: ReactNode
} {
  const [model, setModel] = useState<PostCardModel | null>(null)
  const nodeRef = useRef<HTMLDivElement | null>(null)
  const busy = useRef(false)

  const makePng = useCallback(async () => {
    await document.fonts?.ready
    const node = nodeRef.current
    if (!node) throw new Error('share card is not on the page')
    const dataUrl = await exportNodeToPng(node, {
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      skipAutoScale: true,
      width: node.offsetWidth || SHARE_CARD_SIZE.width,
      height: node.offsetHeight || SHARE_CARD_SIZE.height,
    })
    return (await fetch(dataUrl)).blob()
  }, [])

  const render = useCallback(
    async (next: PostCardModel) => {
      if (busy.current) throw new Error('another card is being drawn')
      busy.current = true
      flushSync(() => setModel(next))
      try {
        return await makePng()
      } finally {
        busy.current = false
        setModel(null)
      }
    },
    [makePng],
  )

  const share = useCallback(async ({ model: next, url, filename }: ShareChartRequest) => {
    if (busy.current) return null
    busy.current = true
    // Draw the card now, in the click's own turn: Safari only lets the clipboard write start there.
    flushSync(() => setModel(next))
    try {
      const result = await sharePngImage({
        filename,
        shareTitle: `${next.title} · מצב האומה`,
        shareText: `${next.title}\n${url}`,
        makeBlob: makePng,
      })
      if (!result.ok) throw new Error(result.error)
      if (result.method === 'clipboard') return 'התמונה הועתקה'
      if (result.method === 'download') return 'התמונה הורדה'
      return null
    } catch (error) {
      console.error('[share] chart image export failed', error)
      return 'לא ניתן ליצור את התמונה'
    } finally {
      busy.current = false
      setModel(null)
    }
  }, [makePng])

  const card =
    model && typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-hidden="true"
            style={{ position: 'fixed', left: -10000, top: 0, width: postCardSize(model).width, pointerEvents: 'none' }}
          >
            <PostCard ref={nodeRef} model={model} />
          </div>,
          document.body,
        )
      : null

  return { share, render, card }
}
