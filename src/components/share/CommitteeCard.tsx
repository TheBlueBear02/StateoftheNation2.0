import type { Ref } from 'react'
import {
  COMMITTEE_CARD_SIZE,
  COMMITTEE_MAX_LINES,
  COMMITTEE_SIDE,
  cardCommitteeName,
  committeeOnTwoRows,
  headlineLayout,
  type CommitteeCardModel,
} from './committeeCardModel'

/**
 * The committee summary card: a committee room photo across the card with a shadow that darkens
 * toward the bottom, the committee and date in white, the headline in white on the site's blue
 * (one strip per line, three at most), and the white logo in the bottom right corner. Inline styles only, so the PNG
 * export draws it as the page does.
 */

const BLUE = '#4890fd'
const FONT = 'var(--font-heebo), Heebo, sans-serif'
const LOGO_SRC = '/while-logo-nobg.svg'
const LOGO_WIDTH = 260
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 253) / 777)
/** Line pitch of the headline: the blue covers about 1.45em of it, the rest is the gap between strips. */
const HEADLINE_LINE_HEIGHT = 1.62

export function CommitteeCard({ model, ref }: { model: CommitteeCardModel; ref?: Ref<HTMLDivElement> }) {
  const { size } = headlineLayout(model.headline)
  return (
    <div
      ref={ref}
      dir="rtl"
      lang="he"
      style={{
        position: 'relative',
        width: COMMITTEE_CARD_SIZE.width,
        height: COMMITTEE_CARD_SIZE.height,
        overflow: 'hidden',
        background: 'linear-gradient(160deg, #2a3340 0%, #10151c 100%)',
        fontFamily: FONT,
        color: '#fff',
      }}
    >
      {model.background ? (
        // eslint-disable-next-line @next/next/no-img-element -- exported to PNG; next/image would not survive the export.
        <img
          src={model.background}
          alt=""
          width={COMMITTEE_CARD_SIZE.width}
          height={COMMITTEE_CARD_SIZE.height}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : null}
      {/* The shadow: clear at the top, dark under the text. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.55) 52%, rgba(0,0,0,0.88) 75%, rgba(0,0,0,0.95) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: COMMITTEE_SIDE,
          right: COMMITTEE_SIDE,
          bottom: 40,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
        }}
      >
        {committeeOnTwoRows(model.committee) ? (
          // A long name: the date on its own line above, on the right; the name in up to two rows.
          <div style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, textShadow: '0 1px 6px rgba(0,0,0,0.5)' }}>
            <span style={{ fontSize: 34, fontWeight: 500, opacity: 0.85, direction: 'ltr', unicodeBidi: 'isolate' }}>{model.date}</span>
            <div
              style={{
                fontSize: 38,
                fontWeight: 700,
                lineHeight: 1.25,
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden',
              }}
            >
              {cardCommitteeName(model.committee)}
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.3, textShadow: '0 1px 6px rgba(0,0,0,0.5)' }}>
            {model.committee}
            <span style={{ fontWeight: 500, opacity: 0.85 }}>
              {' · '}
              <span style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{model.date}</span>
            </span>
          </div>
        )}
        {/* The browser wraps the headline within the card; the blue is drawn per line, each line
            with its own padding (box-decoration-break), and never more than three lines show. */}
        <div style={{ marginTop: 14, fontSize: size, lineHeight: HEADLINE_LINE_HEIGHT, maxHeight: size * HEADLINE_LINE_HEIGHT * COMMITTEE_MAX_LINES, overflow: 'hidden' }}>
          <span
            style={{
              background: BLUE,
              color: '#fff',
              fontWeight: 700,
              padding: '0 18px',
              boxDecorationBreak: 'clone',
              WebkitBoxDecorationBreak: 'clone',
            }}
          >
            {model.headline}
          </span>
        </div>
        {/* RTL row: the logo first, on the right; the source on the left. */}
        <div style={{ alignSelf: 'stretch', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 90 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- exported to PNG; next/image would not survive the export. */}
          <img src={LOGO_SRC} alt="מצב האומה" width={LOGO_WIDTH} height={LOGO_HEIGHT} style={{ width: LOGO_WIDTH, height: LOGO_HEIGHT, display: 'block' }} />
          <span style={{ fontSize: 27, opacity: 0.8 }}>מקור: {model.source}</span>
        </div>
      </div>
    </div>
  )
}
