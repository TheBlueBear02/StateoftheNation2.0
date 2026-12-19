/**
 * PLACEHOLDER — the DB has no committee vote results yet.
 * Everything here is example data from the r7 prototype and is labelled as such
 * on the page. Replace with a real query once committee votes are collected.
 */
type ExampleVote = {
  committee: string
  when: string
  title: string
  yes: number
  no: number
  abstain: number
  outcome: 'אושר' | 'נדחה'
}

const EXAMPLE_VOTES: ExampleVote[] = [
  { committee: 'ועדת הכספים', when: 'היום', title: 'אישור תקנות … — שנת הכספים 2027', yes: 9, no: 5, abstain: 1, outcome: 'אושר' },
  { committee: 'ועדת חוץ וביטחון', when: '14.12', title: 'הצעת חוק … (תיקון) — קריאה ראשונה והכנה לדיון במליאה', yes: 10, no: 4, abstain: 1, outcome: 'אושר' },
  { committee: 'הוועדה המסדרת', when: '14.12', title: 'הצעת החלטה בעניין … — אישור', yes: 5, no: 6, abstain: 0, outcome: 'נדחה' },
  { committee: 'ועדת שוויון חברתי־כלכלי', when: '11.12', title: 'הצעת חוק … — הכנה לקריאה שנייה ושלישית', yes: 6, no: 3, abstain: 2, outcome: 'אושר' },
]

export function CommitteeVotesPlaceholder() {
  return (
    <div className="hm-cv" aria-labelledby="hm-cv-h" data-example-data="true">
      <h3 id="hm-cv-h">
        הצבעות אחרונות בוועדות<small>נתוני דוגמה — הנתונים יתווספו בהמשך</small>
      </h3>
      <ul>
        {EXAMPLE_VOTES.map((v) => (
          <li key={`${v.committee}-${v.title}`}>
            <div className="hm-cv__h">
              <b>{v.committee}</b>
              <time>{v.when}</time>
            </div>
            <div className="hm-cv__t" title={v.title}>
              {v.title}
            </div>
            <div className="hm-cv__v">
              <span className="hm-cv__bar" role="img" aria-label={`בעד ${v.yes}, נגד ${v.no}, נמנעו ${v.abstain}`}>
                {v.yes > 0 ? <i style={{ flex: v.yes }} /> : null}
                {v.no > 0 ? <i className="is-no" style={{ flex: v.no }} /> : null}
                {v.abstain > 0 ? <i className="is-abs" style={{ flex: v.abstain }} /> : null}
              </span>
              <span className="hm-cv__n" aria-hidden="true">
                <em>{v.yes}</em>
                <em className="is-no">{v.no}</em>
                <em className="is-abs">{v.abstain}</em>
              </span>
              <span className="hm-cv__o">{v.outcome}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="hm-cv__leg">
        <span>בעד</span>
        <span className="is-no">נגד</span>
        <span className="is-abs">נמנעו</span>
      </p>
    </div>
  )
}
