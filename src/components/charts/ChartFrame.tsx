'use client'

import { type ReactNode } from 'react'
import { ChartPopup } from './ChartPopup'
import './charts.css'

export type ChartMode = 'inline' | 'popup'

export type ChartReadoutProps = {
  children: ReactNode
  onPrev: () => void
  onNext: () => void
  prevDisabled?: boolean
  nextDisabled?: boolean
  /** Prev/next labels (time series: earlier/later point). */
  prevLabel?: string
  nextLabel?: string
  /** Announce changes to screen readers (off while a carousel auto-advances). */
  live?: boolean
}

/**
 * Fixed readout row above the chart: 44×44 prev/next steppers around the
 * selected value. The row is LTR (like the time axis); its text is RTL.
 */
export function ChartReadout({
  children,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  prevLabel = 'הנקודה הקודמת',
  nextLabel = 'הנקודה הבאה',
  live = true,
}: ChartReadoutProps) {
  return (
    <div className="chf-readout" role="group" aria-label="הערך הנבחר">
      <button type="button" className="chf-step" onClick={onPrev} disabled={prevDisabled} aria-label={prevLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <div className="chf-readout__body" aria-live={live ? 'polite' : 'off'} aria-atomic="true">
        {children}
      </div>
      <button type="button" className="chf-step" onClick={onNext} disabled={nextDisabled} aria-label={nextLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  )
}

export function ChartExpandButton({
  title,
  onClick,
  subtle = false,
}: {
  title: string
  onClick: () => void
  /** Small grey variant (keeps a 44px hit area). */
  subtle?: boolean
}) {
  return (
    <button
      type="button"
      className={subtle ? 'chp-iconbtn chf-expand chf-expand--subtle' : 'chp-iconbtn chf-expand'}
      aria-haspopup="dialog"
      aria-label={`הרחב גרף: ${title}`}
      title="הרחבה"
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
      </svg>
    </button>
  )
}

export type RangeOption = { size: number; label: string }

export function ChartRangeChips({
  options,
  value,
  onChange,
}: {
  options: RangeOption[]
  value: number
  onChange: (size: number) => void
}) {
  return (
    <div className="chf-chips" role="group" aria-label="טווח זמן">
      {options.map((o) => (
        <button key={o.label} type="button" aria-pressed={o.size === value} onClick={() => onChange(o.size)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export type ChartFrameProps = {
  title: string
  subtitle?: string | null
  /** Header contents left of the expand button (title block, source link…). */
  header: ReactNode
  /** Readout row; rendered inline and in the popup. */
  readout: (mode: ChartMode) => ReactNode
  chart: (mode: ChartMode) => ReactNode
  controls?: (mode: ChartMode) => ReactNode
  /** Rendered under the inline chart only (e.g. minister band). */
  footer?: ReactNode
  /** Rendered under the popup chart (e.g. minister band). */
  popupFooter?: ReactNode
  table?: ReactNode
  popupActions?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
  /** Show the readout row under the inline chart header (the popup always has it). */
  inlineReadout?: boolean
  /** Small grey expand button. */
  subtleExpand?: boolean
  /** When false, the caller places the expand button itself. */
  showExpand?: boolean
}

/**
 * Chart box shell for mechanic C: header + expand button, fixed readout,
 * chart, controls; the expand button opens {@link ChartPopup} with the same
 * state (the caller owns selection / range so both views stay in sync).
 */
export function ChartFrame({
  title,
  subtitle,
  header,
  readout,
  chart,
  controls,
  footer,
  popupFooter,
  table,
  popupActions,
  open,
  onOpenChange,
  className,
  inlineReadout = true,
  subtleExpand = false,
  showExpand = true,
}: ChartFrameProps) {
  return (
    <div className={className ? `chf ${className}` : 'chf'}>
      {header || showExpand ? (
        <div className="chf-head">
          {header}
          {showExpand ? (
            <ChartExpandButton title={title} subtle={subtleExpand} onClick={() => onOpenChange(true)} />
          ) : null}
        </div>
      ) : null}
      {inlineReadout ? readout('inline') : null}
      {chart('inline')}
      {footer}
      {controls ? controls('inline') : null}
      <ChartPopup
        open={open}
        onClose={() => onOpenChange(false)}
        title={title}
        subtitle={subtitle}
        actions={popupActions}
        main={
          <>
            <div className="chp-ro">{readout('popup')}</div>
            <div className="chp-ch">
              {chart('popup')}
              {popupFooter}
            </div>
            {controls ? <div className="chp-ctl">{controls('popup')}</div> : null}
            <p className="chp-hint">אפשר גם לסובב את המכשיר לתצוגה רחבה</p>
          </>
        }
        table={table}
      />
    </div>
  )
}
