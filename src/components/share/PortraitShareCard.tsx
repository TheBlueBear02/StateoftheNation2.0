import type { Ref } from 'react'
import { BLUE, BLUE_INK, Chart, FONT, INK, INK3, Ministers, SHARE_LOGO_SRC, SITE_HOST, TrendIcon } from './ShareCard'
import { PORTRAIT_CARD_SIZE, PORTRAIT_LABEL, type PortraitCardModel } from './portraitCardModel'

/** The chart share card in portrait (4:5), for Instagram and Facebook. Inline styles only, as ShareCard. */
export function PortraitShareCard({ model, ref }: { model: PortraitCardModel; ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      dir="rtl"
      lang="he"
      style={{ ...PORTRAIT_CARD_SIZE, boxSizing: 'border-box', padding: 14, background: '#fff', fontFamily: FONT, color: INK }}
    >
      <div
        style={{
          height: '100%',
          boxSizing: 'border-box',
          border: `4px solid ${BLUE}`,
          borderRadius: 10,
          padding: 28,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- exported to PNG; next/image would not survive the export. */}
          <img src={SHARE_LOGO_SRC} alt="מצב האומה" width={268} height={88} style={{ width: 268, height: 88, display: 'block' }} />
          <span style={{ fontSize: 28, fontWeight: 600, color: BLUE_INK, direction: 'ltr', unicodeBidi: 'isolate' }}>{SITE_HOST}</span>
        </div>
        <span style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.25, color: BLUE_INK }}>{model.office}</span>
        <h1
          style={{
            margin: 0,
            fontSize: model.titleSize,
            fontWeight: 700,
            lineHeight: 1.15,
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: model.titleLines,
            overflow: 'hidden',
          }}
        >
          {model.title}
        </h1>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20, marginTop: 6 }}>
          <span style={{ fontSize: 170, fontWeight: 800, lineHeight: 1, color: BLUE_INK, letterSpacing: '-0.02em', direction: 'ltr', unicodeBidi: 'isolate' }}>
            {model.value}
          </span>
          {model.unitLine ? <span style={{ fontSize: 38, fontWeight: 500 }}>{model.unitLine}</span> : null}
        </div>
        {model.change ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, fontSize: 36, fontWeight: 600, lineHeight: 1.25 }}>
            <TrendIcon trend={model.change.trend} />
            {model.change.text}
          </span>
        ) : null}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Chart chart={model.chart} labelSize={PORTRAIT_LABEL} />
          <Ministers columns={model.ministers} left={model.chart.plotLeft} width={model.chart.width} nameSize={18} />
        </div>
        {model.source ? <span style={{ marginTop: 14, fontSize: 24, color: INK3 }}>מקור: {model.source}</span> : null}
      </div>
    </div>
  )
}
