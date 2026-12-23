import './MinisterTooltip.css'

const PLACEHOLDER_SRC = '/images/offices/minister_placeholder.svg'
/** About half the card's width, so it stays inside the chart box. */
const HALF_WIDTH_PX = 130

function displayDate(value: string): string {
  const [y, m, d] = value.slice(0, 10).split('-')
  return y && m && d ? `${d}.${m}.${y}` : value.slice(0, 10)
}

/** Full dates, as in the dashboard's minister timeline; no end or a future end reads "היום". */
export function ministerDatesFull(startDate: string, endDate: string | null): string {
  const start = displayDate(startDate)
  const today = new Date().toISOString().slice(0, 10)
  if (!endDate || endDate.slice(0, 10) >= today) return `היום – ${start}`
  return `${displayDate(endDate)} – ${start}`
}

export type MinisterTooltipData = {
  fullName: string
  imageUrl: string | null
  party: string | null
  startDate: string
  endDate: string | null
}

type MinisterTooltipProps = {
  /** Minister pointed at; null shows nothing. */
  minister: MinisterTooltipData | null
  /** Middle of the minister's column, in px from the band's left edge. */
  center: number
  /** Band width in px, to keep the card inside it. */
  width: number
}

/**
 * The dashboard timeline's minister card (photo, name, party, dates), drawn just above
 * a minister band. The band's container must be positioned.
 */
export function MinisterTooltip({ minister, center, width }: MinisterTooltipProps) {
  const left = Math.min(width - HALF_WIDTH_PX, Math.max(HALF_WIDTH_PX, center))
  return (
    <div className="office-eras-bar__tooltip-lane" aria-hidden="true">
      {minister ? (
        <div className="office-eras-bar__tooltip" dir="rtl" style={{ left }}>
          <img
            src={minister.imageUrl ?? PLACEHOLDER_SRC}
            alt=""
            className={`office-eras-bar__tooltip-photo${
              minister.imageUrl ? '' : ' office-eras-bar__tooltip-photo--placeholder'
            }`}
            width={56}
            height={56}
          />
          <div className="office-eras-bar__tooltip-text">
            <strong className="office-eras-bar__tooltip-name">{minister.fullName}</strong>
            {minister.party ? (
              <span className="office-eras-bar__tooltip-party">{minister.party}</span>
            ) : null}
            <span className="office-eras-bar__tooltip-dates">
              {ministerDatesFull(minister.startDate, minister.endDate)}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Hover, keyboard focus and tap handlers that show one minister's card at a time. */
export function ministerHoverProps(key: string, setKey: (update: (prev: string | null) => string | null) => void) {
  return {
    tabIndex: 0,
    onMouseEnter: () => setKey(() => key),
    onMouseLeave: () => setKey(() => null),
    onFocus: () => setKey(() => key),
    onBlur: () => setKey(() => null),
    onPointerUp: (event: { pointerType: string }) => {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        setKey((prev) => (prev === key ? null : key))
      }
    },
  }
}
