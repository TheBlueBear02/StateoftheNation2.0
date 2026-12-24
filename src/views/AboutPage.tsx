'use client'

import { HomeHeader } from '../components/home/HomeHeader'
import { useReveal } from '../components/home/useReveal'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import '../components/home/home.css'
import './AboutPage.css'

const AUTHOR_SOCIALS = [
  {
    href: 'https://x.com/GabbaiAmir',
    name: null, // the icon already reads as X
    label: 'אמיר גבאי ב-X',
    icon: 'x-icon',
    viewBox: '0 0 19 19',
  },
  {
    href: 'https://www.linkedin.com/in/amir-gabbai-2ab485219',
    name: 'LinkedIn',
    label: 'אמיר גבאי בלינקדאין',
    icon: 'linkedin-icon',
    viewBox: '0 0 24 24',
  },
] as const

export function AboutPage() {
  const termLabel = useCurrentTermLabel()
  const reveal = useReveal<HTMLElement>()

  return (
    <div className="hm hm-about" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <section className="hm-ab-hero" aria-labelledby="about-title">
          <div className="hm-wrap">
            <div className="hm-ab-hero__grid">
              <div>
                <h1 id="about-title" className="hm-h1">
                  אודות<span className="hm-h1__dot">.</span>
                </h1>
                <p className="hm-ab-lead">
                  בעולם שבו ערוצי טלוויזיה משדרים חדשות ופרשנויות שסותרות אחת את השנייה, אלגוריטמים
                  חכמים ברשתות החברתיות קובעים לאיזה מידע ניחשף ולאיזה לא, ופוליטיקאים שמנסים לשכנע
                  אותנו שהמצב מצויין או גרוע לפי האינטרס האישי שלהם, קשה לדעת מה באמת המצב של המדינה.
                </p>
                <p className="hm-ab-text">
                  בדיוק בגלל זה החלטתי להקים את &quot;מצב האומה&quot;, פלטפורמה שבאמצעותה ניתן להבין מה
                  המצב של המדינה ישירות מהנתונים וללא פרשנויות ואינטרסים חבויים. באתר ניתן למצוא שלל
                  מדדים ונתונים עדכניים על משרדי הממשלה השונים, על הדמוגרפיה והכלכלה של ישראל ביחס
                  לנתוני העבר וגם צ&apos;אט של כל ההודעות של חברי הכנסת במקום אחד, הכנסצ&apos;אט!
                </p>
                <ul className="hm-points">
                  <li><span>ללא</span> <b>פוזיציות</b></li>
                  <li><span>ללא</span> <b>פרשנויות</b></li>
                  <li><span>100%</span> <b>נתונים</b></li>
                </ul>
              </div>
              <img
                className="hm-ab-hero__bear"
                src="/home/podium-bear.webp"
                alt=""
                width={803}
                height={1000}
              />
            </div>
          </div>
        </section>

        <section className="hm-ab-author" aria-labelledby="about-author">
          <div className="hm-wrap">
            <article ref={reveal} className="hm-ab-card hm-rise">
              <img
                className="hm-ab-card__photo"
                src="/images/my_image.png"
                alt="אמיר גבאי"
                width={515}
                height={510}
              />
              <div className="hm-ab-card__body">
                <h2 id="about-author">אמיר גבאי</h2>
                <p>
                  קוראים לי אמיר גבאי, אני סטודנט לכלכלה ומדע המדינה ואני יזמתי, עיצבתי ובניתי את האתר
                  לבד (ללא מימון של גורמים זרים, מבטיח) מתוך סקרנות ורצון לשפר את האופן שבו אנחנו
                  האזרחים, מנתחים את המצב של המדינה, מסיקים מסקנות ומגבשים את דעתנו הפוליטית, כדי נוכל
                  להפוך את המקום הזה למקום טוב יותר.
                </p>
                <ul className="hm-ab-socials">
                  {AUTHOR_SOCIALS.map((link) => (
                    <li key={link.href}>
                      <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label}>
                        <svg viewBox={link.viewBox} width={16} height={16} aria-hidden="true">
                          <use href={`/icons.svg#${link.icon}`} />
                        </svg>
                        {link.name ? <span dir="ltr">{link.name}</span> : null}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
