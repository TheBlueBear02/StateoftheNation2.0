/**
 * Post types the Layer 3 drafter makes on its own (mirrors the Notion "Post Types" database for the
 * types that reached "Ready to Automate"). Each one says which site update starts it, where it goes,
 * which card it uses and how many drafts one run may add.
 *
 * Drafts only: nothing here publishes. Every draft waits in /admin/social for Amir to approve it.
 */

import type { SocialPlatform } from '../lib/socialRedFlags.ts'

export type SocialPostType = {
  key: string
  /** Hebrew label for the admin. */
  label: string
  /** What starts it: a site update (the drafter), or Amir by hand only. */
  trigger: { kind: 'site_update'; eventType: string } | { kind: 'manual' }
  /** What the admin picks when making one by hand: an index, a committee session, or nothing. */
  input: 'index' | 'session' | 'none'
  /** One line for the admin's type picker. */
  description: string
  platforms: SocialPlatform[]
  visual: { template: 'chart' | 'eras' | 'era_ends' | 'committee' | 'none'; formats: Array<'x'> }
  /** template: built from the data; ai: the site's AI summary (committee sessions). */
  text: { mode: 'template' | 'ai' }
  /** The type's page in the Notion "Post Types" database: text template, tone and approved example. */
  notion: string
  /** False while the type exists in Notion but the drafter does not make it yet. */
  automated: boolean
  /** False while it cannot be made from the admin yet. */
  available: boolean
  limits: {
    /** Most drafts one run adds, so a big pipeline run does not flood the tray. */
    perRun: number
    /** Site updates older than this are not drafted any more. */
    lookbackDays: number
  }
}

export const OFFICE_INDEX_UPDATE: SocialPostType = {
  key: 'office_index_update',
  label: 'עדכון נתון אחרון',
  description: 'הנתון האחרון של המדד, השינוי לעומת התקופה הקודמת והמגמה',
  trigger: { kind: 'site_update', eventType: 'office-kpis' },
  input: 'index',
  platforms: ['x'],
  visual: { template: 'chart', formats: ['x'] },
  text: { mode: 'template' },
  notion: 'https://app.notion.com/p/43a684c504928115ba48e0e932e0208f',
  automated: true,
  available: true,
  limits: { perRun: 5, lookbackDays: 7 },
}

/** Not in Notion yet: made by hand only, from the admin. */
export const OFFICE_INDEX_ERAS: SocialPostType = {
  key: 'office_index_eras',
  label: 'השוואת תקופות שרים',
  description: 'ממוצע המדד בתקופת כל אחד מהשרים האחרונים במשרד, והשינוי בתקופה הנוכחית',
  trigger: { kind: 'manual' },
  input: 'index',
  platforms: ['x'],
  visual: { template: 'eras', formats: ['x'] },
  text: { mode: 'template' },
  notion: '',
  automated: false,
  available: true,
  limits: { perRun: 1, lookbackDays: 0 },
}

/** Not in Notion yet: made by hand only, from the admin. For stock figures such as the debt. */
export const OFFICE_INDEX_ERA_ENDS: SocialPostType = {
  key: 'office_index_era_ends',
  label: 'השוואת סוף תקופות שרים',
  description: 'ערך המדד בסוף התקופה של כל אחד מהשרים האחרונים, למדדים כמו החוב שבהם חשוב הערך בסוף התקופה ולא הממוצע',
  trigger: { kind: 'manual' },
  input: 'index',
  platforms: ['x'],
  visual: { template: 'era_ends', formats: ['x'] },
  text: { mode: 'template' },
  notion: '',
  automated: false,
  available: true,
  limits: { perRun: 1, lookbackDays: 0 },
}

/** Made by hand only (for now): the site's AI summary of a session, with a room photo card. */
export const KNESSET_COMMITTEE_SUMMARY: SocialPostType = {
  key: 'knesset_committee_summary',
  label: 'ציטוט מהועדה',
  description: 'ציטוט מהדיון על תמונת חדר הוועדה, עם סיכום הדיון מהאתר (AI)',
  trigger: { kind: 'manual' },
  input: 'session',
  platforms: ['x'],
  visual: { template: 'committee', formats: ['x'] },
  text: { mode: 'ai' },
  notion: 'https://app.notion.com/p/43c684c5049281c1b0cfda79e0522d1d',
  automated: false,
  available: true,
  limits: { perRun: 3, lookbackDays: 7 },
}

export const SOCIAL_POST_TYPES: SocialPostType[] = [OFFICE_INDEX_UPDATE, OFFICE_INDEX_ERAS, OFFICE_INDEX_ERA_ENDS, KNESSET_COMMITTEE_SUMMARY]

/**
 * What the admin's "פוסט חדש" offers, step by step: a category, a type in it, then the draft.
 * `free` is the plain manual post (no type, the editor's own form). New categories go here.
 */
export type SocialPostCategory = {
  key: string
  label: string
  description: string
  types: SocialPostType[]
  free?: boolean
}

export const SOCIAL_POST_CATEGORIES: SocialPostCategory[] = [
  {
    key: 'index',
    label: 'פוסט מדד',
    description: 'פוסט על מדד מדשבורד הממשלה, עם תמונת גרף',
    types: [OFFICE_INDEX_UPDATE, OFFICE_INDEX_ERAS, OFFICE_INDEX_ERA_ENDS],
  },
  {
    key: 'knesset',
    label: 'פוסט כנסת',
    description: 'פוסטים מנתוני הכנסת',
    types: [KNESSET_COMMITTEE_SUMMARY],
  },
  { key: 'free', label: 'טקסט חופשי', description: 'פוסט שכותבים בעצמכם, בלי תמונה', types: [], free: true },
]

export function socialPostType(key: string): SocialPostType | undefined {
  return SOCIAL_POST_TYPES.find((t) => t.key === key)
}

export function socialPostTypeLabel(key: string): string {
  if (key === 'manual') return 'ידני'
  return socialPostType(key)?.label ?? key
}
