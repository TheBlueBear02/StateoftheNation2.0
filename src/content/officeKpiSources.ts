/** Auto-derived from Layer 1 kpi_sources.yaml + documents.yaml.
 *  Regenerate: python3 scripts/export_office_kpi_sources.py */
export type OfficeKpiSource = {
  key: number
  /** Full adapter string from kpi_sources.yaml, e.g. "document:police_yearbook". */
  adapter: string
  family: string
  docKey: string | null
  params: Record<string, unknown>
  /** Where the figures were originally taken from (reference link). */
  currentSource: string | null
  notes: string | null
}

export type OfficeKpiDocumentSpec = {
  docKey: string
  title: string
  extractor: string | null
  frequency: string | null
  /** Listing pages the pipeline searches for new editions. */
  pages: string[]
  /** Known edition URLs the pipeline falls back to. */
  seedUrls: string[]
  indexes: number[]
}

export const OFFICE_KPI_SOURCES: OfficeKpiSource[] = [
  {
    "key": 1,
    "adapter": "document:shabak_monthly",
    "family": "document",
    "docKey": "shabak_monthly",
    "params": {
      "field": "attacks_total"
    },
    "currentSource": "https://www.shabak.gov.il/reports/",
    "notes": "Same document as id 14. Monthly report on shabak.gov.il; may need Playwright."
  },
  {
    "key": 2,
    "adapter": "manual_watch:abraham_initiatives",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": "https://abrahaminitiatives.org.il/2025/01/07/%D7%A7%D7%95%D7%A8%D7%91%D7%A0%D7%95%D7%AA-%D7%90%D7%9C%D7%99%D7%9E%D7%95%D7%AA-%D7%95%D7%A4%D7%A9%D7%99%D7%A2%D7%94-%D7%91%D7%97%D7%91%D7%A8%D7%94-%D7%94%D7%A2%D7%A8%D7%91%D7%99%D7%AA-%D7%93%D7%95/",
    "notes": "Abraham Initiatives (יוזמות אברהם) year-end count of Arab citizens killed, including by police (2023 244, 2024 230, 2025 252 all match). Published as a web post around Dec 31 - Jan 7, not as a file, and the site's own listing pages and API don't show it, so there is nothing a script can read reliably; watch the NGO's posts and press coverage. Other counts differ (police 238, Ilaf 258 for 2025). Older Abraham figures quoted in the press differ from the site for 2019-2021 (89/96/126 vs 93/114/128) — unverified."
  },
  {
    "key": 14,
    "adapter": "document:shabak_monthly",
    "family": "document",
    "docKey": "shabak_monthly",
    "params": {
      "field": "killed"
    },
    "currentSource": "https://www.shabak.gov.il/reports/",
    "notes": "Normalize day-of-month with id 1 (30.08 vs 31.08)."
  },
  {
    "key": 18,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "קורבנות רצח נשים"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "All women murdered in the year, any motive (yearbook table 'קורבנות רצח נשים - כללי'). Not only by a partner. Police revise earlier years slightly."
  },
  {
    "key": 63,
    "adapter": "manual_watch:criminal_homicide",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": null,
    "notes": "Criminal homicide victims. Sources: Knesset Research and Information Center documents built on police data (Dec 2023: 1980-2022; 29.12.2025: 2021-2024) and police FOI answers (2025 = 295). The police yearbook counts murder events (cases), not victims (2025 yearbook p.48: 280 events), so it can't feed this index without changing its definition. 2024 on the site (307) has no source; the Knesset figure is 282 — staged for review (stage_security_values.sql)."
  },
  {
    "key": 19,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "תיקים שנפתחו"
    },
    "currentSource": "https://fs.knesset.gov.il/globaldocs/MMM/c2434ed6-cbef-ed11-815b-005056aa4246/2_c2434ed6-cbef-ed11-815b-005056aa4246_11_20110.pdf",
    "notes": "Old source was a Knesset research doc; police yearbook has the same series."
  },
  {
    "key": 20,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "גניבות רכב"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/police_statistical_2023/he/%D7%A9%D7%A0%D7%AA%D7%95%D7%9F%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20-%20%D7%9E%D7%95%D7%A0%D7%92%D7%A9.pdf",
    "notes": null
  },
  {
    "key": 38,
    "adapter": "manual_watch:idi_police_survey",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": "https://www.idi.org.il/articles/57165",
    "notes": "IDI's annual survey 'המשטרה וביטחון הפנים בראי החברה הישראלית', Jewish respondents with high trust (not the Democracy Index). 2009-2022 match the chart in the 2025 article (idi.org.il/articles/62283, Infogram 7c3763f8-…, readable as JSON). The article and chart id change every year, so it stays a watch. 2025 = 35 staged for review (stage_security_values.sql)."
  },
  {
    "key": 3,
    "adapter": "manual_watch:firearms_licensing",
    "family": "manual_watch",
    "docKey": null,
    "params": {},
    "currentSource": "https://www.meida.org.il/15550#how2",
    "notes": "People who received a private firearm licence for the first time — only in Ministry of National Security FOI answers (5700-0082-2022-000430 for 2015-2021 odd years, 5700-0082-2023-000941 for 2022-2023). No regular publication; 2016/2018/2020/2024/2025 are not public under this definition. A related series (approved licence requests, Knesset research 2017-2023) would fill 2018 and 2020 but is a different definition — the owner's call."
  },
  {
    "key": 21,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "מצבת כוח אדם"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/police_statistical_2023/he/%D7%A9%D7%A0%D7%AA%D7%95%D7%9F%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20-%20%D7%9E%D7%95%D7%A0%D7%92%D7%A9.pdf",
    "notes": null
  },
  {
    "key": 22,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0007"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0007/2026",
    "notes": "Full ministry section 0007 (משרד לביטחון לאומי) — net_executed / ביצוע בפועל from מפתח התקציב. Not HQ-only 0010."
  },
  {
    "key": 39,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "מעצרים"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/police_statistical_2023/he/%D7%A9%D7%A0%D7%AA%D7%95%D7%9F%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20-%20%D7%9E%D7%95%D7%A0%D7%92%D7%A9%20(1).pdf",
    "notes": null
  },
  {
    "key": 40,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "מתנדבים"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/police_statistical_2023/he/%D7%A9%D7%A0%D7%AA%D7%95%D7%9F%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20-%20%D7%9E%D7%95%D7%A0%D7%92%D7%A9%20(1).pdf",
    "notes": null
  },
  {
    "key": 90,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "שיעור"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Investigation files opened per 1,000 residents (yearbook 2025, table 1.2). Added by add_police_indexes.sql."
  },
  {
    "key": 91,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "התפרצות לבית"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Files opened for home burglary (התפרצות לבית דירה; yearbook 2025, table 1.7). Index 51, renamed from התפרצויות לבתי דירה."
  },
  {
    "key": 92,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "עזיבות"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Regular officers who left in the year, all reasons (yearbook 2025, table 6.11). Added by add_police_indexes.sql."
  },
  {
    "key": 93,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "סחיטה"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Files opened for extortion incl. protection money (yearbook 2025, table 1.55; older editions table 1.51א). Added by add_police_indexes.sql."
  },
  {
    "key": 94,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "דוחות תנועה"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Traffic tickets incl. warnings and court summons (yearbook 2025, table 4.30). Added by add_police_indexes.sql."
  },
  {
    "key": 26,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "תאונות דרכים"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/police_statistical_2023/he/%D7%A9%D7%A0%D7%AA%D7%95%D7%9F%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20-%20%D7%9E%D7%95%D7%A0%D7%92%D7%A9%20(1).pdf",
    "notes": "Police yearbook definition. CBS accident series (path 20) do not match site history (e.g. 2023 site 8092 vs CBS urban+non-urban splits). Stays document until PUF aggregate or RSA table is wired."
  },
  {
    "key": 95,
    "adapter": "document:police_yearbook",
    "family": "document",
    "docKey": "police_yearbook",
    "params": {
      "anchor": "תאונות קטלניות וקשות"
    },
    "currentSource": "https://www.gov.il/he/departments/publications/reports/police_statistical_2025",
    "notes": "Fatal plus serious accidents (yearbook 2025, table 4.4). A subset of key 26 תאונות דרכים. Added by add_police_indexes.sql."
  },
  {
    "key": 28,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 71338,
      "use": "ratio",
      "parts": [
        71345,
        71402,
        71423,
        71430,
        71437,
        71444,
        71451
      ],
      "per_id": 3700,
      "decimals": 0
    },
    "currentSource": "https://www.cbs.gov.il/he/mediarelease/DocLib/2024/115/27_24_115b.pdf",
    "notes": "Vehicles per 1,000 residents = CBS motor vehicles at year end (series 71338, or the sum of its parts 71345+71402+71423+71430+71437+71444+71451 when larger, because 71338 repeats 2021's figure for 2022–2023) ÷ end-of-year population in thousands (series 3700). Matches the site 2011–2022; 2023–2025 come out 0.4–0.7% lower because CBS revised the population up (2022-census basis); the CBS yearbook table 19.13 also has 2023 = 414."
  },
  {
    "key": 29,
    "adapter": "datagov",
    "family": "datagov",
    "docKey": null,
    "params": {
      "resource_id": "053cea08-09bc-40ec-8f7a-156f0677aff3",
      "metric": "ev_share_new_registrations",
      "fuel_field": "sug_delek_nm",
      "date_field": "moed_aliya_lakvish"
    },
    "currentSource": "https://www.gov.il/BlobFolder/reports/tax-reviewvehicle/he/Publications_VehicleReview_vehicle2022-2023.pdf",
    "notes": "Share of NEW first-registrations (moed_aliya_lakvish) with sug_delek_nm=חשמל. Only complete calendar years; values rounded to 1 decimal. index.info updated to match."
  },
  {
    "key": 30,
    "adapter": "document:iaa_monthly_stats",
    "family": "document",
    "docKey": "iaa_monthly_stats",
    "params": {
      "field": "international_passengers"
    },
    "currentSource": "https://www.iaa.gov.il/about/aeronautical-information/annualreport/",
    "notes": "IAA monthly activity reports, one PDF per month. International passengers (arriving + departing), excluding domestic flights and transit; this is the series the site has always shown. Parsed without an LLM and matches the site history 2021–2025 (within 1%, usually 0.02%)."
  },
  {
    "key": 31,
    "adapter": "document:cbs_public_transport_validations",
    "family": "document",
    "docKey": "cbs_public_transport_validations",
    "params": {
      "section": "BUS SERVICES ON SCHEDULED LINES"
    },
    "currentSource": "https://www.cbs.gov.il/he/publications/Pages/2026/תחבורה-ובטיחות-בדרכים-שנתון-סטטיסטי-לישראל-2026-מספר-77.aspx",
    "notes": "CBS yearbook table of public transport trip validations (Ministry of Transport data), bus section, published every August. Read without an LLM. The site uses it from 2019, the first year CBS published (2019–2021 leave out East Jerusalem companies). 2015–2018 stay from the ministry's older summary (pptx)."
  },
  {
    "key": 34,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 1617,
      "use": "yearly_sum",
      "scale": 1000
    },
    "currentSource": "https://apis.cbs.gov.il/series/data/list?id=1617&format=json",
    "notes": "CBS series 1617 monthly rail passengers (thousands). Yearly = sum of 12 complete months × 1000. Matches site history exactly for 2022–2023."
  },
  {
    "key": 36,
    "adapter": "document:cbs_road_accidents",
    "family": "document",
    "docKey": "cbs_road_accidents",
    "params": {},
    "currentSource": "https://www.gov.il/he/pages/2024_summary",
    "notes": "CBS yearbook 'תאונות דרכים עם נפגעים, נפגעים, כלי רכב ונהגים מעורבים' (19.17, then 19.10), Killed row, absolute numbers for the last three years. Matches the site 2014–2023; CBS's final 2024 count is 439 (the site had the preliminary 436)."
  },
  {
    "key": 24,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0040",
        "0079"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0040/2025",
    "notes": "Full office total: ordinary section 0040 plus development section 0079, net_executed / ביצוע בפועל. Child sections such as 004053, 004054, and 007951 are already inside those parents."
  },
  {
    "key": 27,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "004054"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/004054/2025?q=%D7%9E%D7%A9%D7%A8%D7%93%20%D7%94%D7%AA%D7%97%D7%91%D7%95%D7%A8%D7%94&dd=all",
    "notes": null
  },
  {
    "key": 32,
    "adapter": "document:fuel_price_notice",
    "family": "document",
    "docKey": "fuel_price_notice",
    "params": {},
    "currentSource": "https://migdal-webpages.energy-apps.org/fuelCalculator",
    "notes": "January ₪/L for 95-octane self-service incl. VAT, from the Energy Ministry's monthly gov.il notice ('מחירי הדלק לחודש ינואר YYYY'), read without an LLM. The ministry's calculator API (migdal-api.energy-apps.org) matches the site 13/13 but answers scripts with HTTP 403. year_offset -1: the January notice comes out around Dec 30 of the year before."
  },
  {
    "key": 33,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "004053"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/004053/2025?q=%D7%9E%D7%A9%D7%A8%D7%93%20%D7%94%D7%AA%D7%97%D7%91%D7%95%D7%A8%D7%94&dd=all",
    "notes": null
  },
  {
    "key": 37,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "007951"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/007951/2025?theme=budgetkey",
    "notes": "Stored in ₪ although info says 'במיליארדים' — fix info or scale."
  },
  {
    "key": 35,
    "adapter": "document:cbs_bagrut",
    "family": "document",
    "docKey": "cbs_bagrut",
    "params": {},
    "currentSource": "https://www.cbs.gov.il/he/publications/DocLib/2024/4.ShnatonEducation/st04_19.pdf",
    "notes": "CBS yearbook table 'תלמידי כיתות יב הנבחנים בבחינות בגרות וזכאים לתעודה' (4.19, then 4.10 from 2025), TOTAL block, % entitled of 12th graders. Matches the site exactly 2015–2022. Year Y appears in the edition of Y+2 (July–December)."
  },
  {
    "key": 41,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "avg_class_size",
      "sector": "ממלכתי",
      "decimals": 1
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": "shkifut NationalHistory › arziPikuch (ממלכתי) mispar_talmidim_bekita_arzi. Matches the site exactly 2014–2023. Year = calendar year the school year ends. A school year can appear in its own autumn or the next winter, so year_offset 0 with a window to March."
  },
  {
    "key": 43,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "total_students"
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": "shkifut national/?year=Y › artziKlali.TALMIDIM (pupils without kindergarten), rounded to tens like the site. The ministry revises recent years."
  },
  {
    "key": 44,
    "adapter": "document:cbs_degrees",
    "family": "document",
    "docKey": "cbs_degrees",
    "params": {
      "row": "First degree"
    },
    "currentSource": "https://www.academy.ac.il/SystemFiles2015/SciReport2022_Full.pdf",
    "notes": "CBS yearbook 'מקבלי תארים ממוסדות להשכלה גבוהה, לפי תואר' (4.79, then 4.36), GRAND TOTAL › First degree: universities + academic colleges + colleges of education, without the Open University. Matches the site 2020–2023. Academic year 2024/25 → 2025."
  },
  {
    "key": 45,
    "adapter": "document:cbs_degrees",
    "family": "document",
    "docKey": "cbs_degrees",
    "params": {
      "row": "Third degree"
    },
    "currentSource": "https://www.academy.ac.il/SystemFiles2015/SciReport2022_Full.pdf",
    "notes": "Same CBS table as key 44, Third degree row. Matches the site 2020–2023."
  },
  {
    "key": 46,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "pupil_share",
      "sector": "חרדי",
      "decimals": 1
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": "shkifut NationalHistory › arziPikuch (חרדי) Achuz_talmidim_arzi, % of all pupils."
  },
  {
    "key": 62,
    "adapter": "document:cbs_dropouts",
    "family": "document",
    "docKey": "cbs_dropouts",
    "params": {},
    "currentSource": "https://www.cbs.gov.il/he/cbsNewBrand/Pages/yearly.aspx",
    "notes": "Total dropouts, grades 7–12, from the CBS yearbook table 'שנשרו ממערכת החינוך … לפי מעבר למסגרת לימוד חלופית' (GRAND TOTAL), one school year per edition, kept to hundreds. The whole series 2016–2025 uses this definition since fix_dropouts_gini_2026_12.py (before, 2016–2021 were the narrower 'not enrolled' count)."
  },
  {
    "key": 25,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0020"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0020/2025?q=%D7%9E%D7%A9%D7%A8%D7%93%20%D7%94%D7%97%D7%99%D7%A0%D7%95%D7%9A&dd=all",
    "notes": null
  },
  {
    "key": 42,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "cost_per_student"
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": "shkifut national/?year=Y › artziKlali.ALUT_TALMID (₪ per pupil). Matches the site exactly 2014–2023."
  },
  {
    "key": 47,
    "adapter": "manual_watch:knesset_research_teacher_pay",
    "family": "manual_watch",
    "docKey": null,
    "params": {},
    "currentSource": "https://fs.knesset.gov.il/globaldocs/MMM/d78e120c-b21f-ee11-8159-005056aac6c3/2_d78e120c-b21f-ee11-8159-005056aac6c3_11_20556.pdf",
    "notes": "Average monthly full-time pay of upper-secondary teachers; last published by the Knesset Research and Information Center (2022). No machine-readable source: the Finance Ministry wage-supervisor report on the education system (gov.il PDF) is the closest, but its definition was not verified against this series. Stays a watch."
  },
  {
    "key": 48,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "bagrut_index",
      "index_id": "ACHUZ_MATEM_5YL",
      "decimals": 1
    },
    "currentSource": "https://shkifut.education.gov.il/home/educationPicture?bagrut=true",
    "notes": "shkifut nationalEduPic › ACHUZ_MATEM_5YL (% of the graduating class whose bagrut includes 5-unit math). Matches the site exactly 2014–2025 with half-up rounding. A class appears around July–August of its exam year."
  },
  {
    "key": 49,
    "adapter": "document:cbs_university_staff",
    "family": "document",
    "docKey": "cbs_university_staff",
    "params": {},
    "currentSource": "https://www.cbs.gov.il/he/mediarelease/DocLib/2023/182/06_23_182b.pdf",
    "notes": "Senior academic staff at universities per 100,000 residents: CBS yearbook 4.44x (universities, senior staff, absolute) ÷ CBS series 3700 (population at end of year) × 100,000. Year = academic year start (2022/23 → 2022). The 2026 edition revised 2022/23 up from 9,163 to 9,469 senior staff."
  },
  {
    "key": 53,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 120010,
      "use": "december_percentYear"
    },
    "currentSource": "https://www.globes.co.il/portal/indexprice/inflation/?Lang=he",
    "notes": "Verified endpoint. Annual inflation = December YoY."
  },
  {
    "key": 54,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 64092,
      "use": "yearly"
    },
    "currentSource": "https://apis.cbs.gov.il/series/data/list?id=64092&format=json",
    "notes": "CBS national accounts — GDP quantitative change (yearly %). Small revisions vs hand-entered history expected."
  },
  {
    "key": 56,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 40010,
      "use": "currBase.value",
      "base": "1993 ממוצע"
    },
    "currentSource": "https://www.cbs.gov.il/he/mediarelease/Madad/Pages/2025/%D7%A9%D7%99%D7%A0%D7%95%D7%99-%D7%91%D7%9E%D7%97%D7%99%D7%A8%D7%99-%D7%A9%D7%95%D7%A7-%D7%94%D7%93%D7%99%D7%A8%D7%95%D7%AA-%D7%90%D7%A4%D7%A8%D7%99%D7%9C-2025.aspx",
    "notes": "Verified: same 1993 base as site; API has data to 06/2026."
  },
  {
    "key": 57,
    "adapter": "document:btl_poverty_tables",
    "family": "document",
    "docKey": "btl_poverty_tables",
    "params": {},
    "currentSource": "https://www.btl.gov.il/Publications/oni_report/Documents/dohaoni2023.pdf",
    "notes": "National Insurance poverty report Excel tables (luhot{year}.xlsx), appendix 5, second 'מדד גיני' row (net income) × 100. The whole site series (2012 onward) is this source since fix_dropouts_gini_2026_12.py; BTL's current method starts in 2012, and the older 2009–2011 values (39.0, 39.5, 37.7) were removed."
  },
  {
    "key": 58,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 615908,
      "use": "yearly"
    },
    "currentSource": "https://apis.cbs.gov.il/series/data/list?id=615908&format=json",
    "notes": "CBS — average monthly wage per employee post, total economy, yearly. Series starts 2011."
  },
  {
    "key": 60,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 493549,
      "use": "yearly"
    },
    "currentSource": "https://apis.cbs.gov.il/series/data/list?id=493549&format=json",
    "notes": "CBS LFS — unemployment rate, ages 15+ (yearly series 493549). Starts 2012; pre-2012 site points stay manual. 2023–2024 on the site lag the current CBS release."
  },
  {
    "key": 61,
    "adapter": "worldbank",
    "family": "worldbank",
    "docKey": null,
    "params": {
      "indicator": "NY.GDP.PCAP.CD",
      "country": "IL"
    },
    "currentSource": "https://data.worldbank.org/indicator/NY.GDP.PCAP.CD?end=2024&locations=IL",
    "notes": "Annual, ~6 months lag."
  },
  {
    "key": 50,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0005"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0005/2025?q=%D7%9E%D7%A9%D7%A8%D7%93%20%D7%94%D7%90%D7%95%D7%A6%D7%A8&dd=all",
    "notes": null
  },
  {
    "key": 51,
    "adapter": "boi_sdmx",
    "family": "boi_sdmx",
    "docKey": null,
    "params": {
      "metric": "rolling_deficit_gdp_pct",
      "deficit_dataflow": "PS",
      "deficit_series": "OZAR_A5TZM_M",
      "gdp_dataflow": "NA",
      "gdp_series": "GDP_Q_N",
      "decimals": 1
    },
    "currentSource": "https://edge.boi.gov.il/FusionDataBrowser/?df=BOI.STATISTICS%3APS(1.0)&locale=he",
    "notes": "Trailing 12-month deficit / trailing 4Q nominal GDP from BOI SDMX (OZAR_A5TZM_M ÷ GDP_Q_N). Matches AG monthly %%GDP within ~0.1pp. A month needs GDP for its own quarter: October–December wait for CBS's first Q4 estimate (mid-February), so the lag allows 120 days instead of 35."
  },
  {
    "key": 52,
    "adapter": "document:boi_public_debt",
    "family": "document",
    "docKey": "boi_public_debt",
    "params": {},
    "currentSource": "https://www.gov.il/he/pages/press_21012025",
    "notes": "Bank of Israel statistical appendix, table ו-נ-18, part ב 'החוב הציבורי' (% of GDP). Matches the site within 0.2pp for 2014–2022; earlier years predate the GDP revision and recent years were the Accountant General's first estimates."
  },
  {
    "key": 55,
    "adapter": "document:boi_public_debt",
    "family": "document",
    "docKey": "boi_public_debt",
    "params": {},
    "currentSource": "https://www.gov.il/he/pages/press_21012025",
    "notes": "Bank of Israel statistical appendix, table ו-נ-18, part א 'החוב הממשלתי' (₪ billion × 1e9, kept to tenths of a billion). Matches the site within 0.12% for 2012–2025."
  },
  {
    "key": 59,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "00"
      ],
      "field": "net_executed",
      "note": "verify which total matches 515.9B/620B (gross vs net, with/without debt repayment)"
    },
    "currentSource": "https://public.tableau.com/views/_17478098558190/sheet1?%3Alanguage=en-US&%3Asid=&%3Adisplay_count=n&%3Aorigin=viz_share_link&%3AshowVizHome=no",
    "notes": "Existing values are rounded (620,000,000,000) — likely typed in manually."
  },
  {
    "key": 23,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0015"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0015/2025",
    "notes": "Full ministry section 0015, net_executed / ביצוע בפועל."
  },
  {
    "key": 70,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0004"
      ],
      "subtract": [
        "00045203",
        "00045212",
        "00045213"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0004/2025",
    "notes": "Section 0004 minus diaspora 00045203, heritage 00045212, and settlement 00045213, which have their own office tiles."
  },
  {
    "key": 71,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0034"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0034/2025",
    "notes": null
  },
  {
    "key": 72,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0038"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0038/2025",
    "notes": null
  },
  {
    "key": 73,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "00045212"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/00045212/2025",
    "notes": null
  },
  {
    "key": 74,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "001940"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/001940/2025",
    "notes": "Science section only. Culture and sport stay on 001941–001943."
  },
  {
    "key": 75,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0033"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0033/2025",
    "notes": null
  },
  {
    "key": 76,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "00045213"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/00045213/2025",
    "notes": null
  },
  {
    "key": 77,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0024"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0024/2025",
    "notes": "Section 0024 already includes HMO and hospital purchases. Do not add 0093 or 0094."
  },
  {
    "key": 79,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0008"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0008/2025",
    "notes": null
  },
  {
    "key": 80,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0030",
        "00045203"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0030/2025",
    "notes": "Aliyah section 0030 plus diaspora section 00045203."
  },
  {
    "key": 81,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0009"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0009/2025",
    "notes": null
  },
  {
    "key": 82,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0037"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0037/2025",
    "notes": null
  },
  {
    "key": 83,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0026"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0026/2025",
    "notes": null
  },
  {
    "key": 84,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0023",
        "0036"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0023/2025",
    "notes": "Labor 0023 plus welfare 0036."
  },
  {
    "key": 85,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "001941",
        "001942",
        "001943"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/001941/2025",
    "notes": null
  },
  {
    "key": 86,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0039"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0039/2025",
    "notes": null
  },
  {
    "key": 87,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0029",
        "0070",
        "0042"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0029/2025",
    "notes": "Ordinary housing 0029 plus development 0070 and grants 0042."
  },
  {
    "key": 96,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 120460,
      "use": "december_percentYear"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93-%D7%94%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D-%D7%9C%D7%A6%D7%A8%D7%9B%D7%9F.aspx",
    "notes": "CPI component 120460 (שכר דירה פרטי, ציבורי ושכירות ארוכת טווח בפיקוח). December YoY, like אינפלציה."
  },
  {
    "key": 97,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 674272,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx",
    "notes": "Dwellings whose construction started, all Israel, original data (catalog path 44,2,3,8,2)."
  },
  {
    "key": 98,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 674280,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx",
    "notes": "Dwellings whose construction was completed, all Israel, original data (catalog path 44,3,3,8,2)."
  },
  {
    "key": 99,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 574500,
      "use": "yearly_avg",
      "round": 1
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%9B%D7%99%D7%A8%D7%AA-%D7%93%D7%99%D7%A8%D7%95%D7%AA-%D7%97%D7%93%D7%A9%D7%95%D7%AA.aspx",
    "notes": "Months to sell the unsold new dwellings at the current sales pace (catalog path 44,10,5). Monthly only, from 2019; yearly value = average of the 12 months."
  },
  {
    "key": 100,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 574032,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%AA%D7%97%D7%9C%D7%95%D7%AA-%D7%91%D7%A0%D7%99%D7%99%D7%94-%D7%95%D7%92%D7%9E%D7%A8-%D7%91%D7%A0%D7%99%D7%99%D7%94.aspx",
    "notes": "Average months to build a completed residential building, weighted by dwellings (catalog path 44,5,1,2)."
  },
  {
    "key": 88,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0006",
        "0018",
        "0068"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0006/2025",
    "notes": "Interior 0006 plus local authorities 0018 and population authority 0068."
  },
  {
    "key": 89,
    "adapter": "obudget",
    "family": "obudget",
    "docKey": null,
    "params": {
      "codes": [
        "0022"
      ],
      "field": "net_executed"
    },
    "currentSource": "https://next.obudget.org/i/budget/0022/2025",
    "notes": null
  },
  {
    "key": 101,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 37609,
      "use": "yearly_sum",
      "scale": 1000
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%AA%D7%99%D7%99%D7%A8%D7%95%D7%AA-%D7%A0%D7%9B%D7%A0%D7%A1%D7%AA-%D7%95%D7%99%D7%95%D7%A6%D7%90%D7%AA.aspx",
    "notes": "CBS series 37609: monthly tourist entries (tourists = visitors staying 1+ nights, excludes day visitors and cruise passengers), all border crossings, original data, unit thousands; yearly = sum of 12 months x1000. Series has 239 obs from 2007-01. Alternative 37608 = all visitors incl. day visitors (2019: 4.90M). PIPELINE CAVEAT: the series list API pages at 100 obs by default and fetch_series sends no PageSize, so the live adapter only gets the latest 100 months (2018-08 onward → complete years 2019+). Ongoing yearly updates are fine; history before 2019 was computed with PageSize=500 (same yearly_periods logic) and must be seeded, or fetch_series should add PageSize=500."
  },
  {
    "key": 102,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 36750,
      "use": "yearly_sum",
      "scale": 1000
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%AA%D7%99%D7%99%D7%A8%D7%95%D7%AA-%D7%A0%D7%9B%D7%A0%D7%A1%D7%AA-%D7%95%D7%99%D7%95%D7%A6%D7%90%D7%AA.aspx",
    "notes": "CBS series 36750: monthly departures of Israeli residents abroad, original data. API unit says 'מספר' but values are clearly thousands (e.g. 793.5 for Oct 2026) → scale 1000. Counts trips, a person travelling twice counts twice. kind=policy since more outbound travel is not a ministry-of-tourism success (it is outbound spending); higher_is_better is moot. 347 obs from 1998-01. PIPELINE CAVEAT: the series list API pages at 100 obs by default and fetch_series sends no PageSize, so the live adapter only gets the latest 100 months (2018-08 onward → complete years 2019+). Ongoing yearly updates are fine; history before 2019 was computed with PageSize=500 (same yearly_periods logic) and must be seeded, or fetch_series should add PageSize=500."
  },
  {
    "key": 103,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 731869,
      "use": "yearly_sum",
      "scale": 1000
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%9C%D7%95%D7%A0%D7%95%D7%AA-%D7%95%D7%90%D7%99%D7%A8%D7%95%D7%97.aspx",
    "notes": "CBS monthly series 731869 (thousands, original data), yearly_sum x1000. Chosen over the native yearly series 733069 on purpose: for 2024 the yearly series covers only part of the hotel universe (yearly room count 2024 = 33,115 vs ~58,000 in 2023 and in the monthly data, apparently hotels hosting war evacuees were excluded), giving 13.67M vs 22.53M from the monthly sum. In every other year 2009-2025 the monthly sum equals the yearly series. Note 2023-2025 Israeli nights include state-paid evacuee stays, which inflate the total. Monthly series has 400+ obs from 1993. PIPELINE CAVEAT: the series list API pages at 100 obs by default and fetch_series sends no PageSize, so the live adapter only gets the latest 100 months (2018-08 onward → complete years 2019+). Ongoing yearly updates are fine; history before 2019 was computed with PageSize=500 (same yearly_periods logic) and must be seeded, or fetch_series should add PageSize=500."
  },
  {
    "key": 104,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 732200,
      "use": "yearly_avg",
      "round": 1
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%9C%D7%95%D7%A0%D7%95%D7%AA-%D7%95%D7%90%D7%99%D7%A8%D7%95%D7%97.aspx",
    "notes": "CBS monthly room-occupancy % series 732200, yearly = simple average of 12 months, rounded to 1 decimal. Differs slightly (<=0.6pp in 2011-2023) from CBS's own weighted yearly figure (series 733500). Native yearly 733500 not used: its 2024 value (63.2) uses the reduced hotel universe (see hotel-nights note), and its 2009-2010 values (51.5, 56.5) are on an older basis vs the revised monthly series (59.4, 66.3). 2023-2024 occupancy is propped up by evacuee stays. PIPELINE CAVEAT: the series list API pages at 100 obs by default and fetch_series sends no PageSize, so the live adapter only gets the latest 100 months (2018-08 onward → complete years 2019+). Ongoing yearly updates are fine; history before 2019 was computed with PageSize=500 (same yearly_periods logic) and must be seeded, or fetch_series should add PageSize=500."
  },
  {
    "key": 105,
    "adapter": "worldbank",
    "family": "worldbank",
    "docKey": null,
    "params": {
      "indicator": "SP.DYN.LE00.IN",
      "country": "IL",
      "round": 1
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%AA%D7%9E%D7%95%D7%AA%D7%94-%D7%95%D7%AA%D7%95%D7%97%D7%9C%D7%AA-%D7%97%D7%99%D7%99%D7%9D.aspx",
    "notes": "World Bank WDI 'Life expectancy at birth, total' (UN WPP-based, derived from CBS). Chosen because the CBS API has life expectancy only by sex (70059 men, 70060 women; 'all population' node [4,3,1], data through 2024, updated 2025-05-18) and no both-sexes total. WB value runs ~0.3 below the simple men/women average (83.2 vs 83.5 for 2024). Lag ~1-2 years; WDI refresh typically mid-year (last refresh 2026-12-16 still had no 2025 value). Alternative: two CBS indexes for men/women with params {id:70059/70060,use:'yearly'}. WB page returns 403 to scripts so not fetched. World Bank adds a year about two years late (Dec 2026 refresh: 2024 is the newest)."
  },
  {
    "key": 106,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 3821,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%AA%D7%9E%D7%95%D7%AA%D7%94-%D7%95%D7%AA%D7%95%D7%97%D7%9C%D7%AA-%D7%97%D7%99%D7%99%D7%9D.aspx",
    "notes": "CBS series 3821: infant deaths rate (per 1,000 live births), all religions, native yearly, original data. Verified as rate: 2024 = 449 infant deaths (series 3733) / ~180k births = 2.5. 2020 dip to 2.4 is real (423 deaths). Last API update 2025-05-18 with 2024 value; next value (2025) expected around May-June of the following year+1 (lag ~1.5 years); note the API had not been updated for 2025 as of 2026-12. Source URL is a guess (unverified); fallback CBS page: https://www.cbs.gov.il/he/subjects/Pages/הוצאה-לאומית-לבריאות.aspx is the only one verified. World Bank SP.DYN.IMRT.IN is a smoothed UN IGME estimate (2.7 for 2024) - CBS registered data preferred. CBS added 2024 in May 2025; 2025 is late this year, so the window runs to year end."
  },
  {
    "key": 107,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 621462,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%94%D7%95%D7%A6%D7%90%D7%94-%D7%9C%D7%90%D7%95%D7%9E%D7%99%D7%AA-%D7%9C%D7%91%D7%A8%D7%99%D7%90%D7%95%D7%AA.aspx",
    "notes": "CBS series 621462: national health expenditure as % of GDP, current prices, original, native yearly (node 'אינדיקטורים > סך ההוצאה לבריאות'). Data through 2023, last API update 2025-01-16 -> lag ~13 months; the 2024 value was not in the API as of 2026-12, so updates may be irregular. 2020 spike (8.3) is COVID spending + GDP drop. higher_is_better is debatable (spending, not outcome) hence kind=policy. Subject page verified to exist (title 'הוצאה לאומית לבריאות'). CBS publishes year Y in January of Y+2 (2023 came in Jan 2025)."
  },
  {
    "key": 108,
    "adapter": "worldbank",
    "family": "worldbank",
    "docKey": null,
    "params": {
      "indicator": "SH.MED.BEDS.ZS",
      "country": "IL",
      "round": 2
    },
    "currentSource": "https://data.worldbank.org/indicator/SH.MED.BEDS.ZS?locations=IL",
    "notes": "World Bank WDI 'Hospital beds (per 1,000 people)' (WHO/OECD-sourced). Not available via CBS series API. Data through 2023, lag ~2-3 years. Publicly salient (Israel's bed shortage vs OECD ~4.3). Values include all hospital beds (general, psychiatric, long-term) per OECD definition. WB page 403s to scripts so not fetched. World Bank lags 2-3 years (Dec 2026: 2023 is the newest)."
  },
  {
    "key": 109,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 650638,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%97%D7%A9%D7%9E%D7%9C.aspx",
    "notes": "CBS energy indicators > energy transformation > electricity production by energy type > renewable energy (series 650638, native yearly, unit %, original data). Government target: 30% renewables in electricity by 2030 (a tracked promise). Data from 2013 only. Published ~10-11 months after year end (last update 2026-11-02 carried 2025). Internally consistent: 2023 = 8741.3/76586.5 GWh (series 650048/650000) = 11.41%."
  },
  {
    "key": 110,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 650634,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%97%D7%A9%D7%9E%D7%9C.aspx",
    "notes": "CBS series 650634, native yearly %, same table as renewables. Tracks the government coal phase-out (end of coal for electricity, target repeatedly set for 2025/2026, Orot Rabin units). Falls from 52.3% (2013) to 9.74% (2025). Same ~11-month lag."
  },
  {
    "key": 111,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 120590,
      "use": "december_percentYear"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93-%D7%94%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D-%D7%9C%D7%A6%D7%A8%D7%9B%D7%9F.aspx",
    "notes": "CPI component 120590 'חשמל לצריכה ביתית' (CPI catalog subject 38, level 6), December year-on-year %. History back to 1993 via API. Driven by Electricity Authority tariff decisions (e.g. Jan/Aug 2022 hikes). Fresh: December value appears mid-January."
  },
  {
    "key": 112,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 650582,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%97%D7%A9%D7%9E%D7%9C.aspx",
    "notes": "CBS energy balance in physical units > electricity > electricity output (series 650582, GWh, native yearly). Chosen over the 'electricity production' table total (650000) because that table is stale (last data 2023, updated 2025-02) while the balance is updated to 2025. Values match 650000 for 2013-2022. higher_is_better is debatable (demand growth vs adequacy); could be set neutral."
  },
  {
    "key": 113,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 39130,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%96%D7%99%D7%94%D7%95%D7%9D-%D7%90%D7%95%D7%95%D7%99%D7%A8-%D7%95%D7%92%D7%96%D7%99-%D7%97%D7%9E%D7%9E%D7%94.aspx",
    "notes": "CBS series 39130 'סך הכל פליטות, במונחי פחמן דו חמצני / סך הכל', native yearly, unit אלפי טונות (kt CO2e), original data. Last update 2026-10-14 already holds 2025 (lag ~10 months). History 1996, 2000, 2003-2025 (gaps 1997-99, 2001-02; consider since=2003). CBS estimate (energy + industry + agriculture + waste); may differ from MoEP national UNFCCC inventory. Per-capita twin: 39131 (tonnes CO2e per capita, 10.4 in 2008 -> 7.18 in 2025) if a per-capita framing is preferred."
  },
  {
    "key": 114,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 653228,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93%D7%99-%D7%90%D7%99%D7%9B%D7%95%D7%AA-%D7%97%D7%99%D7%99%D7%9D.aspx",
    "notes": "CBS Quality-of-Life indicator 653228 'פסולת ממוחזרת - ביתית מסחרית וגזם / סך הכל', native yearly, percent, original data. Continuous 2012-2024; updated each April (last 2026-04-19, latest year 2024, lag ~16 months). Chosen over the environment-subject series 38042 (אחוז מחזור והשבה, 2014-2025, fresher) because 38042 has a methodology break in 2023 (24.1% -> 15.3%, recycled tonnage 1.49M -> 0.96M t, apparently pruning/other streams no longer counted), which would read as a fake collapse. 38042 is the fallback if freshness matters more than continuity. Quality-of-life recycling rate lags ~16 months (2024 came in 2026)."
  },
  {
    "key": 115,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 38361,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%A4%D7%A1%D7%95%D7%9C%D7%AA-%D7%95%D7%9E%D7%97%D7%96%D7%95%D7%A8.aspx",
    "notes": "CBS series 38361 'פסולת ביתית ומסחרית שנאספה... / ק\"ג לנפש ליום / סך הכל', native yearly, original data. API unit label says 'טונות' but the path name and values (1.66-1.81) show kg per person per day. Only 2014-2025 (12 points); last update 2026-11-11 with 2025 (lag ~11 months). Total tonnage alternative: 38000 (4.96M t in 2014 -> 6.57M t in 2025)."
  },
  {
    "key": 116,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 39192,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%96%D7%99%D7%94%D7%95%D7%9D-%D7%90%D7%95%D7%95%D7%99%D7%A8-%D7%95%D7%92%D7%96%D7%99-%D7%97%D7%9E%D7%9E%D7%94.aspx",
    "notes": "CBS series 39192 'פליטות משריפת דלק, לנפש / (NOx) תחמוצות חנקן / סך הכל, לנפש', native yearly, kg per capita, original data. Last update 2026-10-22 with 2025. Series goes back to 1980 but has a method break in 2000 (51.7 kg in 1999 -> 34.1 in 2000; CBS splits the fuel-type tables at 2000) - history below starts 2000; set the registry 'since' to 2000 or the pre-2000 values will show. Fuel combustion only (power, transport, industry, households) - the main source of NOx; not ambient air quality. Steep fall reflects coal phase-down, gas switch and vehicle standards."
  },
  {
    "key": 117,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 110050,
      "use": "december_percentYear"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93-%D7%94%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D-%D7%9C%D7%A6%D7%A8%D7%9B%D7%9F.aspx",
    "notes": "CPI component 110050 'מזון כולל ירקות ופירות' (catalog subject 38, level 1). December percentYear present every year 2006-2025. Base is rebased every two years (2006,2008,...,2024 avg) but percentYear is a YoY rate so base changes don't break it; code unchanged since 1983. Ex-F&V alternative: 120050."
  },
  {
    "key": 118,
    "adapter": "cbs_price",
    "family": "cbs_price",
    "docKey": null,
    "params": {
      "id": 120040,
      "use": "december_percentYear"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%9E%D7%93%D7%93-%D7%94%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D-%D7%9C%D7%A6%D7%A8%D7%9B%D7%9F.aspx",
    "notes": "CPI component 120040 'ירקות ופירות' (subject 38). Very volatile (-9.3% to +16%), driven by weather/seasonality; December-only snapshot amplifies noise. December percentYear present 2006-2025; same rebasing note as food."
  },
  {
    "key": 119,
    "adapter": "cbs_series",
    "family": "cbs_series",
    "docKey": null,
    "params": {
      "id": 190680,
      "use": "yearly"
    },
    "currentSource": "https://www.cbs.gov.il/he/subjects/Pages/%D7%97%D7%A7%D7%9C%D7%90%D7%95%D7%AA.aspx",
    "notes": "Native yearly series 190680, path חקלאות > יצוא חקלאי > סיכומים כלליים > סך כולל > ערך, original data, current prices. API unit label says 'אלפי דולרים' but magnitudes (715..1679) are clearly MILLIONS of USD — display as million $. Last updated 2026-10-11 (so 2025 arrived ~October; 2026 value expected ~Oct 2027). 23 obs 2003-2025, no gaps; two fetches returned identical counts. CAUTION: 2025 jumps +26% (1330 -> 1679), unusual after a decade at 1.1-1.4bn; could be a genuine rise or a revision/coverage change — worth watching. Sub-item export series under [12,3,2..5] are internally inconsistent (avocado alone > total), so only use the total."
  },
  {
    "key": 120,
    "adapter": "manual_watch:idf_annual_casualties",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": "https://www.mako.co.il/news-military/2027_q1/Article-e211b993f6ec2a1034.htm",
    "notes": "IDF year-end casualty summary (Manpower Directorate), released to the press around Jan 1, not as a file. All causes of death in service. The IDF revises earlier years (2023: 558 at first, 562 in the 2026 summary), so check the previous years too. Israel Police (Border Police) deaths are not counted."
  },
  {
    "key": 121,
    "adapter": "manual_watch:idf_annual_casualties",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": "https://www.ha-makom.co.il/idf-suicides-2026/",
    "notes": "Same IDF year-end summary as key 120. Suspected suicides in active service only. 2017-2019 from the Knesset Research Center (chart 1, Oct 2025), which gives 20 for 2024 where the IDF publishes 21."
  },
  {
    "key": 122,
    "adapter": "manual_watch:idi_democracy_index",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 12
    },
    "currentSource": "https://www.idi.org.il/media/33724/the-israeli-democracy-index-2026-full-hebrew-version.pdf",
    "notes": "Israel Democracy Index, Jewish respondents, fairly or very high trust in the IDF. Full table in the 2024 edition appendix (question 25, p. 222); 2024-2026 from the 2026 edition (chart 2.5, p. 62). 2023 = June survey. The PDF address changes every year."
  },
  {
    "key": 123,
    "adapter": "worldbank",
    "family": "worldbank",
    "docKey": null,
    "params": {
      "indicator": "MS.MIL.XPND.GD.ZS",
      "country": "IL",
      "round": 2
    },
    "currentSource": "https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS?locations=IL",
    "notes": "World Bank WDI, military expenditure as % of GDP (SIPRI data; SIPRI publishes in late April). SIPRI revises recent years. higher_is_better is debatable (spending, not outcome), hence kind=policy."
  },
  {
    "key": 124,
    "adapter": "manual_watch:sibat_exports",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 6
    },
    "currentSource": "https://www.enikos.gr/wp-content/uploads/2026/06/Israel-MOD-Defense-Exports-Update-2025.pdf",
    "notes": "Defence Ministry (SIBAT) annual export summary, millions of USD, signed deals. Published in June. The ministry revises earlier years, so take the whole series from the newest summary. The copy used is the ministry PDF hosted on a third-party site (enikos.gr)."
  },
  {
    "key": 125,
    "adapter": "manual_watch:soldiers_ombudsman",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 3
    },
    "currentSource": "https://mod.gov.il/media/n2npnvbw/%D7%93%D7%95%D7%97-%D7%A0%D7%A6%D7%99%D7%91-%D7%A7%D7%91%D7%99%D7%9C%D7%95%D7%AA-%D7%94%D7%97%D7%99%D7%99%D7%9C%D7%99%D7%9D-53.pdf",
    "notes": "Soldiers' Complaints Commissioner annual report (mod.gov.il PDF). 2014-2024 from report 53, p. 18. 2025 = 6,621 from press coverage of the report; replace with the PDF when it is on mod.gov.il."
  }
]

export const OFFICE_KPI_DOCUMENTS: Record<string, OfficeKpiDocumentSpec> = {
  "police_yearbook": {
    "docKey": "police_yearbook",
    "title": "שנתון סטטיסטי משטרת ישראל",
    "extractor": "pdf_llm",
    "frequency": "yearly",
    "pages": [
      "https://www.policemuseum.org.il/he/%D7%9E%D7%90%D7%92%D7%A8-%D7%9E%D7%99%D7%93%D7%A2/%D7%93%D7%95%D7%97%D7%95%D7%AA-%D7%A9%D7%A0%D7%AA%D7%99%D7%99%D7%9D/",
      "https://www.gov.il/he/departments/publications/reports/police_statistical_{year}"
    ],
    "seedUrls": [
      "https://www.policemuseum.org.il/wp-content/uploads/2025/07/IsraelPolice2023.pdf",
      "https://www.policemuseum.org.il/wp-content/uploads/2025/07/IsraelPolice2022.pdf"
    ],
    "indexes": [
      18,
      19,
      20,
      21,
      26,
      39,
      40,
      90,
      91,
      92,
      93,
      94,
      95
    ]
  },
  "shabak_monthly": {
    "docKey": "shabak_monthly",
    "title": "דוח שב״כ חודשי",
    "extractor": "pdf_llm",
    "frequency": "monthly",
    "pages": [
      "https://www.shabak.gov.il/reports/"
    ],
    "seedUrls": [
      "https://www.shabak.gov.il/media/5e4d3osf/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%90%D7%95%D7%92%D7%95%D7%A1%D7%98-2025.pdf",
      "https://www.shabak.gov.il/media/a4kl4xa4/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%99%D7%95%D7%9C%D7%99-2025.pdf",
      "https://www.shabak.gov.il/media/s42ixiqi/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%A1%D7%A4%D7%98%D7%9E%D7%91%D7%A8-2025.pdf",
      "https://www.shabak.gov.il/media/ndcdapr1/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%90%D7%95%D7%A7%D7%98%D7%95%D7%91%D7%A8-2025.pdf",
      "https://www.shabak.gov.il/media/i4pfmgsb/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%A0%D7%95%D7%91%D7%9E%D7%91%D7%A8-2025.pdf",
      "https://www.shabak.gov.il/media/2waps5gu/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%93%D7%A6%D7%9E%D7%91%D7%A8-2025.pdf",
      "https://www.shabak.gov.il/media/gqtdfyeu/%D7%93%D7%95%D7%97-%D7%9E%D7%A1%D7%9B%D7%9D-%D7%99%D7%A0%D7%95%D7%90%D7%A8-2026.pdf",
      "https://www.shabak.gov.il/media/tetdkvu2/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%A4%D7%91%D7%A8%D7%95%D7%90%D7%A8-2026.pdf",
      "https://www.shabak.gov.il/media/g0jpao4k/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%9E%D7%A8%D7%A5-2026.pdf",
      "https://www.shabak.gov.il/media/urjbz05a/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%90%D7%A4%D7%A8%D7%99%D7%9C-2026.pdf",
      "https://www.shabak.gov.il/media/phucpp2i/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%9E%D7%90%D7%99-2026.pdf",
      "https://www.shabak.gov.il/media/eluayx13/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%99%D7%95%D7%A0%D7%99-2026.pdf",
      "https://www.shabak.gov.il/media/dledmtkj/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%99%D7%95%D7%9C%D7%99-2026.pdf",
      "https://www.shabak.gov.il/media/fb3h0lg1/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%90%D7%95%D7%92%D7%95%D7%A1%D7%98-2026.pdf",
      "https://www.shabak.gov.il/media/f4lf0uew/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%A1%D7%A4%D7%98%D7%9E%D7%91%D7%A8-2026.pdf",
      "https://www.shabak.gov.il/media/xarhv0yf/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%90%D7%95%D7%A7%D7%98%D7%95%D7%91%D7%A8-2026.pdf"
    ],
    "indexes": [
      1,
      14
    ]
  },
  "iaa_monthly_stats": {
    "docKey": "iaa_monthly_stats",
    "title": "דוחות פעילות חודשיים – נתב״ג (רשות שדות התעופה)",
    "extractor": "pdf_table",
    "frequency": "monthly",
    "pages": [
      "https://www.iaa.gov.il/about/aeronautical-information/annualreport/"
    ],
    "seedUrls": [],
    "indexes": [
      30
    ]
  },
  "cbs_public_transport_validations": {
    "docKey": "cbs_public_transport_validations",
    "title": "תיקופי נסיעות בתחבורה ציבורית – שנתון סטטיסטי לישראל (הלמ״ס)",
    "extractor": "xlsx_sections",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      31
    ]
  },
  "btl_poverty_tables": {
    "docKey": "btl_poverty_tables",
    "title": "דוח העוני והאי-שוויון של הביטוח הלאומי – לוחות (Excel)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [
      "https://www.btl.gov.il/Publications/oni_report/Pages/default.aspx"
    ],
    "seedUrls": [],
    "indexes": [
      57
    ]
  },
  "cbs_bagrut": {
    "docKey": "cbs_bagrut",
    "title": "תלמידי כיתות יב הנבחנים בבחינות בגרות וזכאים לתעודה – שנתון סטטיסטי (הלמ״ס)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      35
    ]
  },
  "cbs_degrees": {
    "docKey": "cbs_degrees",
    "title": "מקבלי תארים ממוסדות להשכלה גבוהה, לפי תואר – שנתון סטטיסטי (הלמ״ס)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      44,
      45
    ]
  },
  "cbs_dropouts": {
    "docKey": "cbs_dropouts",
    "title": "תלמידים בכיתות ז-יב שנשרו ממערכת החינוך – שנתון סטטיסטי (הלמ״ס)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      62
    ]
  },
  "cbs_university_staff": {
    "docKey": "cbs_university_staff",
    "title": "סגל הוראה אקדמי באוניברסיטאות ובמכללות אקדמיות – שנתון סטטיסטי (הלמ״ס)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      49
    ]
  },
  "boi_public_debt": {
    "docKey": "boi_public_debt",
    "title": "החוב הציבורי – הנספח הסטטיסטי של בנק ישראל (לוח ו-נ-18)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      52,
      55
    ]
  },
  "cbs_road_accidents": {
    "docKey": "cbs_road_accidents",
    "title": "תאונות דרכים עם נפגעים, נפגעים, כלי רכב ונהגים מעורבים – שנתון סטטיסטי (הלמ״ס)",
    "extractor": "yearbook_xlsx",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      36
    ]
  },
  "fuel_price_notice": {
    "docKey": "fuel_price_notice",
    "title": "מחירי הדלק לחודש ינואר – הודעת משרד האנרגיה והתשתיות",
    "extractor": "fuel_notice",
    "frequency": "yearly",
    "pages": [],
    "seedUrls": [],
    "indexes": [
      32
    ]
  }
}
