/** Auto-derived from Layer 1 kpi_sources.yaml — re-run extract when registry changes. */
export type OfficeKpiRegistryRelease = {
  window?: string
  year_offset?: number
  min_lag_days?: number
  max_lag_days?: number
  check_every_days?: number
}

export type OfficeKpiRegistryEntry = {
  key: number
  name: string
  office: string
  kind: string
  frequency: 'yearly' | 'monthly'
  adapterFamily: string
  /** True when an adapter is registered in ADAPTERS today. */
  automated: boolean
  release: OfficeKpiRegistryRelease
  labelRule: string
  tier: string
}

export const OFFICE_KPI_IMPLEMENTED_FAMILIES = ["boi_sdmx", "cbs_price", "cbs_series", "curated", "datagov", "document", "obudget", "shkifut", "worldbank"] as const

export const OFFICE_KPI_REGISTRY: OfficeKpiRegistryEntry[] = [
  {
    "key": 1,
    "name": "פיגועים",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "monthly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "min_lag_days": 3,
      "max_lag_days": 30,
      "check_every_days": 2
    },
    "labelRule": "month_end",
    "tier": "C"
  },
  {
    "key": 2,
    "name": "רצח בחברה הערבית",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "12-28..02-15",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 14,
    "name": "נרצחים בפיגועים",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "monthly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "min_lag_days": 3,
      "max_lag_days": 30,
      "check_every_days": 2
    },
    "labelRule": "month_end",
    "tier": "C"
  },
  {
    "key": 18,
    "name": "רצח נשים",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 63,
    "name": "נרצחים",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "12-01..03-31",
      "year_offset": 0,
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 19,
    "name": "תיקים במשטרה",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 20,
    "name": "גניבות רכב",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 38,
    "name": "אמון במשטרה",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "11-15..02-28",
      "year_offset": 0,
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 3,
    "name": "חלוקת כלי נשק",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "01-01..12-31",
      "check_every_days": 30
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 21,
    "name": "כוח אדם במשטרה",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 22,
    "name": "תקציב",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 39,
    "name": "מעצרים פליליים",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 40,
    "name": "מתנדבי המשטרה",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 90,
    "name": "שיעור הפשיעה",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 91,
    "name": "פריצות לבתים",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 92,
    "name": "שוטרים שעזבו את המשטרה",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 93,
    "name": "סחיטה ודמי חסות",
    "office": "המשרד לביטחון לאומי",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 94,
    "name": "דוחות תנועה",
    "office": "המשרד לביטחון לאומי",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 26,
    "name": "תאונות דרכים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 95,
    "name": "תאונות דרכים חמורות",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "05-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "C"
  },
  {
    "key": 28,
    "name": "מספר כלי רכב",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "03-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 29,
    "name": "כלי רכב חשמליים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "datagov",
    "automated": true,
    "release": {
      "window": "01-05..01-31",
      "check_every_days": 1
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 30,
    "name": "נוסעים בנתב\"ג",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "monthly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "min_lag_days": 3,
      "max_lag_days": 35,
      "check_every_days": 2
    },
    "labelRule": "month_start",
    "tier": "B"
  },
  {
    "key": 31,
    "name": "נסיעות באוטובסים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "07-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 34,
    "name": "נוסעים ברכבת",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "03-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 36,
    "name": "הרוגים בתאונות דרכים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "06-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 24,
    "name": "תקציב",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 27,
    "name": "תקציב התחבורה הציבורית",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 32,
    "name": "מחיר הדלק",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "12-24..02-15",
      "year_offset": -1,
      "check_every_days": 2
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 33,
    "name": "תקציב בטיחות בדרכים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 37,
    "name": "תקציב תשתיות כבישים",
    "office": "משרד התחבורה והבטיחות בדרכים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 35,
    "name": "זכאים לתעודת בגרות",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "06-01..12-31",
      "year_offset": 2,
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 41,
    "name": "מספר תלמידים בכיתה",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "shkifut",
    "automated": true,
    "release": {
      "window": "08-01..03-31",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A'"
  },
  {
    "key": 43,
    "name": "מספר תלמידים בישראל",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "shkifut",
    "automated": true,
    "release": {
      "window": "08-01..03-31",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A'"
  },
  {
    "key": 44,
    "name": "בוגרי תואר ראשון",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "06-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 45,
    "name": "בוגרי תואר שלישי",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "06-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 46,
    "name": "תלמידים בחינוך החרדי",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "shkifut",
    "automated": true,
    "release": {
      "window": "08-01..03-31",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A'"
  },
  {
    "key": 62,
    "name": "נושרים ממערכת החינוך",
    "office": "משרד החינוך",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "08-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 25,
    "name": "תקציב",
    "office": "משרד החינוך",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 42,
    "name": "עלות לתלמיד",
    "office": "משרד החינוך",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "shkifut",
    "automated": true,
    "release": {
      "window": "08-01..03-31",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A'"
  },
  {
    "key": 47,
    "name": "שכר מורים",
    "office": "משרד החינוך",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "01-01..12-31",
      "check_every_days": 30
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 48,
    "name": "חמש יחידות מתמטיקה",
    "office": "משרד החינוך",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "shkifut",
    "automated": true,
    "release": {
      "window": "07-01..12-31",
      "year_offset": 0,
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A'"
  },
  {
    "key": 49,
    "name": "סגל בכיר באוניברסיטאות",
    "office": "משרד החינוך",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "06-01..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 53,
    "name": "אינפלציה",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "window": "01-08..01-20",
      "check_every_days": 1
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 54,
    "name": "צמיחה",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-15..04-30",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 56,
    "name": "מחירי הדירות",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "monthly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "min_lag_days": 35,
      "max_lag_days": 60,
      "check_every_days": 1
    },
    "labelRule": "month_start",
    "tier": "A"
  },
  {
    "key": 57,
    "name": "שוויון",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "11-15..03-31",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 58,
    "name": "שכר ממוצע",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-15..04-30",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 60,
    "name": "אחוז אבטלה",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-15..04-30",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 61,
    "name": "תמ\"ג לנפש",
    "office": "משרד האוצר",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "worldbank",
    "automated": true,
    "release": {
      "window": "06-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 50,
    "name": "תקציב",
    "office": "משרד האוצר",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 51,
    "name": "עודף/גירעון",
    "office": "משרד האוצר",
    "kind": "policy",
    "frequency": "monthly",
    "adapterFamily": "boi_sdmx",
    "automated": true,
    "release": {
      "min_lag_days": 5,
      "max_lag_days": 120,
      "check_every_days": 1
    },
    "labelRule": "month_start",
    "tier": "A"
  },
  {
    "key": 52,
    "name": "יחס חוב תוצר",
    "office": "משרד האוצר",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "03-01..05-31",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 55,
    "name": "החוב הממשלתי",
    "office": "משרד האוצר",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "document",
    "automated": true,
    "release": {
      "window": "03-01..05-31",
      "check_every_days": 3
    },
    "labelRule": "yearly_jan1",
    "tier": "B"
  },
  {
    "key": 59,
    "name": "תקציב המדינה",
    "office": "משרד האוצר",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 23,
    "name": "תקציב",
    "office": "משרד הביטחון",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 70,
    "name": "תקציב",
    "office": "משרד ראש הממשלה",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 71,
    "name": "תקציב",
    "office": "משרד האנרגיה והתשתיות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 72,
    "name": "תקציב",
    "office": "משרד הכלכלה והתעשייה",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 73,
    "name": "תקציב",
    "office": "משרד המורשת, החוסן הלאומי והלכידות החברתית",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 74,
    "name": "תקציב",
    "office": "משרד החדשנות, המדע והטכנולוגיה",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 75,
    "name": "תקציב",
    "office": "משרד החקלאות וביטחון המזון",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 76,
    "name": "תקציב",
    "office": "משרד המנהלות וההתיישבות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 77,
    "name": "תקציב",
    "office": "משרד הבריאות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 79,
    "name": "תקציב",
    "office": "משרד המשפטים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 80,
    "name": "תקציב",
    "office": "משרד העלייה, הקליטה והתפוצות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 81,
    "name": "תקציב",
    "office": "משרד החוץ",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 82,
    "name": "תקציב",
    "office": "משרד התיירות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 83,
    "name": "תקציב",
    "office": "המשרד להגנת הסביבה",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 84,
    "name": "תקציב",
    "office": "משרד העבודה והרווחה",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 85,
    "name": "תקציב",
    "office": "משרד התרבות והספורט",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 86,
    "name": "תקציב",
    "office": "משרד התקשורת",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 87,
    "name": "תקציב",
    "office": "משרד הבינוי והשיכון",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 96,
    "name": "עליית שכר הדירה",
    "office": "משרד הבינוי והשיכון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "window": "01-08..01-20",
      "check_every_days": 1
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 97,
    "name": "התחלות בנייה",
    "office": "משרד הבינוי והשיכון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "02-01..04-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 98,
    "name": "גמר בנייה",
    "office": "משרד הבינוי והשיכון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "02-01..04-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 99,
    "name": "חודשי היצע",
    "office": "משרד הבינוי והשיכון",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "02-01..04-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 100,
    "name": "משך בניית דירה",
    "office": "משרד הבינוי והשיכון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "02-01..06-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 88,
    "name": "תקציב",
    "office": "משרד הפנים",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 89,
    "name": "תקציב",
    "office": "המשרד לשירותי דת",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "obudget",
    "automated": true,
    "release": {
      "window": "03-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 101,
    "name": "כניסות תיירים",
    "office": "משרד התיירות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-01..02-28",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 102,
    "name": "יציאות ישראלים לחו\"ל",
    "office": "משרד התיירות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-01..02-28",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 103,
    "name": "לינות בבתי מלון",
    "office": "משרד התיירות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-15..03-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 104,
    "name": "תפוסת חדרים במלונות",
    "office": "משרד התיירות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-15..03-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 105,
    "name": "תוחלת חיים בלידה",
    "office": "משרד הבריאות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "worldbank",
    "automated": true,
    "release": {
      "window": "06-15..12-31",
      "year_offset": 2,
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 106,
    "name": "תמותת תינוקות",
    "office": "משרד הבריאות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "05-01..12-31",
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 107,
    "name": "הוצאה לאומית לבריאות",
    "office": "משרד הבריאות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "01-01..03-31",
      "year_offset": 2,
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 108,
    "name": "מיטות אשפוז לאלף נפש",
    "office": "משרד הבריאות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "worldbank",
    "automated": true,
    "release": {
      "window": "06-15..12-31",
      "year_offset": 2,
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 109,
    "name": "שיעור אנרגיה מתחדשת בחשמל",
    "office": "משרד האנרגיה והתשתיות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "10-15..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 110,
    "name": "שיעור הפחם בייצור החשמל",
    "office": "משרד האנרגיה והתשתיות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "10-15..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 111,
    "name": "מחיר החשמל לבית",
    "office": "משרד האנרגיה והתשתיות",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "window": "01-08..01-20",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 112,
    "name": "ייצור חשמל",
    "office": "משרד האנרגיה והתשתיות",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "10-15..12-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 113,
    "name": "פליטות גזי חממה",
    "office": "המשרד להגנת הסביבה",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "10-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 114,
    "name": "שיעור מחזור פסולת",
    "office": "המשרד להגנת הסביבה",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "04-01..06-30",
      "year_offset": 2,
      "check_every_days": 14
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 115,
    "name": "פסולת לנפש ליום",
    "office": "המשרד להגנת הסביבה",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "11-01..11-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 116,
    "name": "פליטות תחמוצות חנקן לנפש",
    "office": "המשרד להגנת הסביבה",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "10-01..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 117,
    "name": "שינוי במחירי המזון",
    "office": "משרד החקלאות וביטחון המזון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "window": "01-08..01-20",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 118,
    "name": "שינוי במחירי ירקות ופירות",
    "office": "משרד החקלאות וביטחון המזון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_price",
    "automated": true,
    "release": {
      "window": "01-08..01-20",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 119,
    "name": "יצוא חקלאי",
    "office": "משרד החקלאות וביטחון המזון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "cbs_series",
    "automated": true,
    "release": {
      "window": "09-15..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 120,
    "name": "חללי צה\"ל",
    "office": "משרד הביטחון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "12-28..01-31",
      "year_offset": 0,
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 121,
    "name": "אובדנות בצה\"ל",
    "office": "משרד הביטחון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "12-28..01-31",
      "year_offset": 0,
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 122,
    "name": "אמון בצה\"ל",
    "office": "משרד הביטחון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "11-15..01-31",
      "year_offset": 0,
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 123,
    "name": "הוצאה ביטחונית מהתוצר",
    "office": "משרד הביטחון",
    "kind": "policy",
    "frequency": "yearly",
    "adapterFamily": "worldbank",
    "automated": true,
    "release": {
      "window": "04-15..10-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "A"
  },
  {
    "key": 124,
    "name": "יצוא ביטחוני",
    "office": "משרד הביטחון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "06-01..07-31",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  },
  {
    "key": 125,
    "name": "קבילות חיילים",
    "office": "משרד הביטחון",
    "kind": "kpi",
    "frequency": "yearly",
    "adapterFamily": "manual_watch",
    "automated": false,
    "release": {
      "window": "02-01..06-30",
      "check_every_days": 7
    },
    "labelRule": "yearly_jan1",
    "tier": "D"
  }
]
