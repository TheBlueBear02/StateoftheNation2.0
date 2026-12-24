import {
  OFFICE_KPI_DOCUMENTS,
  OFFICE_KPI_SOURCES,
  type OfficeKpiDocumentSpec,
  type OfficeKpiSource,
} from '../content/officeKpiSources.ts'

export type SourceKind = 'api' | 'document' | 'manual' | 'link'

export type SourceItem = {
  kind: SourceKind
  /** Short name of the source. */
  title: string
  /** One line on what the pipeline does with it. */
  detail: string | null
  url: string | null
  /** The source the nightly pipeline reads today. */
  active: boolean
}

export type KpiSources = {
  source: OfficeKpiSource | null
  document: OfficeKpiDocumentSpec | null
  items: SourceItem[]
}

const API_NAME: Record<string, string> = {
  cbs_series: 'API הלמ״ס, סדרות',
  cbs_price: 'API הלמ״ס, מדדי מחירים',
  obudget: 'מפתח התקציב (obudget)',
  datagov: 'data.gov.il',
  worldbank: 'API הבנק העולמי',
  boi_sdmx: 'API בנק ישראל (SDMX)',
}

function str(v: unknown): string | null {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : null
}

/** The endpoint an API adapter calls, built the same way the Python adapter builds it. */
export function apiUrl(s: OfficeKpiSource, year = new Date().getFullYear()): string | null {
  const p = s.params
  switch (s.family) {
    case 'cbs_series':
      return str(p.id) ? `https://apis.cbs.gov.il/series/data/list?id=${str(p.id)}&format=json` : null
    case 'cbs_price':
      return str(p.id) ? `https://api.cbs.gov.il/index/data/price?id=${str(p.id)}&format=json` : null
    case 'obudget': {
      const code = Array.isArray(p.codes) ? str(p.codes[0]) : null
      return code ? `https://next.obudget.org/i/budget/${code}/${year}` : null
    }
    case 'datagov':
      return str(p.resource_id)
        ? `https://data.gov.il/api/3/action/datastore_search?resource_id=${str(p.resource_id)}&limit=5`
        : null
    case 'worldbank':
      return str(p.indicator)
        ? `https://api.worldbank.org/v2/country/${str(p.country) ?? 'IL'}/indicator/${str(p.indicator)}?format=json`
        : null
    case 'boi_sdmx':
      return 'https://edge.boi.gov.il/FusionDataBrowser/'
    default:
      return null
  }
}

function apiDetail(s: OfficeKpiSource): string | null {
  const p = s.params
  switch (s.family) {
    case 'cbs_series':
    case 'cbs_price':
      return str(p.id) ? `סדרה ${str(p.id)}` : null
    case 'obudget':
      return Array.isArray(p.codes) ? `סעיף ${p.codes.join(', ')}` : null
    case 'datagov':
      return str(p.metric)
    case 'worldbank':
      return str(p.indicator)
    case 'boi_sdmx':
      return [str(p.deficit_series), str(p.gdp_series)].filter(Boolean).join(' / ') || null
    default:
      return null
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Host, plus the file name when the link is a file (two editions on one host stay apart). */
export function linkTitle(url: string): string {
  const host = hostOf(url)
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? ''
    if (/\.(pdf|xlsx?|csv|pptx?)$/i.test(last)) return `${host} · ${decodeURIComponent(last)}`
  } catch {
    /* not a URL */
  }
  return host
}

/** Every source known for one index: what the pipeline reads, and the reference links. */
export function sourcesFor(registryKey: number | null, dbSource: string | null = null): KpiSources {
  const s = registryKey == null ? null : (OFFICE_KPI_SOURCES.find((x) => x.key === registryKey) ?? null)
  const doc = s?.docKey ? (OFFICE_KPI_DOCUMENTS[s.docKey] ?? null) : null
  const items: SourceItem[] = []

  if (s) {
    if (s.family in API_NAME) {
      items.push({ kind: 'api', title: API_NAME[s.family]!, detail: apiDetail(s), url: apiUrl(s), active: true })
    } else if (s.family === 'document') {
      if (doc) {
        items.push({
          kind: 'document',
          title: doc.title,
          detail:
            doc.pages.length > 0
              ? 'הצינור מחפש מהדורה חדשה בעמוד הזה ומחלץ ממנה את הערך'
              : 'הצינור מוריד את המהדורות הידועות ומחלץ מהן את הערך',
          url: doc.pages[0] ?? doc.seedUrls[0] ?? null,
          active: true,
        })
      } else {
        items.push({
          kind: 'document',
          title: s.docKey ?? 'מסמך',
          detail: 'המסמך עוד לא מוגדר ב־documents.yaml, לכן הצינור מדלג עליו',
          url: null,
          active: false,
        })
      }
    } else if (s.family === 'curated') {
      items.push({
        kind: 'manual',
        title: 'סדרה ידנית בקוד',
        detail: `curated_series.yaml${str(s.params.series) ? ` · ${str(s.params.series)}` : ''}. מתעדכן רק כשמישהו מוסיף ערך`,
        url: null,
        active: true,
      })
    } else {
      items.push({
        kind: 'manual',
        title: 'אין חיבור אוטומטי',
        detail: 'הצינור לא בודק את המדד הזה. ערכים חדשים נכנסים ידנית',
        url: null,
        active: false,
      })
    }
  }

  const seen = new Set(items.map((i) => i.url).filter(Boolean))
  const addLink = (url: string | null, detail: string) => {
    if (!url || seen.has(url)) return
    seen.add(url)
    items.push({ kind: 'link', title: linkTitle(url), detail, url, active: false })
  }
  addLink(s?.currentSource ?? null, 'המקור שממנו נלקחו הנתונים שבאתר')
  addLink(dbSource, 'המקור שמוצג באתר')
  for (const u of doc?.seedUrls ?? []) addLink(u, 'מהדורה ידועה שהצינור יכול להוריד')

  return { source: s, document: doc, items }
}
