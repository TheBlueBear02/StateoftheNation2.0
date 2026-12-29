import type { CSSProperties, Ref } from 'react'
import { SHARE_CARD_SIZE, SHARE_CHART, type ShareCardModel, type ShareLabel, type ShareTrend } from './shareCardModel'

/**
 * The share card (post design "version D"): white margin, blue frame, office, title, the latest
 * value as a big number with its change, logo watermark top left with the source under it, the
 * chart across the full width and the minister columns under it.
 *
 * Inline styles only, so the card renders the same in the site's image export (html-to-image)
 * and in the render page the social-post automation screenshots.
 */

export const BLUE = '#4890fd'
export const BLUE_INK = '#2f6fd6'
const BAR = '#6ca5fd'
export const INK = '#14171c'
const INK2 = '#4a4f58'
export const INK3 = '#6b707a'
const RULE = '#e2e4e8'
export const FONT = 'var(--font-heebo), Heebo, sans-serif'

/** Site logo (public/header-logo 3.svg). */
export const SHARE_LOGO_SRC = '/header-logo%203.svg'
/**
 * Logo box, at the SVG's own 122:40 shape. Both sides are set: the PNG export sizes each image from
 * its width and height attributes, and a missing height turned into a tall, stretched logo.
 */
const LOGO_WIDTH = 250
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 40) / 122)
export const SITE_HOST = 'stateofthenation.co.il'
/** The change line beside the big number: its height and its distance from the header's foot. */
const CHANGE_LINE = 34
const CHANGE_FOOT = 14

const halo: CSSProperties = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 5, strokeLinejoin: 'round' }

export function TrendIcon({ trend }: { trend: ShareTrend }) {
  // Drawn left to right, as time runs on the chart. Blue for both: a rise is not judged good or bad.
  const d =
    trend === 'down' ? 'M3 7l6 6 4-4 8 8M15 17h6v-6' : trend === 'up' ? 'M3 17l6-6 4 4 8-8M15 7h6v6' : 'M3 12h18M15 6l6 6-6 6'
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none', direction: 'ltr' }}>
      <path d={d} fill="none" stroke={BLUE_INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ChartLabel({ label, size }: { label: ShareLabel; size: number }) {
  const note = label.tone === 'note'
  return (
    <text
      x={label.x}
      y={label.y}
      direction="rtl"
      textAnchor={label.anchor}
      fontSize={note ? size - 2 : size + 2}
      fontWeight={note ? 500 : 700}
      fill={note ? INK3 : INK2}
      fontFamily={FONT}
      style={halo}
    >
      {label.text}
    </text>
  )
}

export function Chart({ chart, labelSize: size = SHARE_CHART.labelSize }: { chart: ShareCardModel['chart']; labelSize?: number }) {
  const { width, height, plotLeft, plotRight } = chart
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: 'block', direction: 'ltr' }}
      role="img"
      aria-hidden="true"
    >
      {chart.yTicks.map((t) => (
        <g key={t.text}>
          <line x1={plotLeft} x2={plotRight + 10} y1={t.y} y2={t.y} stroke={RULE} strokeWidth="1" />
          <text x={plotLeft - 12} y={t.y + size * 0.35} textAnchor="end" fontSize={size} fill={INK3} fontWeight="500" fontFamily={FONT}>
            {t.text}
          </text>
        </g>
      ))}
      {chart.bars.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.width} height={b.height} rx="3" fill={b.latest ? BLUE_INK : BAR} />
      ))}
      {/* Flat soft fill under the line, one even tint (no gradient). */}
      {chart.areaPath ? <path d={chart.areaPath} fill={BLUE} fillOpacity="0.12" /> : null}
      {chart.linePath ? (
        <path d={chart.linePath} fill="none" stroke={BLUE} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
      ) : null}
      {chart.xLabels.map((l) => (
        <text
          key={`${l.x}-${l.text}`}
          x={l.x}
          y={height - 8}
          textAnchor="middle"
          fontSize={size}
          fill={l.latest ? INK : INK3}
          fontWeight={l.latest ? 700 : 500}
          fontFamily={FONT}
        >
          {l.text}
        </text>
      ))}
      {chart.dots.map((d) =>
        d.tone === 'peak' ? (
          <circle key="peak" cx={d.x} cy={d.y} r="6" fill="#fff" stroke={INK2} strokeWidth="2.5" />
        ) : d.tone === 'last' ? (
          <circle key="last" cx={d.x} cy={d.y} r="8" fill={BLUE_INK} stroke="#fff" strokeWidth="3" />
        ) : (
          <circle key={`${d.x}`} cx={d.x} cy={d.y} r="5" fill={BLUE} stroke="#fff" strokeWidth="2" />
        ),
      )}
      {chart.labels.map((l) => (
        <ChartLabel key={`${l.x}-${l.y}-${l.text}`} label={l} size={size} />
      ))}
      {/* The x axis line goes last, over the bars and the fill. */}
      <line x1={plotLeft} x2={plotRight + 10} y1={chart.baseline} y2={chart.baseline} stroke={INK} strokeWidth="1.5" />
    </svg>
  )
}

export function Ministers({
  columns,
  left = SHARE_CHART.left,
  width = SHARE_CHART.width,
  nameSize = 14,
}: {
  columns: ShareCardModel['ministers']
  left?: number
  width?: number
  nameSize?: number
}) {
  if (columns.length === 0) return null
  return (
    <div style={{ display: 'flex', direction: 'ltr', paddingLeft: left, width, boxSizing: 'border-box' }}>
      {columns.map((c) =>
        c.gap ? (
          <div key={c.key} style={{ width: c.width, flex: 'none' }} />
        ) : (
          <div
            key={c.key}
            style={{
              width: c.width,
              flex: 'none',
              boxSizing: 'border-box',
              borderLeft: `1px solid ${RULE}`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              padding: '0 3px',
              minWidth: 0,
            }}
          >
            <div style={{ alignSelf: 'stretch', height: 5, background: c.color ?? RULE, opacity: 0.55 }} />
            {c.showFace ? (
              c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- exported to PNG; next/image would not survive the export.
                <img
                  src={c.imageUrl}
                  alt=""
                  width={40}
                  height={40}
                  style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', display: 'block', background: RULE }}
                />
              ) : (
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: RULE,
                    color: INK2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 15,
                    fontWeight: 700,
                  }}
                >
                  {c.initials}
                </div>
              )
            ) : null}
            {c.showName ? (
              <span
                dir="rtl"
                style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: nameSize, fontWeight: 600, color: INK2 }}
              >
                {c.name}
              </span>
            ) : null}
          </div>
        ),
      )}
    </div>
  )
}

export function ShareCard({
  model,
  ref,
  logoSrc = SHARE_LOGO_SRC,
}: {
  model: ShareCardModel
  ref?: Ref<HTMLDivElement>
  logoSrc?: string
}) {
  return (
    <div
      ref={ref}
      dir="rtl"
      lang="he"
      style={{
        width: SHARE_CARD_SIZE.width,
        height: SHARE_CARD_SIZE.height,
        boxSizing: 'border-box',
        padding: 14,
        background: '#fff',
        fontFamily: FONT,
        color: INK,
      }}
    >
      <div
        style={{
          height: '100%',
          boxSizing: 'border-box',
          border: `4px solid ${BLUE}`,
          borderRadius: 10,
          padding: '22px 34px 16px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.2, color: BLUE_INK }}>{model.office}</span>
            <h1
              style={{
                margin: 0,
                fontSize: model.titleSize,
                fontWeight: 700,
                lineHeight: model.titleLines > 1 ? 1.15 : 1.1,
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: model.titleLines,
                overflow: 'hidden',
              }}
            >
              {model.title}
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <span style={{ fontSize: 130, fontWeight: 800, lineHeight: 0.95, color: BLUE_INK, letterSpacing: '-0.02em', direction: 'ltr', unicodeBidi: 'isolate' }}>
                {model.value}
              </span>
              {/* The unit (when there is one) on top, the change on the lower line, near the number's foot. */}
              <div
                style={{
                  alignSelf: 'stretch',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'flex-end',
                  gap: 8,
                  paddingBottom: CHANGE_FOOT,
                }}
              >
                {model.unitLine ? <span style={{ fontSize: 26, fontWeight: 500, color: INK }}>{model.unitLine}</span> : null}
                {model.change ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10, height: CHANGE_LINE, fontSize: 26, fontWeight: 600, color: INK }}>
                    <TrendIcon trend={model.change.trend} />
                    {model.change.text}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div
            style={{
              alignSelf: 'stretch',
              flex: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- exported to PNG; next/image would not survive the export. */}
              <img
                src={logoSrc}
                alt="מצב האומה"
                width={LOGO_WIDTH}
                height={LOGO_HEIGHT}
                style={{ width: LOGO_WIDTH, height: LOGO_HEIGHT, display: 'block', flex: 'none' }}
              />
              <span style={{ fontSize: 22, fontWeight: 600, color: BLUE_INK, direction: 'ltr', unicodeBidi: 'isolate' }}>{SITE_HOST}</span>
            </div>
          </div>
          {/*
            The source on the change line's height (same 14px foot, same 32px line box), placed on
            its own so it never adds a line to the header.
          */}
          {model.source ? (
            <span
              style={{
                position: 'absolute',
                left: 0,
                bottom: CHANGE_FOOT,
                height: CHANGE_LINE,
                display: 'flex',
                alignItems: 'center',
                fontSize: 17,
                color: INK3,
                whiteSpace: 'nowrap',
              }}
            >
              מקור: {model.source}
            </span>
          ) : null}
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 4 }}>
          <Chart chart={model.chart} />
          <Ministers columns={model.ministers} left={model.chart.plotLeft} />
        </div>
      </div>
    </div>
  )
}
