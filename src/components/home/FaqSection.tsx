'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { HOME_FAQ_ID, HOME_FAQS, type FaqLink } from '../../lib/homeFaq'
import { useReveal } from './useReveal'

function FaqLinkItem({ link }: { link: FaqLink }) {
  if (link.href.startsWith('mailto:') || link.href.startsWith('http')) {
    return (
      <a href={link.href} {...(link.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {link.label}
      </a>
    )
  }
  return <Link href={link.href}>{link.label}</Link>
}

/** Bottom-of-homepage Q&A. All questions start closed; at most one is open. */
export function FaqSection() {
  const reveal = useReveal<HTMLElement>()
  const listRef = useRef<HTMLDivElement>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [listMinH, setListMinH] = useState<number>()

  // Hash arrival (#qa) can land before the sections above finish loading.
  useEffect(() => {
    if (window.location.hash !== `#${HOME_FAQ_ID}`) return
    const el = document.getElementById(HOME_FAQ_ID)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scroll = () => el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    scroll()
    const ro = new ResizeObserver(scroll)
    ro.observe(document.body)
    const stop = () => ro.disconnect()
    window.addEventListener('wheel', stop, { once: true, passive: true })
    window.addEventListener('touchstart', stop, { once: true, passive: true })
    const t = window.setTimeout(stop, 2500)
    return () => {
      stop()
      window.clearTimeout(t)
    }
  }, [])

  // Lock the list to the tallest single-open height so the section does not jump.
  // Only beside the bear: once the layout stacks, the bear sits right under the questions.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const stacked = window.matchMedia('(max-width: 1020px)')
    const measure = () => {
      if (stacked.matches) {
        setListMinH(undefined)
        return
      }
      const items = [...list.querySelectorAll<HTMLDetailsElement>('.hm-qa-item')]
      const snapshot = items.map((d) => d.open)
      const prevMin = list.style.minHeight
      list.style.minHeight = '0'
      let max = 0
      for (const target of items) {
        for (const d of items) d.open = d === target
        max = Math.max(max, list.getBoundingClientRect().height)
      }
      items.forEach((d, i) => {
        d.open = snapshot[i]!
      })
      list.style.minHeight = prevMin
      setListMinH(Math.ceil(max))
    }
    measure()
    void document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <section ref={reveal} id={HOME_FAQ_ID} className="hm-qa" aria-labelledby="hm-qa-h">
      <div className="hm-wrap">
        <div className="hm-sec-title hm-qa-head">
          <h2 id="hm-qa-h">שאלות ותשובות</h2>
        </div>
        <div className="hm-qa-grid">
          <div ref={listRef} className="hm-qa-list" style={listMinH ? { minHeight: listMinH } : undefined}>
            {HOME_FAQS.map((item) => (
              <details key={item.id} className="hm-qa-item" open={openId === item.id}>
                <summary
                  onClick={(e) => {
                    e.preventDefault()
                    setOpenId((current) => (current === item.id ? null : item.id))
                  }}
                >
                  <span>{item.question}</span>
                  <i aria-hidden="true" />
                </summary>
                <div className="hm-qa-a">
                  <p>{item.answer}</p>
                  {item.links?.map((link) => (
                    <FaqLinkItem key={link.href} link={link} />
                  ))}
                </div>
              </details>
            ))}
          </div>
          <img
            className="hm-qa-bear"
            src="/home/podium-bear.webp"
            alt=""
            width={803}
            height={1000}
            loading="lazy"
          />
        </div>
      </div>
    </section>
  )
}
