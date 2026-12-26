'use client'

import { SOCIAL_POST_CATEGORIES, type SocialPostCategory, type SocialPostType } from '@/content/socialPostTypes'

/**
 * The first two steps of "פוסט חדש": a category (index posts, Knesset posts, free text), then a
 * post type in it. Types that cannot be made by hand yet show as "בקרוב".
 */
export function NewPostSteps({
  category,
  type,
  onCategory,
  onType,
}: {
  category: SocialPostCategory
  type: SocialPostType | null
  onCategory: (category: SocialPostCategory) => void
  onType: (type: SocialPostType) => void
}) {
  return (
    <>
      <section className="sc-step sc-gap">
        <h3>
          <span className="sc-step__n">1</span>קטגוריה
        </h3>
        <div className="sc-choices" role="radiogroup" aria-label="קטגוריה">
          {SOCIAL_POST_CATEGORIES.map((c) => {
            const open = c.free || c.types.some((t) => t.available)
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={c.key === category.key}
                disabled={!open}
                className="sc-choice"
                onClick={() => onCategory(c)}
              >
                <strong>
                  {c.label}
                  {open ? null : <em> בקרוב</em>}
                </strong>
                <span>{c.description}</span>
              </button>
            )
          })}
        </div>
      </section>

      {category.free ? null : (
        <section className="sc-step">
          <h3>
            <span className="sc-step__n">2</span>סוג הפוסט
          </h3>
          <div className="sc-choices" role="radiogroup" aria-label="סוג הפוסט">
            {category.types.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={t.key === type?.key}
                disabled={!t.available}
                className="sc-choice"
                onClick={() => onType(t)}
              >
                <strong>
                  {t.label}
                  {t.available ? null : <em> בקרוב</em>}
                </strong>
                <span>{t.description}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
