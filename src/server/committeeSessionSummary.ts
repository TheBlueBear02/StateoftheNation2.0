import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getServiceEnv } from '@/server/apiCommon'

/**
 * The AI summary of a committee session, shared by the committee page (its summary button, via
 * /api/knesset/committee-session-summary) and the social committee posts. Cached in
 * knesset_committee_session_transcripts.ai_summary, so a session is summarised once.
 */

export const OPENAI_MODEL = process.env.COMMITTEE_SUMMARY_MODEL?.trim() || 'gpt-4o-mini'
/** Soft cap for the model prompt. Long sessions keep start + end (votes). */
const MAX_TRANSCRIPT_CHARS = 55_000
/** Share of the budget reserved for the end of the sitting (votes live there). */
const TAIL_BUDGET_RATIO = 0.55

const SYSTEM_PROMPT = `אתה מסכם ישיבות ועדות בכנסת ישראל בעברית.

כתוב פסקת סיכום אחת קצרה בלבד (3–6 משפטים) לפי הכללים הבאים:
- התחל בדיוק במילים "בישיבה זו" ואז עבור מיד לנושא / סדר היום ולעיקרי הדיון
- אל תציין תאריך, יום בשבוע, שעה, תאריך עברי, מספר ישיבה או שם הוועדה בפתיחה — אלה כבר ידועים למשתמש
- התמקד בנקודות המהותיות מהדיון (מחלוקות, טענות מרכזיות, החלטות)
- אם היו הצבעות — ציין את נושא ההצבעה ואת התוצאה (בעד / נגד / נמנע / התקבל / נדחה / נדחו רביזיות) כפי שמופיע בתמליל
- אם לא היו הצבעות — אל תמציא; פשוט אל תזכיר הצבעות
- עובדתי בלבד מתוך הנתונים שסופקו, בלי השערות ובלי כותרת
- טון עיתונאי רגוע, בלי אימוג'י ובלי נקודות תבליט
- החזר רק את הפסקה`

type PartRow = {
  ordinal: number
  speaker_header: string | null
  body: string
}

export function getAdminClient(): SupabaseClient | null {
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = getServiceEnv()
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return null
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
}

function formatPartLine(part: PartRow): string | null {
  const header = (part.speaker_header ?? '').trim() || 'ללא כותרת'
  const body = (part.body ?? '').trim()
  if (!body && header === 'ללא כותרת') {
    return null
  }
  return `${header}:\n${body}`
}

const PARTS_PAGE_SIZE = 1000

export async function fetchAllSessionParts(
  client: SupabaseClient,
  sessionId: number,
): Promise<{ rows: PartRow[]; error: string | null }> {
  const rows: PartRow[] = []
  let from = 0
  for (;;) {
    const to = from + PARTS_PAGE_SIZE - 1
    const { data, error } = await client
      .from('knesset_committee_transcript_parts')
      .select('ordinal, speaker_header, body')
      .eq('session_id', sessionId)
      .order('ordinal', { ascending: true })
      .range(from, to)

    if (error) {
      return { rows: [], error: error.message }
    }

    const chunk = (data ?? []) as PartRow[]
    rows.push(...chunk)
    if (chunk.length < PARTS_PAGE_SIZE) {
      break
    }
    from += PARTS_PAGE_SIZE
  }
  return { rows, error: null }
}

/**
 * Prefer full transcript. If over the char budget, keep the opening (agenda /
 * early debate) and the closing (where votes usually sit), drop the middle.
 */
function buildTranscriptText(parts: PartRow[]): string {
  const lines: string[] = []
  for (const part of parts) {
    const line = formatPartLine(part)
    if (line) {
      lines.push(line)
    }
  }
  if (lines.length === 0) {
    return ''
  }

  const full = lines.join('\n\n')
  if (full.length <= MAX_TRANSCRIPT_CHARS) {
    return full
  }

  const separator = '…[אמצע התמליל קוצר — להלן סוף הישיבה]'
  const budget = Math.max(2_000, MAX_TRANSCRIPT_CHARS - separator.length - 4)
  const tailBudget = Math.floor(budget * TAIL_BUDGET_RATIO)
  const headBudget = budget - tailBudget

  let headEnd = 0
  let headLen = 0
  for (let i = 0; i < lines.length; i += 1) {
    const add = lines[i]!.length + (headEnd > 0 ? 2 : 0)
    if (headLen + add > headBudget) {
      break
    }
    headLen += add
    headEnd = i + 1
  }

  let tailStart = lines.length
  let tailLen = 0
  for (let i = lines.length - 1; i >= headEnd; i -= 1) {
    const add = lines[i]!.length + (tailStart < lines.length ? 2 : 0)
    if (tailLen + add > tailBudget) {
      break
    }
    tailLen += add
    tailStart = i
  }

  // Ensure we always keep some ending when the sitting is huge.
  if (tailStart >= lines.length && headEnd < lines.length) {
    tailStart = Math.max(headEnd, lines.length - 1)
  }

  const head = lines.slice(0, headEnd).join('\n\n')
  const tail = lines.slice(tailStart).join('\n\n')
  return [head, separator, tail].filter(Boolean).join('\n\n')
}

async function callOpenAiSummary(
  userMessage: string,
  system = SYSTEM_PROMPT,
  maxTokens = 420,
  json = false,
): Promise<string> {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim()
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY_MISSING')
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.3,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userMessage },
      ],
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(
      `OPENAI_HTTP_${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`,
    )
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>
  }
  const text = data.choices?.[0]?.message?.content?.trim() ?? ''
  if (!text) {
    throw new Error('EMPTY_SUMMARY')
  }
  return text
}

export type SessionSummaryResult =
  | {
      ok: true
      summary: string
      cached: boolean
      generatedAt?: string | null
      persisted?: boolean
      persistError?: string
    }
  | { ok: false; status: number; error: string }

/** The cached summary, or a new one from the transcript (saved for next time when the service key is set). */
export async function getCommitteeSessionSummary(
  supabase: SupabaseClient,
  sessionId: number,
  { committeeName = '', agenda: agendaFromClient = '' }: { committeeName?: string; agenda?: string } = {},
): Promise<SessionSummaryResult> {
  const { data: transcript, error: transcriptError } = await supabase
    .from('knesset_committee_session_transcripts')
    .select('id, ai_summary, ai_summary_at')
    .eq('session_id', sessionId)
    .maybeSingle()

  if (transcriptError) {
    return { ok: false, status: 500, error: transcriptError.message }
  }
  if (!transcript) {
    return { ok: false, status: 404, error: 'אין תמליל לישיבה זו' }
  }

  const cachedSummary =
    typeof transcript.ai_summary === 'string' ? transcript.ai_summary.trim() : ''
  if (cachedSummary) {
    return {
      ok: true,
      summary: cachedSummary,
      cached: true,
      generatedAt: transcript.ai_summary_at ?? null,
    }
  }

  const { rows, error: partsError } = await fetchAllSessionParts(
    supabase,
    sessionId,
  )

  if (partsError) {
    return { ok: false, status: 500, error: partsError }
  }

  if (rows.length === 0) {
    return { ok: false, status: 404, error: 'אין תמליל לישיבה זו' }
  }

  let agenda = agendaFromClient
  if (!agenda) {
    const agendaPart = rows.find((part) => {
      const header = (part.speaker_header ?? '').trim()
      return (
        header === 'סדר היום' ||
        header === 'סדר' ||
        header.startsWith('סדר היום') ||
        header.startsWith('סדר-היום')
      )
    })
    agenda = agendaPart?.body?.trim() ?? ''
  }

  const transcriptText = buildTranscriptText(rows)
  const userMessage = [
    committeeName ? `שם הוועדה: ${committeeName}` : null,
    agenda ? `סדר היום:\n${agenda}` : 'סדר היום: לא צוין במפורש',
    '',
    'תמליל הישיבה (חלקי/מקוצר אם ארוך):',
    transcriptText,
  ]
    .filter((line) => line != null)
    .join('\n')

  let summary: string
  try {
    summary = await callOpenAiSummary(userMessage)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'OPENAI_API_KEY_MISSING') {
      return { ok: false, status: 503, error: 'סיכום AI אינו זמין כרגע (חסר מפתח)' }
    }
    if (message === 'EMPTY_SUMMARY') {
      return { ok: false, status: 502, error: 'לא התקבל סיכום מהמודל' }
    }
    return { ok: false, status: 502, error: 'שגיאה ביצירת הסיכום' }
  }

  const admin = getAdminClient()
  if (!admin) {
    // Still return the summary this request, but it won't persist for next visitors.
    return {
      ok: true,
      summary,
      cached: false,
      persisted: false,
    }
  }

  const generatedAt = new Date().toISOString()
  const { error: saveError } = await admin
    .from('knesset_committee_session_transcripts')
    .update({
      ai_summary: summary,
      ai_summary_at: generatedAt,
      ai_summary_model: OPENAI_MODEL,
    })
    .eq('id', transcript.id)

  if (saveError) {
    return {
      ok: true,
      summary,
      cached: false,
      persisted: false,
      persistError: saveError.message,
    }
  }

  return {
    ok: true,
    summary,
    cached: false,
    persisted: true,
    generatedAt,
  }
}

function postPrompt(maxChars: number): string {
  return `אתה עורך הרשתות החברתיות של "מצב האומה", אתר נתונים ניטרלי על הכנסת והממשלה.
קיבלת תמליל של ישיבת ועדה בכנסת ואת הסיכום שלה. החזר JSON בלבד, בצורה {"headline": "...", "post": "..."}.

headline: הכותרת על התמונה של הפוסט.
• אנושית ואישית, באחת משתי הצורות:
  1. ציטוט ישיר קצר של דובר מרכזי שאמר בדיון משהו חשוב: שם הדובר, נקודתיים, והציטוט במירכאות. למשל: ח"כ פלוני: "המשרד לא העביר אף שקל מהתקציב"
  2. עימות בין שני צדדים, עם מה שכל צד טוען בפועל. למשל: השר אלמוני מול ח"כ פלוני: "התוכנית תפגע בעסקים הקטנים"
• העדף ציטוט מילולי מהתמליל. אם אין משפט קצר שמתאים, פרפרזה מדויקת של טענה מוחשית
• קונקרטית: מה נאמר בפועל, עם עובדה, מספר או טענה ברורה. אסור ניסוחים כלליים כמו "נתונים על", "דיון בנושא", "התייחס ל", "עדכון על"
• נאמנה לתמליל: בלי להמציא, בלי להוציא מהקשר, ושם הדובר כפי שמופיע בתמליל
• תואר נכון לפי רשימות הנוכחים והמוזמנים בתחילת התמליל: "ח"כ" רק לחבר כנסת שמופיע ברשימת חברי הכנסת, "השר" רק לשר. למוזמן כתוב את התפקיד או הארגון שלו בקצרה, למשל: איילת עירון, פורום נשות המילואימניקים: "...". אם אין ודאות, השם בלבד בלי תואר
• מובנת לגמרי לבד, למי שלא היה בדיון: כל מספר עם מה ומי הוא מודד (למשל לחייל אחד, למשק, לחודש, בסך הכול), ובלי "זה", "הוא" או "העלות" שלא ברור למה הם מתייחסים
• אם הציטוט לבד לא ברור, שים את ההקשר מחוץ למירכאות ולא תשנה את הציטוט. למשל (תבנית בלבד): [שם] על [הנושא המדויק]: "[ציטוט]"
• ניטרלית: בלי שיפוט ובלי מילים טעונות משלך, ובלי לקחת צד
• בין 11 ל 16 מילים כולל השם: מספיק כדי שהטענה תהיה מובנת לבד, וקצר מספיק לשלוש שורות. אם הציטוט קצר, הוסף לו את ההקשר שלו (על מה נאמר)
• בלי מקפים ובלי נקודה בסוף

post: הטקסט של הפוסט ב X.
• בין ${Math.round(maxChars * 0.88)} ל ${maxChars} תווים כולל רווחים. ${maxChars} היא מגבלה קשיחה; נצל כמעט את כל המקום. טקסט קצר מ ${Math.round(maxChars * 0.88)} תווים אינו מקובל
• שני משפטים: הראשון רקע, על מה הדיון ולמה הוא על סדר היום (איזה חוק, איזו בעיה, מה קרה), כך שגם מי שלא שמע על הנושא יבין. השני העיקר מהדיון, לפי הכללים הבאים
• אינפורמטיבי: עובדות מוחשיות מהדיון, ולא תיאור כללי של הנושא. לפחות שניים מאלה: מספר או נתון שהוצג, מי אמר מה (שם ותפקיד), מה הוחלט או הוצבע ובאיזה רוב, מה דרשו או הציעו
• שם הוועדה בדיוק כפי שקיבלת אותו ("שם הוועדה" בראש ההודעה). לוועדה מיוחדת עם שם ארוך מותר לקצר רק מהסוף, כך שיתחיל כמו המקור, למשל "הוועדה המיוחדת לדיון בהצעת חוק היועץ המשפטי לממשלה". אסור להחליף את השם בשם של ועדה אחרת או לקצר אותו לשם אחר (למשל "ועדת החוק")
• המשפט הראשון פותח בשם הוועדה. למשל (תבנית בלבד, בלי להעתיק ממנה תוכן): "ועדת [שם] דנה ב[נושא], [רקע קצר: מה החוק או הבעיה ולמה עכשיו]. [ח"כ או שר או מוזמן בשמו] [אמר / הציג / דרש] [מה בדיוק, עם נתון אם יש], ו[מה הוחלט]."
• אסור ניסוחים ריקים כמו "עסקו בנושא", "הצורך במענה הולם", "הדיון יימשך", "הועלו טענות", ו"דנו ב" בלי לומר מה בדיוק
• רק מה שמופיע בתמליל או בסיכום; מספרים ושמות בדיוק כפי שנאמרו, עם מה שהם מודדים (לחודש, לשנה, בסך הכול)
• בלי שיפוט משלך: אסור תארים כמו "מדאיג", "מטריד", "חמור", "דרמטי", "מזעזע", "משמעותי", "היסטורי". את העובדה בלבד; הערכה רק כציטוט עם שם מי שאמר אותה
• משפטים שלמים, עם נקודה בסוף
• עובדתי וניטרלי, טון עיתונאי רגוע, בלי אימוג'י, בלי האשטגים, בלי קישורים ובלי מקפים`
}

/**
 * The image headline (a speaker or a clash from the session) and a short post text that fits X,
 * from the transcript and its summary. One call; the drafter cleans both and checks the length.
 */
export async function committeePostText(input: {
  committeeName: string
  summary: string
  parts: Array<{ ordinal: number; speaker_header: string | null; body: string | null }>
  maxChars: number
}): Promise<{ headline: string; post: string }> {
  const rows = input.parts.map((p) => ({ ordinal: p.ordinal, speaker_header: p.speaker_header, body: p.body ?? '' }))
  const message = [
    `שם הוועדה: ${input.committeeName}`,
    `סיכום הישיבה:\n${input.summary}`,
    '',
    'תמליל הישיבה (חלקי/מקוצר אם ארוך):',
    buildTranscriptText(rows),
  ].join('\n')
  const text = await callOpenAiSummary(message, postPrompt(input.maxChars), 300, true)
  const data = JSON.parse(text) as { headline?: unknown; post?: unknown }
  return {
    headline: typeof data.headline === 'string' ? data.headline : '',
    post: typeof data.post === 'string' ? data.post : '',
  }
}

const HEADLINE_FIX_PROMPT = `אתה עורך הרשתות החברתיות של "מצב האומה", אתר נתונים ניטרלי על הכנסת והממשלה.
כתבת כותרת לתמונה של פוסט על ישיבת ועדה, אבל הציטוט שבה לא נאמר מילה במילה. קיבלת את הכותרת ורשימה של משפטים שנאמרו באמת בישיבה, כל אחד עם שם הדובר.
כתוב כותרת חדשה:
• הציטוט שבמירכאות חייב להיות רצף מילים מתוך אחד המשפטים ברשימה, בדיוק כפי שהוא כתוב שם. מותר לקצר אותו מההתחלה או מהסוף, אסור לשנות, להוסיף או להחליף מילה בתוכו
• שם הדובר מחוץ למירכאות, כפי שמופיע ליד המשפט. "ח"כ" רק אם הוא חבר כנסת, אחרת תפקיד או ארגון בקצרה, או השם בלבד
• אם צריך הקשר כדי להבין, שים אותו מחוץ למירכאות: [שם] על [נושא]: "[ציטוט]"
• בין 11 ל 16 מילים, ניטרלית, בלי מקפים ובלי נקודה בסוף
החזר JSON בלבד: {"headline": "..."}`

/**
 * A second try at the image headline when its quote was not said word for word: the model gets
 * the transcript's sentences closest to it, as said, and must quote one of them exactly.
 */
export async function committeeHeadlineFix(input: {
  headline: string
  sentences: Array<{ speaker: string; text: string }>
}): Promise<string> {
  const message = [
    `הכותרת הקודמת: ${input.headline}`,
    '',
    'משפטים שנאמרו בישיבה:',
    ...input.sentences.map((s, i) => `${i + 1}. ${s.speaker}: ${s.text}`),
  ].join('\n')
  const text = await callOpenAiSummary(message, HEADLINE_FIX_PROMPT, 120, true)
  const data = JSON.parse(text) as { headline?: unknown }
  return typeof data.headline === 'string' ? data.headline : ''
}
