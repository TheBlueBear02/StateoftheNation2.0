'use client'

import { useReveal } from './useReveal'

/** John Adams, closing argument in the Boston Massacre trials, December 1770 (our translation). */
const QUOTE = {
  lead: 'עובדות הן דבר עיקש',
  rest: 'ויהיו אשר יהיו משאלותינו, נטיותינו או תכתיבי יצרינו, אין בכוחם לשנות את מצב העובדות והראיות.',
  author: 'ג׳ון אדמס',
  role: 'נשיאה השני של ארצות הברית',
}

/** Homepage quote: large text on the right, the bear at the podium on the left. */
export function QuoteSection() {
  const reveal = useReveal<HTMLElement>()
  return (
    <section ref={reveal} className="hm-qt" aria-label="ציטוט">
      <div className="hm-wrap hm-qt-grid">
        <figure className="hm-qt-fig">
          <blockquote>
            <p>
              <span className="hm-qt-lead">”{QUOTE.lead}</span> {QUOTE.rest}“
            </p>
          </blockquote>
          <figcaption>
            <b>{QUOTE.author}</b>
            <span>{QUOTE.role}</span>
          </figcaption>
        </figure>
        <img className="hm-qt-img" src="/home/podium-bear.webp" alt="" width={803} height={1000} loading="lazy" />
      </div>
    </section>
  )
}
