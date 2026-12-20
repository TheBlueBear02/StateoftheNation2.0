'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { GovernmentLeadPanel } from '../government/GovernmentLeadPanel'
import { GovernmentStatsPanel } from '../government/GovernmentStatsPanel'
import type { GovSummary } from '../../lib/homeGovernment'
import '../government/government-home.css'
import { useMediaQuery } from './useMediaQuery'

const MEMBER_ROTATE_MS = 3000

export type GovernmentSectionProps = {
  governmentNumber: number | null
  officeCount: number
  summary: GovSummary
  loading: boolean
}

/** Homepage government section: party legend strip, tallies, and member portrait. */
export function GovernmentSection({
  governmentNumber,
  officeCount,
  summary,
  loading,
}: GovernmentSectionProps) {
  const { total, members } = summary
  const empty = !loading && total === 0
  const [memberIndex, setMemberIndex] = useState(0)
  /** Bumped on manual pick so the 3s auto-rotate timer restarts. */
  const [rotateEpoch, setRotateEpoch] = useState(0)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const shownMember = useMemo(() => {
    if (members.length === 0) return null
    return members[memberIndex % members.length] ?? null
  }, [members, memberIndex])

  useEffect(() => {
    if (members.length === 0) {
      setMemberIndex(0)
      return
    }
    setMemberIndex((i) => i % members.length)
  }, [members.length])

  useEffect(() => {
    if (reducedMotion || members.length <= 1) return
    const id = window.setInterval(() => {
      setMemberIndex((i) => (i + 1) % members.length)
    }, MEMBER_ROTATE_MS)
    return () => window.clearInterval(id)
  }, [reducedMotion, members.length, rotateEpoch])

  const selectMember = (index: number) => {
    setMemberIndex(index)
    setRotateEpoch((n) => n + 1)
  }

  return (
    <section className={loading && total === 0 ? 'hm-gv is-loading' : 'hm-gv'} aria-labelledby="hm-gv-h">
      <div className="hm-gv-deco" aria-hidden="true" />
      <div className="hm-wrap">
        <div className="hm-sec-title hm-gv-title">
          <h2 id="hm-gv-h">{governmentNumber != null ? `הממשלה ה־${governmentNumber}` : 'הממשלה'}</h2>
          <Link href="/government">לעמוד הממשלה</Link>
        </div>
        {empty ? null : (
          <div className="hm-gv-grid">
            <div className="hm-gv-strip">
              <GovernmentStatsPanel
                officeCount={officeCount}
                summary={summary}
                partyLabels="legend"
                blocks="strip"
                activePersonId={shownMember?.personId ?? null}
                onSelectMember={selectMember}
              />
            </div>
            <Link className="hm-gv-more" href="/government">
              <span className="hm-cell__btn">לעוד מידע על הממשלה</span>
            </Link>
            <div className="hm-gv-tallies">
              <GovernmentStatsPanel
                officeCount={officeCount}
                summary={summary}
                partyLabels="legend"
                blocks="tallies"
              />
            </div>
            <div className="hm-gv-lead">
              <GovernmentLeadPanel member={shownMember} loading={loading} />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
