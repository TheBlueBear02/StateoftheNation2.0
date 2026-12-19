'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useReveal } from './useReveal'

export type FastFact = { key: string; text: string; href: string }

/** Blue "עובדות בקצרה" band: one fact at a time with the previous/next ones faded above and below. */
export function FastFacts({ facts }: { facts: FastFact[] }) {
  const reveal = useReveal<HTMLElement>()
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState<'up' | 'dn' | null>(null)
  const [tick, setTick] = useState(0)
  const n = facts.length
  if (n === 0) return null
  const i = index % n
  const go = (d: 1 | -1) => {
    setIndex((i + d + n) % n)
    setDir(d > 0 ? 'up' : 'dn')
    setTick((t) => t + 1)
  }
  const prev = facts[(i + n - 1) % n]!
  const cur = facts[i]!
  const next = facts[(i + 1) % n]!

  return (
    <section ref={reveal} className="hm-ff" aria-label="עובדות בקצרה">
      <div className="hm-wrap">
        <h2 className="hm-ff__lab">עובדות בקצרה</h2>
        {n > 1 ? (
          <div className="hm-ff__ar">
            <button type="button" aria-label="העובדה הקודמת" onClick={() => go(-1)}>
              <span>
                <svg className="hm-ff__ar-v" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
                <svg className="hm-ff__ar-h" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19 12H5M12 5l-7 7 7 7" />
                </svg>
              </span>
            </button>
            <button type="button" aria-label="העובדה הבאה" onClick={() => go(1)}>
              <span>
                <svg className="hm-ff__ar-v" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
                <svg className="hm-ff__ar-h" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            </button>
          </div>
        ) : null}
        <div key={tick} className={dir ? `hm-ff__st is-${dir}` : 'hm-ff__st'}>
          {n > 1 ? (
            <p className="hm-ff__it hm-ff__p" aria-hidden="true">
              {prev.text}
            </p>
          ) : null}
          <div className="hm-ff__it hm-ff__c">
            <p aria-live="polite">{cur.text}</p>
            <Link className="hm-btn" href={cur.href}>
              לנתונים
            </Link>
          </div>
          {n > 2 ? (
            <p className="hm-ff__it hm-ff__n" aria-hidden="true">
              {next.text}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
