'use client'

import { type ReactNode } from 'react'
import { ChartActions } from './ChartActions'
import { ChartPopup } from './ChartPopup'
import './charts.css'

export type ChartMode = 'inline' | 'popup'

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
  /** Title block, beside the source / share / expand buttons. */
  header: ReactNode
  /** Where the numbers come from; also linked from the popup. */
  source?: string | null
  /** Row between the title and the inline chart (e.g. index toggle). */
  toolbar?: ReactNode
  chart: (mode: ChartMode) => ReactNode
  controls?: (mode: ChartMode) => ReactNode
  /** Rendered under the inline chart only (e.g. minister band). */
  footer?: ReactNode
  /** Rendered under the popup chart (e.g. minister band). */
  popupFooter?: ReactNode
  table?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Share button handler, used inline and in the popup. */
  onShare?: () => void
  className?: string
}

/**
 * Chart box shell for mechanic C: header + action buttons,
 * chart, controls; the expand button opens {@link ChartPopup} with the same
 * state (the caller owns selection / range so both views stay in sync).
 */
export function ChartFrame({
  title,
  subtitle,
  header,
  source,
  toolbar,
  chart,
  controls,
  footer,
  popupFooter,
  table,
  open,
  onOpenChange,
  onShare,
  className,
}: ChartFrameProps) {
  return (
    <div className={className ? `chf ${className}` : 'chf'}>
      <div className="chf-head">
        {header}
        <ChartActions title={title} source={source} onShare={onShare} onExpand={() => onOpenChange(true)} />
      </div>
      {toolbar}
      {chart('inline')}
      {footer}
      {controls ? controls('inline') : null}
      <ChartPopup
        open={open}
        onClose={() => onOpenChange(false)}
        title={title}
        subtitle={subtitle}
        actions={<ChartActions title={title} source={source} onShare={onShare} />}
        main={
          <>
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
