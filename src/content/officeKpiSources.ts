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
    "notes": "Annual year-end count; the NGO publishes a running tally too. LLM can pre-fill from the annual press release."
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
    "notes": "Annual criminal homicide victim count (קורבנות רצח פלילי). Curated series; alert / lower-is-better."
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
    "adapter": "manual_watch:idi_democracy_index",
    "family": "manual_watch",
    "docKey": null,
    "params": {
      "expected_month": 1
    },
    "currentSource": "https://www.idi.org.il/articles/57165",
    "notes": "IDI Democracy Index, annual PDF; LLM pre-fill possible."
  },
  {
    "key": 3,
    "adapter": "manual_watch:firearms_licensing",
    "family": "manual_watch",
    "docKey": null,
    "params": {},
    "currentSource": "https://www.meida.org.il/15550#how2",
    "notes": "Sparse (6 pts). No regular publication; Knesset research/FOI answers. Consider dropping or re-sourcing."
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
    "key": 28,
    "adapter": "curated",
    "family": "curated",
    "docKey": null,
    "params": {
      "series": "vehicles_per_1000"
    },
    "currentSource": "https://www.cbs.gov.il/he/mediarelease/DocLib/2024/115/27_24_115b.pdf",
    "notes": "Vehicles per 1000 residents from CBS annual motor-vehicles release. curated_series.yaml until a CBS series id for this rate is found (live registry÷population drifts from CBS definition)."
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
    "adapter": "curated",
    "family": "curated",
    "docKey": null,
    "params": {
      "series": "road_fatalities"
    },
    "currentSource": "https://www.gov.il/he/pages/2024_summary",
    "notes": "Road Safety Authority annual fatalities. CBS path 20 casualty series are older/partial — values live in curated_series.yaml; bump after RSA yearly summary."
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
    "adapter": "curated",
    "family": "curated",
    "docKey": null,
    "params": {
      "series": "fuel_price_jan"
    },
    "currentSource": "https://migdal-webpages.energy-apps.org/fuelCalculator",
    "notes": "January ₪/L for 95-octane self-service (Energy Ministry). year_offset:0 so after publishing year Y it immediately expects Jan Y+1 (window ends mid-Feb). data.gov XLSX is refinery-gate not pump; curated_series.yaml until a pump-price API exists."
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
    "adapter": "document:cbs_education_yearbook",
    "family": "document",
    "docKey": "cbs_education_yearbook",
    "params": {
      "table": "st04_19"
    },
    "currentSource": "https://www.cbs.gov.il/he/publications/DocLib/2024/4.ShnatonEducation/st04_19.pdf",
    "notes": "Also on shkifut; prefer whichever matches history."
  },
  {
    "key": 41,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "avg_class_size",
      "sector": "ממלכתי"
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": "Unofficial JSON behind shkifut.education.gov.il — spike needed to find endpoints."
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
    "notes": null
  },
  {
    "key": 44,
    "adapter": "document:cbs_higher_ed",
    "family": "document",
    "docKey": "cbs_higher_ed",
    "params": {
      "degree": "first"
    },
    "currentSource": "https://www.academy.ac.il/SystemFiles2015/SciReport2022_Full.pdf",
    "notes": "CBS higher-education tables / CHE data. Old source: Academy of Sciences report."
  },
  {
    "key": 45,
    "adapter": "document:cbs_higher_ed",
    "family": "document",
    "docKey": "cbs_higher_ed",
    "params": {
      "degree": "third"
    },
    "currentSource": "https://www.academy.ac.il/SystemFiles2015/SciReport2022_Full.pdf",
    "notes": null
  },
  {
    "key": 46,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "haredi_share"
    },
    "currentSource": "https://shkifut.education.gov.il/home",
    "notes": null
  },
  {
    "key": 62,
    "adapter": "document:cbs_dropouts",
    "family": "document",
    "docKey": "cbs_dropouts",
    "params": {
      "anchor": "נשירה"
    },
    "currentSource": "https://www.cbs.gov.il/he/cbsNewBrand/Pages/yearly.aspx",
    "notes": null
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
    "notes": null
  },
  {
    "key": 47,
    "adapter": "manual_watch:knesset_research_teacher_pay",
    "family": "manual_watch",
    "docKey": null,
    "params": {},
    "currentSource": "https://fs.knesset.gov.il/globaldocs/MMM/d78e120c-b21f-ee11-8159-005056aac6c3/2_d78e120c-b21f-ee11-8159-005056aac6c3_11_20556.pdf",
    "notes": "Irregular Knesset research docs. Alternative: Ministry teacher-salary publications."
  },
  {
    "key": 48,
    "adapter": "shkifut",
    "family": "shkifut",
    "docKey": null,
    "params": {
      "metric": "bagrut_5u_math_share"
    },
    "currentSource": "https://shkifut.education.gov.il/home/educationPicture?bagrut=true",
    "notes": null
  },
  {
    "key": 49,
    "adapter": "document:cbs_university_staff",
    "family": "document",
    "docKey": "cbs_university_staff",
    "params": {
      "anchor": "סגל אקדמי בכיר"
    },
    "currentSource": "https://www.cbs.gov.il/he/mediarelease/DocLib/2023/182/06_23_182b.pdf",
    "notes": "CBS media release, annual."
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
    "adapter": "document:btl_poverty_report",
    "family": "document",
    "docKey": "btl_poverty_report",
    "params": {
      "anchor": "מדד ג'יני"
    },
    "currentSource": "https://www.btl.gov.il/Publications/oni_report/Documents/dohaoni2023.pdf",
    "notes": "National Insurance annual poverty report (Dec/Jan). Use disposable-income Gini. No machine-readable API — stays document until BTL publishes structured data; document extractor not live yet."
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
    "notes": "Trailing 12-month deficit / trailing 4Q nominal GDP from BOI SDMX (OZAR_A5TZM_M ÷ GDP_Q_N). Matches AG monthly %%GDP within ~0.1pp."
  },
  {
    "key": 52,
    "adapter": "curated",
    "family": "curated",
    "docKey": null,
    "params": {
      "series": "debt_gdp"
    },
    "currentSource": "https://www.gov.il/he/pages/press_21012025",
    "notes": "Public debt/GDP from Accountant General. No BOI Edge series yet — values live in curated_series.yaml; bump when AG publishes."
  },
  {
    "key": 55,
    "adapter": "curated",
    "family": "curated",
    "docKey": null,
    "params": {
      "series": "government_debt_nis"
    },
    "currentSource": "https://www.gov.il/he/pages/press_21012025",
    "notes": "Central government debt stock (NIS) from AG. curated_series.yaml until BOI publishes a series."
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
      40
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
      "https://www.shabak.gov.il/media/dledmtkj/%D7%93%D7%95%D7%97-%D7%97%D7%95%D7%93%D7%A9%D7%99-%D7%99%D7%95%D7%9C%D7%99-2026.pdf"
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
  "btl_poverty_report": {
    "docKey": "btl_poverty_report",
    "title": "דוח העוני של הביטוח הלאומי",
    "extractor": "pdf_llm",
    "frequency": "yearly",
    "pages": [
      "https://www.btl.gov.il/"
    ],
    "seedUrls": [],
    "indexes": [
      57
    ]
  }
}
