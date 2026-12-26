import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  chairName,
  cleanHeadline,
  checkHeadlineQuotes,
  retitleCommitteeDraft,
  closestSentences,
  notMksInHeadline,
  numbersInTranscript,
  cleanName,
  headlineQuotes,
  committeeFacts as facts27263,
  fitText,
  postTextLimit,
  sessionNames,
  committeeDraft,
  invitees,
  parseVotes,
  postSummary,
  protocolDate,
  sharedInitiator,
  type CommitteePart,
  type CommitteeSessionInput,
} from './socialDraftsCommittee.ts'
import { cardCommitteeName, committeeOnTwoRows, headlineLayout, headlineLines, keepNamesTogether, pickBackground } from '../components/share/committeeCardModel.ts'
import { platformLength } from './socialRedFlags.ts'

// Real protocol parts of session 27263 (30.11.2026, the Notion example): header, agenda, attendance,
// invitees, legal counsel and the four vote blocks.
const parts = JSON.parse(readFileSync(new URL('./socialDraftsCommittee.fixture.json', import.meta.url), 'utf8')) as CommitteePart[]

const attendees = Array.from({ length: 22 }, (_, i) => ({
  personId: 1000 + i,
  fullName: i === 0 ? 'גלעד קריב' : `חבר כנסת ${i}`,
  imageUrl: null,
}))

const input: CommitteeSessionInput = {
  sessionId: 27263,
  committeeId: 258,
  committeeName: 'הוועדה המיוחדת לדיון בהצעת חוק-יסוד: השפיטה (פ/59/26) והצעת חוק בתי המשפט (פ/102/26)',
  knessetNumber: 26,
  startAt: '2026-11-30T06:00:00+00:00',
  items: [
    { name: 'חוק-יסוד: השפיטה (תיקון מס׳ 4) (ביטול)', itemTypeDesc: 'הצעת חוק', statusDesc: 'הכנה לקריאה ראשונה', ordinal: 1 },
    { name: 'חוק בתי המשפט (תיקון מס\' 105) (ביטול), התשפ"ז-2026', itemTypeDesc: 'הצעת חוק', statusDesc: 'הכנה לקריאה ראשונה', ordinal: 2 },
  ],
  attendees,
  parts,
}

test('names lose dashes and bill codes', () => {
  assert.equal(cleanName(input.committeeName), 'הוועדה המיוחדת לדיון בהצעת חוק יסוד: השפיטה והצעת חוק בתי המשפט')
  assert.equal(cleanName(input.items[1]!.name), 'חוק בתי המשפט (תיקון מס\' 105) (ביטול)')
  // A code without brackets, spaced: "פ/ 48/26".
  assert.equal(
    cleanName('הוועדה המיוחדת לדיון בהצעת חוק היועץ המשפטי לממשלה (חוות דעת, ייצוג ופיקוח) (תיקון ביטול החוק) פ/ 48/26'),
    'הוועדה המיוחדת לדיון בהצעת חוק היועץ המשפטי לממשלה (חוות דעת, ייצוג ופיקוח) (תיקון ביטול החוק)',
  )
})

test('protocol header date, chair, initiator and invitees', () => {
  assert.equal(protocolDate(parts, null), '30.11.2026')
  assert.equal(protocolDate([], '2026-11-30T06:00:00+00:00'), '30.11.2026')
  assert.equal(chairName(parts), 'גלעד קריב')
  assert.equal(sharedInitiator(parts), 'ח"כ אפרת רייטן מרום')
  const guests = invitees(parts)
  assert.deepEqual(guests.ministers, ['שר החוץ ושר הפנים גדעון סער'])
  assert.deepEqual(guests.groups, ['משפחות שכולות'])
})

test('vote blocks: two bills passed 9 to 8, two revisions rejected 9 to 8', () => {
  assert.deepEqual(parseVotes(parts), [
    { favor: 9, against: 8, abstain: 0, passed: true, revision: false },
    { favor: 9, against: 8, abstain: 0, passed: true, revision: false },
    { favor: 8, against: 9, abstain: 0, passed: false, revision: true },
    { favor: 8, against: 9, abstain: 0, passed: false, revision: true },
  ])
})

// What the site's summary feature returns for this session (shape and wording as it writes them).
const SUMMARY =
  'בישיבה זו דנה הוועדה בהכנה לקריאה ראשונה של הצעות החוק לביטול התיקונים לחוק-יסוד: השפיטה ולחוק בתי המשפט. ' +
  'בהצבעה אושרו שתי ההצעות ברוב של 9 בעד מול 8 נגד – ובקשות הרוויזיה נדחו ב-9 מול 8.'

test('the post: short text plus source and session link, within X', () => {
  const post = 'בוועדה המיוחדת דנו בהצעות לביטול התיקונים לחוק-יסוד: השפיטה, ושתי ההצעות אושרו לקריאה ראשונה ברוב של 9 מול 8.'
  const draft = committeeDraft(input, { now: 0, summary: SUMMARY, post, headline: 'x', background: null })
  const [text, footer] = draft.body.split('\n\n')
  assert.equal(text, 'בוועדה המיוחדת דנו בהצעות לביטול התיקונים לחוק יסוד: השפיטה, ושתי ההצעות אושרו לקריאה ראשונה ברוב של 9 מול 8.')
  assert.equal(
    footer,
    'מקור: פרוטוקול הכנסת (30.11.2026)\nלפרוטוקול המלא ולנוכחות סביב שולחן הוועדה: https://www.stateofthenation.co.il/knesset/committees?knesset=26&committee=258&session=27263',
  )
  assert.equal(draft.post_type, 'knesset_committee_summary')
  assert.equal(draft.facts.ai.summary, SUMMARY)
  assert.deepEqual(draft.red_flags.issues, [])
})

test('no short text from the model: the summary, cut at a sentence to fit X', () => {
  const draft = committeeDraft(input, { now: 0, summary: SUMMARY, post: '', headline: 'x', background: null })
  assert.ok(platformLength(draft.body, 'x') <= 280, String(platformLength(draft.body, 'x')))
  assert.ok(draft.body.startsWith('בישיבת הוועדה המיוחדת'))
  assert.ok(!draft.red_flags.issues.some((i) => i.code === 'too_long'))
})

test('a post text the model left without a period gets one', () => {
  const draft = committeeDraft(input, { now: 0, summary: SUMMARY, post: 'בוועדה אושרו שתי ההצעות ברוב של 9 מול 8', headline: 'x', background: null })
  assert.ok(draft.body.startsWith('בוועדה אושרו שתי ההצעות ברוב של 9 מול 8.\n\n'))
})

test('room for the text next to the footer, and cutting to it', () => {
  // 280 less the two footer lines (the link counts 23) and the blank line.
  const limit = postTextLimit(facts27263(input))
  assert.ok(limit > 150 && limit < 190, String(limit))
  assert.equal(fitText('משפט ראשון. משפט שני ארוך מאוד.', 14), 'משפט ראשון.')
  assert.equal(fitText('מילה אחת שתיים שלוש ארבע', 16), 'מילה אחת שתיים…')
})

test('a number the protocol does not show is flagged for checking', () => {
  const draft = committeeDraft(input, { now: 0, summary: 'בישיבה זו הוצגו 450 הסתייגויות.', post: '', headline: 'x', background: null })
  assert.ok(draft.red_flags.issues.some((i) => i.code === 'unknown_number' && i.message.includes('450')))
})

test('summary and headline cleanup', () => {
  assert.equal(postSummary('בישיבה זו נדון חוק-יסוד - ב-2025.\nועוד', 'ועדת הכספים'), 'בישיבת ועדת הכספים נדון חוק יסוד, ב2025. ועוד')
  assert.equal(cleanHeadline('"הוועדה אישרה לקריאה ראשונה – ביטול התיקונים."\nעוד שורה'), 'הוועדה אישרה לקריאה ראשונה ביטול התיקונים')
  // A prefix letter stays on its number; other dashes become spaces.
  assert.equal(cleanHeadline('שירה עמיאל בן אבא: "העלות היא כ-68,000 שקלים בחודש"'), 'שירה עמיאל בן אבא: "העלות היא כ68,000 שקלים בחודש"')
  assert.equal(cleanHeadline('ח"כ כהן: "ב-2025 גויסו 500 איש"'), 'ח"כ כהן: "ב2025 גויסו 500 איש"')
  // A quote keeps its marks; ח"כ is not a quote.
  assert.equal(cleanHeadline('ח"כ כהן: "הצבא צריך עוד 10,000 חיילים".'), 'ח"כ כהן: "הצבא צריך עוד 10,000 חיילים"')
})

test('the card: committee, date, the headline from the summary, and a room photo', () => {
  const card = committeeDraft(input, { now: 0, summary: SUMMARY, post: '', headline: 'הוועדה אישרה את ביטול התיקונים', background: '/social/committee-backgrounds/a.jpg' }).visual.card
  assert.deepEqual(card, {
    kind: 'committee',
    committee: 'הוועדה המיוחדת לדיון בהצעת חוק יסוד: השפיטה והצעת חוק בתי המשפט',
    date: '30.11.2026',
    headline: 'הוועדה אישרה את ביטול התיקונים',
    background: '/social/committee-backgrounds/a.jpg',
    source: 'פרוטוקול הכנסת',
  })
  // No headline from the model: the first agenda item.
  const fallback = committeeDraft(input, { now: 0, summary: SUMMARY, post: '', headline: '', background: null }).visual.card
  assert.equal(fallback.headline, 'הצעת חוק יסוד: השפיטה (תיקון מס׳ 4) (ביטול)')
})

test('headline strips break between words; photos picked by session, the same each time', () => {
  assert.deepEqual(headlineLines('צעיר נעצר בחשד שתקף את חבר הכנסת', 14), ['צעיר נעצר בחשד', 'שתקף את חבר', 'הכנסת'])
  assert.equal(pickBackground(['.gitkeep'], 5), null)
  // At most three strips: the biggest size that fits, else the smallest with "…".
  assert.deepEqual(headlineLayout('תמונת מצב כוח האדם בצה"ל נדונה בוועדה').size, 80)
  const long = headlineLayout('מילה '.repeat(40).trim())
  assert.equal(long.lines.length, 3)
  assert.equal(long.size, 62)
  assert.ok(long.lines[2]!.endsWith('…'))
  const files = ['b.jpg', 'a.png', 'notes.txt']
  assert.equal(pickBackground(files, 1), '/social/committee-backgrounds/b.jpg')
  assert.equal(pickBackground(files, 2), '/social/committee-backgrounds/a.png')
})

test('names stay whole across headline lines', () => {
  const headline = 'חמד עמאר מול שירה עמיאל בן אבא: נתונים על פיטורים'
  const plain = headlineLines(headline, 25)
  assert.ok(plain[0]!.endsWith('עמיאל'), 'without protection the name breaks')
  const kept = headlineLines(keepNamesTogether(headline, ['שירה עמיאל בן אבא', 'חמד עמאר']), 25)
  assert.ok(kept.some((l) => l.includes('שירה\u00a0עמיאל\u00a0בן\u00a0אבא')), JSON.stringify(kept))
  // The session's speakers come without party or chair title, also by their last two words.
  const withSpeakers = {
    ...input,
    parts: [
      ...parts,
      { ordinal: 900, speaker_header: 'טלי גוטליב (עוצמה יהודית בראשות איתמר בן גביר)', body: '...' },
      { ordinal: 901, speaker_header: 'שר החוץ גדעון סער', body: '...' },
    ],
  }
  const names = sessionNames(withSpeakers)
  assert.ok(names.includes('גלעד קריב'))
  assert.ok(names.includes('טלי גוטליב'))
  assert.ok(names.includes('גדעון סער'))
  const card = committeeDraft(withSpeakers, { now: 0, summary: SUMMARY, post: '', headline: 'השר גדעון סער מול ח"כ גלעד קריב', background: null }).visual.card
  assert.equal(card.headline, 'השר גדעון\u00a0סער מול ח"כ גלעד\u00a0קריב')
})

test('headline quotes: found word for word, by the named speaker', () => {
  assert.deepEqual(headlineQuotes('ח"כ כהן מול השר לוי: "צה"ל צריך עוד חיילים"'), ['צה"ל צריך עוד חיילים'])
  // Punctuation, dashes and thousands commas do not matter; the chair's title does not either.
  const found = checkHeadlineQuotes('היו"ר גלעד קריב: "חברים אני מעלה להצבעה בהכנה לקריאה הראשונה"', parts)
  assert.deepEqual(found, [{ quote: 'חברים אני מעלה להצבעה בהכנה לקריאה הראשונה', status: 'found', speaker: 'היו"ר גלעד קריב' }])
  // "…" joins two pieces of one speaker's words.
  assert.equal(checkHeadlineQuotes('גלעד קריב: "מי בעד אישור הצעת החוק… ניגשים להצעה השנייה"', parts)[0]!.status, 'found')
})

test('headline quotes: not said, or said by someone else, is a red flag', () => {
  const draft = committeeDraft(input, { now: 0, summary: SUMMARY, post: '', headline: 'גלעד קריב: "החוק הזה יציל את הדמוקרטיה"', background: null })
  assert.equal(draft.facts.ai.quotes[0]!.status, 'not_found')
  assert.ok(draft.red_flags.issues.some((i) => i.code === 'quote_not_found' && i.severity === 'error'))
  const other = checkHeadlineQuotes('ח"כ טלי גוטליב: "מי בעד אישור הצעת החוק"', parts)
  assert.deepEqual(other, [{ quote: 'מי בעד אישור הצעת החוק', status: 'other_speaker', speaker: 'היו"ר גלעד קריב' }])
  // A headline without quotes has nothing to check.
  assert.deepEqual(checkHeadlineQuotes('הוועדה אישרה את שתי ההצעות', parts), [])
})

test('the AI text is not taken as known numbers, also after an edit', async () => {
  const { checkRedFlags } = await import('./socialRedFlags.ts')
  const draft = committeeDraft(input, { now: 0, summary: 'בישיבה זו הוצגו 450 הסתייגויות.', post: '', headline: 'x', background: null })
  const again = checkRedFlags(draft.body, { platform: 'x', facts: draft.facts })
  assert.ok(again.issues.some((i) => i.code === 'unknown_number' && i.message.includes('450')))
})

test('a long committee name takes two rows, the date beside it', () => {
  assert.equal(committeeOnTwoRows('ועדת הכספים'), false)
  assert.equal(committeeOnTwoRows('הוועדה המיוחדת למיגור הפשיעה והאלימות בחברה הערבית'), true)
})

test('ח"כ only for an MK who attended: a guest called ח"כ is a red flag', () => {
  const mks = [{ fullName: 'גלעד קריב' }, { fullName: 'אפרת רייטן מרום' }]
  assert.deepEqual(notMksInHeadline('ח"כ גלעד קריב: "מי בעד"', mks), [])
  assert.deepEqual(notMksInHeadline('ח"כ אפרת רייטן מרום מול ח"כ גלעד קריב: "..."', mks), [])
  assert.deepEqual(notMksInHeadline('ח"כ איילת עירון: "70% מהמשרתים"', mks), ['איילת עירון'])
  // A guest named with the organization, no title: nothing to flag.
  assert.deepEqual(notMksInHeadline('איילת עירון, פורום נשות המילואימניקים: "70% מהמשרתים"', mks), [])
  const draft = committeeDraft(input, { now: 0, summary: SUMMARY, post: '', headline: 'ח"כ איילת עירון: "מי בעד אישור הצעת החוק"', background: null })
  assert.ok(draft.red_flags.issues.some((i) => i.code === 'wrong_title' && i.message.includes('איילת עירון')))
})

test('numbers said in the transcript count as verified; others are still flagged', () => {
  const said = [...parts, { ordinal: 950, speaker_header: 'איילת עירון', body: 'אני רוצה לפתוח בנתון: 70% מהמשרתים, מעידים על פגיעה במוטיבציה.' }]
  assert.deepEqual(numbersInTranscript('70% מהמשרתים, ו450 בקשות', said), ['70'])
  const draft = committeeDraft({ ...input, parts: said }, { now: 0, summary: SUMMARY, post: 'בוועדה נאמר ש70% מהמשרתים מעידים על פגיעה, ו450 ביקשו לעזוב.', headline: 'x', background: null })
  const unknown = draft.red_flags.issues.find((i) => i.code === 'unknown_number')
  assert.ok(unknown && unknown.message.includes('450') && !unknown.message.includes('70'), unknown?.message)
})

test('a paraphrased quote: the flag shows the closest sentence really said, by that speaker', () => {
  const said = [
    ...parts,
    {
      ordinal: 960,
      speaker_header: 'היו"ר אורית פרקש הכהן',
      body: 'תודה רבה. אני באמת משוכנעת שמדובר בהסדר שהוא לא רק גרוע, אלא גם פוגע בצורה משמעותית מאוד בשלטון החוק וביסודות המשטר. נעבור לנושא הבא.',
    },
    { ordinal: 961, speaker_header: 'גור בליי', body: 'החוק הזה פוגע בעבודת הייעוץ המשפטי בכל המשרדים, ואני מציע לדון בזה שוב.' },
  ]
  const headline = 'היו"ר אורית פרקש הכהן: "החוק הזה פוגע בצורה משמעותית בשלטון החוק"'
  const [best] = closestSentences(headline, 'החוק הזה פוגע בצורה משמעותית בשלטון החוק', said, 3)
  assert.equal(best!.speaker, 'היו"ר אורית פרקש הכהן')
  assert.ok(best!.text.includes('פוגע בצורה משמעותית מאוד בשלטון החוק'), best!.text)
  const draft = committeeDraft({ ...input, parts: said }, { now: 0, summary: SUMMARY, post: '', headline, background: null })
  const flag = draft.red_flags.issues.find((i) => i.code === 'quote_not_found')
  assert.ok(flag && flag.message.includes('הכי קרוב בפרוטוקול, היו"ר אורית פרקש הכהן') && flag.message.includes('וביסודות המשטר'), flag?.message)
  // Quoting the real words passes.
  assert.equal(checkHeadlineQuotes('היו"ר אורית פרקש הכהן: "פוגע בצורה משמעותית מאוד בשלטון החוק וביסודות המשטר"', said)[0]!.status, 'found')
})

test('the date is the session\'s, not a date inside the committee name', () => {
  const header = [{ ordinal: 0, speaker_header: null, body: 'הוועדה המיוחדת לפיקוח על יישום חוק העמדה לדין בשל אירועי טבח 7 באוקטובר 2023\nפרוטוקול מס׳ 4\nמישיבת הוועדה\nיום שלישי, ט״ו בכסלו (24 בנובמבר 2026), שעה 10:00' }]
  assert.equal(protocolDate(header, '2026-11-24T08:00:00Z'), '24.11.2026')
  // Without a start time, the date in brackets, not the one in the name.
  assert.equal(protocolDate(header, null), '24.11.2026')
})

test('a long committee name drops its closing bracketed nickname on the card', () => {
  const name = 'הוועדה המיוחדת לפיקוח על יישום חוק העמדה לדין בשל אירועי טבח 7 באוקטובר 2023 (טבח שמחת תורה)'
  assert.equal(cardCommitteeName(name), 'הוועדה המיוחדת לפיקוח על יישום חוק העמדה לדין בשל אירועי טבח 7 באוקטובר 2023')
  assert.equal(cardCommitteeName('ועדת הכספים (מיוחדת)'), 'ועדת הכספים (מיוחדת)')
})

test('Amir rewrites the image headline: the card shows it and the quote is checked again', () => {
  const said = [...parts, { ordinal: 970, speaker_header: 'משה סעדה (הליכוד)', body: 'אתם רוצים לבטל חוק מאוד משמעותי שישבנו עליו למעלה מ-60 ישיבות? זה לא רציני.' }]
  const draft = committeeDraft({ ...input, parts: said }, { now: 0, summary: SUMMARY, post: '', headline: 'ח"כ משה סעדה: "אין מה למהר לבטל חוק משמעותי"', background: null })
  assert.equal(draft.facts.ai.quotes[0]!.status, 'not_found')
  assert.equal(draft.facts.ai.quotes[0]!.closest!.text, 'אתם רוצים לבטל חוק מאוד משמעותי שישבנו עליו למעלה מ-60 ישיבות?')
  // The real sentence, as the "replace" button puts it, shortened from the end: passes.
  const next = retitleCommitteeDraft(draft.facts, draft.visual.card, 'משה סעדה: "אתם רוצים לבטל חוק מאוד משמעותי שישבנו עליו למעלה מ-60 ישיבות"', { attendees: input.attendees, parts: said })
  assert.equal(next.facts.ai.quotes[0]!.status, 'found')
  assert.equal(next.facts.ai.headline, 'משה סעדה: "אתם רוצים לבטל חוק מאוד משמעותי שישבנו עליו למעלה מ60 ישיבות"')
  assert.ok(next.card.headline.includes('משה\u00a0סעדה'))
  assert.equal(next.facts.summary, undefined)
  assert.equal(next.facts.ai.summary, SUMMARY)
})
