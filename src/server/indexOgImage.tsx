import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CSSProperties } from 'react'
import { buildShareCardModel, SHARE_CHART, type ShareCardModel } from '@/components/share/shareCardModel'
import { siteSeries } from '@/components/share/siteSeries'
import { parseIndexId } from '@/lib/indexPageMeta'
import { fetchIndexPage } from '@/lib/queries/indexPage'
import { getDefaultOgImageUrl } from '@/lib/runtimeEnv'
import { visualWord, visualWords } from '@/lib/visualHebrew'

/**
 * The picture WhatsApp, X and Facebook show for an index page link: the share card's title, number,
 * change and chart, drawn on the server. Without the minister row, which needs their photos.
 */
export const OG_SIZE = { width: 1200, height: 630 }

const BLUE = '#4890fd'
const BLUE_INK = '#2f6fd6'
const INK = '#14171c'
const INK2 = '#4a4f58'
const INK3 = '#6b707a'
const RULE = '#e2e4e8'
const WEIGHTS = [500, 700] as const
const SITE_HOST = 'stateofthenation.co.il'

/** Heebo with just the letters this picture uses. Google serves TTF, which the renderer reads. */
async function loadHeebo(weight: number, text: string): Promise<ArrayBuffer> {
  const params = new URLSearchParams({ family: `Heebo:wght@${weight}`, text: [...new Set(text)].sort().join('') })
  const css = await fetch(`https://fonts.googleapis.com/css2?${params}`, { cache: 'force-cache', signal: AbortSignal.timeout(8000) })
  const url = /src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(await css.text())?.[1]
  if (!url) throw new Error(`no Heebo ${weight} file`)
  const font = await fetch(url, { cache: 'force-cache', signal: AbortSignal.timeout(8000) })
  if (!font.ok) throw new Error(`Heebo ${weight}: ${font.status}`)
  return font.arrayBuffer()
}

/** Hebrew text laid out from right to left, wrapping by words. */
function Rtl({ text, style }: { text: string; style: CSSProperties & { fontSize: number } }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: style.fontSize * 0.26, ...style }}>
      {visualWords(text).map((word, i) => (
        <span key={i}>{word}</span>
      ))}
    </div>
  )
}

/** A chart label at its anchor: an RTL 'start' has its right edge at x, an 'end' its left edge. */
function Label({ x, y, anchor, size, color, weight, text }: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; size: number; color: string; weight: number; text: string }) {
  const box = 320
  const left = anchor === 'start' ? x - box : anchor === 'end' ? x : x - box / 2
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top: y - size,
        width: box,
        display: 'flex',
        justifyContent: anchor === 'start' ? 'flex-end' : anchor === 'end' ? 'flex-start' : 'center',
      }}
    >
      <Rtl text={text} style={{ fontSize: size, lineHeight: 1.15, color, fontWeight: weight }} />
    </div>
  )
}

function Chart({ chart }: { chart: ShareCardModel['chart'] }) {
  const { width, height, plotLeft, plotRight } = chart
  const size = SHARE_CHART.labelSize
  return (
    <div style={{ position: 'relative', display: 'flex', width, height }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        {chart.yTicks.map((t) => (
          <line key={t.text} x1={plotLeft} x2={plotRight + 10} y1={t.y} y2={t.y} stroke={RULE} strokeWidth="1" />
        ))}
        {chart.bars.map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width={b.width} height={b.height} fill={b.latest ? BLUE_INK : '#6ca5fd'} />
        ))}
        {chart.areaPath ? <path d={chart.areaPath} fill={BLUE} fillOpacity="0.12" /> : null}
        {chart.linePath ? <path d={chart.linePath} fill="none" stroke={BLUE} strokeWidth="3.5" /> : null}
        {chart.dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.tone === 'last' ? 8 : 5} fill={d.tone === 'mid' ? BLUE : BLUE_INK} stroke="#fff" strokeWidth="2" />
        ))}
        <line x1={plotLeft} x2={plotRight + 10} y1={chart.baseline} y2={chart.baseline} stroke={INK} strokeWidth="1.5" />
      </svg>
      {chart.yTicks.map((t) => (
        <Label key={t.text} x={plotLeft - 12} y={t.y + size * 0.4} anchor="start" size={size} color={INK3} weight={500} text={t.text} />
      ))}
      {chart.xLabels.map((l) => (
        <Label key={`${l.x}`} x={l.x} y={height - 6} anchor="middle" size={size} color={l.latest ? INK : INK3} weight={l.latest ? 700 : 500} text={l.text} />
      ))}
      {chart.labels.map((l) => (
        <Label key={`${l.x}-${l.y}`} x={l.x} y={l.y} anchor={l.anchor} size={l.tone === 'note' ? size - 2 : size + 2} color={INK2} weight={l.tone === 'note' ? 500 : 700} text={l.text} />
      ))}
    </div>
  )
}

function Card({ model, logo }: { model: ShareCardModel; logo: string | null }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', padding: 14, background: '#fff', color: INK, fontFamily: 'Heebo' }}>
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          border: `4px solid ${BLUE}`,
          borderRadius: 10,
          padding: '18px 34px 14px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: 820 }}>
            <Rtl text={model.office} style={{ fontSize: 20, fontWeight: 700, color: BLUE_INK }} />
            <Rtl text={model.title} style={{ fontSize: model.titleSize, fontWeight: 700, lineHeight: 1.15 }} />
            <div style={{ display: 'flex', flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 20, width: '100%' }}>
              <span style={{ fontSize: 110, fontWeight: 700, lineHeight: 1, color: BLUE_INK }}>{visualWord(model.value)}</span>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flex: 1, paddingBottom: 14 }}>
                {model.unitLine ? <Rtl text={model.unitLine} style={{ fontSize: 26, fontWeight: 500 }} /> : null}
                {model.change ? <Rtl text={model.change.text} style={{ fontSize: 26, fontWeight: 700 }} /> : null}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by the image renderer.
              <img src={logo} width={220} height={72} />
            ) : null}
            <span style={{ fontSize: 20, fontWeight: 700, color: BLUE_INK }}>{SITE_HOST}</span>
            {model.source ? <Rtl text={`מקור: ${model.source}`} style={{ fontSize: 17, fontWeight: 500, color: INK3 }} /> : null}
          </div>
        </div>
        <Chart chart={model.chart} />
      </div>
    </div>
  )
}

/** Every string on the card, to ask the font service for just those letters. */
function cardText(model: ShareCardModel): string {
  const { chart } = model
  return [
    model.office, model.title, model.value, model.unitLine, model.change?.text, `מקור: ${model.source}`, SITE_HOST,
    ...chart.yTicks.map((t) => t.text), ...chart.xLabels.map((l) => l.text), ...chart.labels.map((l) => l.text),
    '0123456789.,%-()',
  ].join('')
}

export async function indexOgImage(rawId: string): Promise<Response> {
  const id = parseIndexId(rawId)
  const data = id == null ? null : await fetchIndexPage(id)
  if (!data) return new Response('Not found', { status: 404 })
  const model = buildShareCardModel(siteSeries(data.office, data.index), [])
  try {
    const text = cardText(model)
    const [files, logo] = await Promise.all([
      Promise.all(WEIGHTS.map((weight) => loadHeebo(weight, text))),
      readFile(join(process.cwd(), 'public/header-logo 3.svg'))
        .then((svg) => `data:image/svg+xml;base64,${svg.toString('base64')}`)
        .catch(() => null),
    ])
    return new ImageResponse(<Card model={model} logo={logo} />, {
      ...OG_SIZE,
      fonts: files.map((file, i) => ({ name: 'Heebo', data: file, weight: WEIGHTS[i]!, style: 'normal' as const })),
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400' },
    })
  } catch (error) {
    // No font, no Hebrew: the site's general picture is better than an empty one.
    console.error('[og] index image failed', id, error)
    return Response.redirect(getDefaultOgImageUrl(), 302)
  }
}
