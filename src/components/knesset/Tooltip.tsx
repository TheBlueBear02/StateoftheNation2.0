import { getInitials, tintColor } from '../../lib/personDisplay'

import {
  formatTenureSummary,
} from '../../lib/knessetTenure'

type TooltipProps = {
  fullName: string
  factionName: string | null
  factionColor: string | null
  imageUrl: string | null
  firstElectedYear: number | null
  totalDaysInKnesset: number
  totalYearsInKnesset: number
  additionalRoles: string[]
  x: number
  y: number
  /** `cursor` (default): offset from pointer. `above`: centered above the given point. */
  anchor?: 'cursor' | 'above'
}

export function Tooltip({
  fullName,
  factionName,
  factionColor,
  imageUrl,
  firstElectedYear,
  totalDaysInKnesset,
  totalYearsInKnesset,
  additionalRoles,
  x,
  y,
  anchor = 'cursor',
}: TooltipProps) {
  if (!fullName) {
    return null
  }

  const color = factionColor ?? '#c8c8c8'
  const style =
    anchor === 'above'
      ? {
          left: x,
          top: y,
          transform: 'translate(-50%, calc(-100% - 10px))',
        }
      : { left: x + 14, top: y + 14 }

  return (
    <div
      className="knesset-tooltip"
      style={style}
      role="tooltip"
    >
      <div className="knesset-tooltip__inner">
        <div className="knesset-tooltip__header">
          {imageUrl ? (
            <img
              className="knesset-tooltip__photo"
              src={imageUrl}
              alt=""
              style={{ borderColor: color }}
            />
          ) : (
            <span
              className="knesset-tooltip__initials"
              style={{
                borderColor: color,
                backgroundColor: tintColor(color, 0.2),
              }}
            >
              {getInitials(fullName)}
            </span>
          )}

          <div className="knesset-tooltip__identity">
            <div className="knesset-tooltip__name">{fullName}</div>
            {factionName ? (
              <div className="knesset-tooltip__faction">{factionName}</div>
            ) : null}
            {additionalRoles.length > 0 ? (
              <div className="knesset-tooltip__roles">
                {additionalRoles.join(' · ')}
              </div>
            ) : null}
          </div>
        </div>

        {totalDaysInKnesset > 0 || firstElectedYear !== null ? (
          <div className="knesset-tooltip__details">
            {totalDaysInKnesset > 0 ? (
              <div className="knesset-tooltip__tenure">
                {formatTenureSummary(totalDaysInKnesset, totalYearsInKnesset)}
              </div>
            ) : null}

            {firstElectedYear !== null ? (
              <div className="knesset-tooltip__meta">
                נבחר/ה לראשונה ב-{firstElectedYear}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
