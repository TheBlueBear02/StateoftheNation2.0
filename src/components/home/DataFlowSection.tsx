'use client'

import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from './useMediaQuery'
import './data-flow.css'

/**
 * Homepage "why this site" diagram, three layers from the bottom up:
 * the public data, the four news channels each pulling a few datasets from it,
 * and מצב האומה pulling every dataset straight from the source, past the channels.
 * Which datasets each channel takes is an illustration, not a measurement.
 * Everything runs at once and by itself: data packets keep flowing up every line.
 */

type ChannelKey = '11' | '12' | '13' | '14'

const N = 24

/** Logos live in public/home/channels; until a file is there the box shows the channel number. */
/** `scale` enlarges a logo whose file has wide empty margins, so all four read the same size.
 *  `picks` are tile indexes (0 = leftmost in SVG space) lying under the channel's own box. */
const CHANNELS: Array<{ key: ChannelKey; name: string; logo: string; scale?: number; picks: number[] }> = [
  { key: '11', name: 'כאן 11', logo: '/home/channels/11.png', picks: [19, 21, 22] },
  { key: '12', name: 'קשת 12', logo: '/home/channels/12.jpg', picks: [13, 15, 16] },
  { key: '13', name: 'רשת 13', logo: '/home/channels/13.png', scale: 1.45, picks: [7, 8, 10] },
  { key: '14', name: 'ערוץ 14', logo: '/home/channels/14.png', picks: [1, 2, 4] },
]

type Geometry = {
  w: number
  h: number
  site: { x: number; y: number; w: number; h: number; logoH: number }
  ch: { y: number; w: number; h: number; numSize: number; nameSize: number }
  /** Channel box centres, left to right in SVG space (RTL reads 11 on the right). */
  chX: Record<ChannelKey, number>
  /** Openings between the channel boxes that the direct lines pass through. */
  gaps: number[]
  tile: { x0: number; y: number; w: number; step: number; h: number }
  band: { y: number; h: number; labelSize: number }
  siteSpread: [number, number]
}

const DESKTOP: Geometry = {
  w: 1000,
  h: 504,
  site: { x: 330, y: 24, w: 340, h: 104, logoH: 66 },
  ch: { y: 250, w: 150, h: 86, numSize: 36, nameSize: 15 },
  chX: { '14': 130, '13': 370, '12': 630, '11': 870 },
  gaps: [250, 500, 750],
  tile: { x0: 25, y: 410, w: 30, step: 40, h: 34 },
  band: { y: 384, h: 112, labelSize: 24 },
  siteSpread: [356, 644],
}

const PHONE: Geometry = {
  w: 360,
  h: 400,
  site: { x: 62, y: 16, w: 236, h: 80, logoH: 50 },
  ch: { y: 170, w: 74, h: 66, numSize: 26, nameSize: 10.5 },
  chX: { '14': 45, '13': 135, '12': 225, '11': 315 },
  gaps: [90, 180, 270],
  tile: { x0: 8, y: 308, w: 11, step: 14.5, h: 24 },
  band: { y: 290, h: 102, labelSize: 18 },
  siteSpread: [84, 276],
}

const tileCenter = (g: Geometry, i: number) => g.tile.x0 + i * g.tile.step + g.tile.w / 2

/** Bar heights (0..1) for the little chart drawn in each desktop tile. */
const barHeight = (i: number, k: number) => 0.3 + (((i * 37 + k * 53 + 11) % 10) / 10) * 0.6

function nearestGap(g: Geometry, x: number): number {
  return g.gaps.reduce((best, gx) => (Math.abs(gx - x) < Math.abs(best - x) ? gx : best), g.gaps[0]!)
}

/** Direct line: up from the tile, through the nearest opening between channels, into the site. */
function sitePath(g: Geometry, i: number): string {
  const x = tileCenter(g, i)
  const top = g.tile.y
  const gx = nearestGap(g, x)
  const mid = g.ch.y + g.ch.h / 2
  const sx = g.siteSpread[0] + ((g.siteSpread[1] - g.siteSpread[0]) * i) / (N - 1)
  const siteBottom = g.site.y + g.site.h
  return `M${x} ${top} C${x} ${top - 50} ${gx} ${g.ch.y + g.ch.h + 46} ${gx} ${mid} S${sx} ${siteBottom + 70} ${sx} ${siteBottom}`
}

/** Channel line: from a picked tile up into the bottom of the channel box. */
function channelPath(g: Geometry, i: number, key: ChannelKey, slot: number, slots: number): string {
  const x = tileCenter(g, i)
  const top = g.tile.y
  const spread = g.ch.w * 0.36
  const cx = g.chX[key] + (slots > 1 ? -spread / 2 + (spread * slot) / (slots - 1) : 0)
  const bottom = g.ch.y + g.ch.h
  return `M${x} ${top} C${x} ${top - 46} ${cx} ${bottom + 46} ${cx} ${bottom}`
}

/**
 * Like useReveal, but watches the diagram itself: it fades up as soon as it starts coming
 * into view. The huge top margin also counts a diagram already above the screen.
 * Without JS, or with reduced motion, nothing is hidden.
 */
function useDiagramReveal() {
  const sectionRef = useRef<HTMLElement | null>(null)
  const figureRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const section = sectionRef.current
    const figure = figureRef.current
    if (!section || !figure || section.getAttribute('data-rv') === 'in') return
    if (typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    section.setAttribute('data-rv', 'wait')
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        section.setAttribute('data-rv', 'in')
        observer.disconnect()
      },
      { rootMargin: '100000px 0px 0px 0px', threshold: 0.15 },
    )
    observer.observe(figure)
    return () => observer.disconnect()
  }, [])
  return { sectionRef, figureRef }
}

const pickedBy = (i: number) => CHANNELS.filter((c) => c.picks.includes(i)).map((c) => c.key)

export function DataFlowSection() {
  const { sectionRef, figureRef } = useDiagramReveal()
  const phone = useMediaQuery('(max-width: 640px)')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const g = phone ? PHONE : DESKTOP

  const [hasLogo, setHasLogo] = useState<Partial<Record<ChannelKey, boolean>>>({})

  // Logos are preloaded: a channel shows its number until its file has loaded
  // (an SVG <image> gives no error event to fall back on).
  useEffect(() => {
    let live = true
    for (const c of CHANNELS) {
      const img = new Image()
      img.onload = () => {
        if (live) setHasLogo((m) => ({ ...m, [c.key]: true }))
      }
      img.src = c.logo
    }
    return () => {
      live = false
    }
  }, [])

  const siteLogoW = (g.site.logoH * 116) / 38
  const logoPad = phone ? 7 : 12

  return (
    <section ref={sectionRef} className="hm-df" aria-labelledby="hm-df-h">
      <div className="hm-wrap">
        <div className="hm-df-head">
          <div className="hm-sec-title">
            <h2 id="hm-df-h">התמונה המלאה כל הזמן</h2>
          </div>
          <p className="hm-df-lead">
            ערוצי החדשות בוחרים להציג רק את הנתונים שמתאימים לסיפור שהם רוצים לספר באותו רגע.{' '}
            <span className="hm-df-nw">
              מערכת <b>מצב האומה</b>
            </span>{' '}
            מציגה
            את כל הנתונים ישירות מהמקורות הרשמיים, כדי שנוכל לראות את התמונה כולה בכל זמן.
          </p>
        </div>

        <figure ref={figureRef} className="hm-df-fig">
          <svg
            className="hm-df-svg"
            viewBox={`0 0 ${g.w} ${g.h}`}
            aria-hidden="true"
          >
            {/* Bottom layer: the public data */}
            <rect className="hm-df-band" x={0} y={g.band.y} width={g.w} height={g.band.h} rx={phone ? 10 : 14} />
            <text className="hm-df-layer" x={g.w / 2} y={g.band.y + g.band.h - (phone ? 20 : 24)} fontSize={g.band.labelSize}>
              מידע ציבורי
            </text>

            {/* Direct lines to the site, drawn first so the channel lines sit on top */}
            <g className="hm-df-lines">
              {Array.from({ length: N }, (_, i) => (
                <path
                  key={`s${i}`}
                  className="hm-df-l hm-df-l--site"
                  d={sitePath(g, i)}
                  pathLength={100}
                />
              ))}
              {CHANNELS.map((c) =>
                c.picks.map((i, j) => (
                  <path
                    key={`${c.key}-${i}`}
                    className="hm-df-l hm-df-l--ch"
                    d={channelPath(g, i, c.key, j, c.picks.length)}
                    pathLength={100}
                  />
                )),
              )}
            </g>

            {/* Data packets flowing up every line at once: blue to the site, dark to the channels */}
            {reducedMotion ? null : (
              <g className="hm-df-pulses">
                {Array.from({ length: N }, (_, i) => (
                  <path
                    key={`ps${i}`}
                    className="hm-df-pulse is-site"
                    d={sitePath(g, i)}
                    pathLength={100}
                    style={{ ['--d' as string]: `${-((i * 7) % 9) * 0.2}s` }}
                  />
                ))}
                {CHANNELS.map((c, ci) =>
                  c.picks.map((i, j) => (
                    <path
                      key={`pc${c.key}-${i}`}
                      className="hm-df-pulse"
                      d={channelPath(g, i, c.key, j, c.picks.length)}
                      pathLength={100}
                      style={{ ['--d' as string]: `${-((ci * 3 + j * 5) % 9) * 0.2}s` }}
                    />
                  )),
                )}
              </g>
            )}

            {/* Dataset tiles */}
            {Array.from({ length: N }, (_, i) => {
              const picked = pickedBy(i).length > 0
              const x = g.tile.x0 + i * g.tile.step
              return (
                <g key={`t${i}`} className={`hm-df-t${picked ? ' is-picked' : ''}`}>
                  <rect x={x} y={g.tile.y} width={g.tile.w} height={g.tile.h} rx={phone ? 2 : 4} />
                  {/* Three-bar chart icon, sized to the tile */}
                  {[0, 1, 2].map((k) => {
                    const pad = g.tile.w * 0.16
                    const slot = (g.tile.w - pad * 2) / 3
                    const bw = slot * 0.7
                    const inset = Math.max(3, g.tile.h * 0.18)
                    const bh = (g.tile.h - inset * 2) * barHeight(i, k)
                    return (
                      <rect
                        key={k}
                        className="hm-df-bar"
                        x={x + pad + k * slot + (slot - bw) / 2}
                        y={g.tile.y + g.tile.h - inset - bh}
                        width={bw}
                        height={bh}
                        rx={Math.min(1, bw / 3)}
                      />
                    )
                  })}
                </g>
              )
            })}

            {/* Middle layer: the channels */}
            {CHANNELS.map((c) => {
              const cx = g.chX[c.key]
              return (
                <g key={c.key} className="hm-df-ch">
                  <rect x={cx - g.ch.w / 2} y={g.ch.y} width={g.ch.w} height={g.ch.h} rx={phone ? 8 : 12} />
                  {!hasLogo[c.key] ? (
                    <>
                      <text className="hm-df-num" x={cx} y={g.ch.y + g.ch.h * (phone ? 0.5 : 0.52)} fontSize={g.ch.numSize}>
                        {c.key}
                      </text>
                      <text className="hm-df-name" x={cx} y={g.ch.y + g.ch.h - (phone ? 10 : 14)} fontSize={g.ch.nameSize}>
                        {c.name}
                      </text>
                    </>
                  ) : (
                    (() => {
                      const lw = (g.ch.w - logoPad * 2) * (c.scale ?? 1)
                      const lh = (g.ch.h - logoPad * 2) * (c.scale ?? 1)
                      return (
                        <image
                          className="hm-df-logo"
                          href={c.logo}
                          x={cx - lw / 2}
                          y={g.ch.y + g.ch.h / 2 - lh / 2}
                          width={lw}
                          height={lh}
                          preserveAspectRatio="xMidYMid meet"
                        />
                      )
                    })()
                  )}
                </g>
              )
            })}

            {/* Top layer: the site */}
            <g className="hm-df-site">
              <rect x={g.site.x} y={g.site.y} width={g.site.w} height={g.site.h} rx={phone ? 12 : 16} />
              <image
                href="/header-logo%203.svg"
                x={g.w / 2 - siteLogoW / 2}
                y={g.site.y + (g.site.h - g.site.logoH) / 2}
                width={siteLogoW}
                height={g.site.logoH}
              />
            </g>
          </svg>

          <figcaption className="hm-df-cap">
            <p className="hm-df-sr">
              כל אחד מארבעת ערוצי החדשות מציג רק חלק קטן מהנתונים הציבוריים. מצב האומה מציג את כולם, ישירות מהמקור.
            </p>
            <small className="hm-df-note">* המחשה. הבחירה המוצגת לכל ערוץ אינה מדידה בפועל.</small>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
