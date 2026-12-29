import type { PipelineDoc } from './types'

export const knessetPipeline: PipelineDoc = {
  id: 'knesset',
  title: 'נתוני הכנסת',
  subtitle:
    'צינור זה מזין את כל נתוני הכנסת: כנסות, סיעות, חברי כנסת, ממשלות, משרדים ומינויים.',
  status: 'live',
  docsPath: '/piplines/docs/knesset',
  editPath: '/knesset/edit',
  schedule: {
    label: 'כל יום בחצות · 00:00 שעון ישראל',
    cron: '0 21 * * *',
    timezone: 'Asia/Jerusalem',
  },
  sections: [
    {
      id: 'overview',
      title: 'סקירה',
      paragraphs: [
        'תהליך הסנכרון שולף נתונים מ-Knesset OData API, ממפה שדות לטבלאות היעד, ומעדכן רשומות לפי מפתח ייחודי לכל טבלה.',
        'הכתיבה היא insert לשורות חדשות ועדכון רק כששדות ה-OData השתנו — אין כתיבה מחדש לשורות זהות. שדות ידניים (צבע סיעה, קואליציה וכו׳) לא נדרסים. PersonID חדש מקושר לשורת מועמד קיימת רק כשהשם המנורמל ייחודי ב-people, ושדות OData ריקים לא דורסים ערך שמור. מינוי נמחק רק ברענון מלא, ורק כשה-PersonToPositionID שלו נעלם מה-API ויש מחליף חי. שורות שהכנסת עדיין מפרסמת זו לצד זו נשמרות.',
        'הצינור רץ כל יום בחצות שעון ישראל (21:00 UTC; בחורף 23:00 שעון ישראל). מספר הכנסת הפעילה נגזר מ-OData IsCurrent ונשמר ב-knessets.is_active — אין מספר כנסת קבוע בצינור. מספר הממשלה הפעילה נגזר מ-GovernmentNum על מינוי שר עם IsCurrent. אין ישות KNS_Government. ממשלה חדשה נוצרת אוטומטית, והממשלה הקודמת נסגרת. תאריך התחלה, תאריך סיום ומספר כנסת שכבר שמורים על שורת ממשלה לא נדרסים.',
        'כש-OData לא מחזיר FactionID לחבר כנסת, הצינור מקשר אותו זמנית לסיעה של הכנסת הנוכחית לפי רשימת הבחירות ומסמן faction_id_provisional. ברגע ש-OData מספק FactionID, הערך הרשמי דורס את הקישור הזמני.',
      ],
    },
    {
      id: 'flow',
      title: 'זרימת הנתונים',
      paragraphs: [
        'הסנכרון המלא רץ לפי סדר תלויות — כל שלב בונה מפות מזהים לשלבים הבאים:',
      ],
      list: [
        'knessets — מספרי כנסת (מ-KNS_KnessetDates או נגזר מ-KNS_Faction)',
        'people — חברי כנסת ואנשי ציבור (מ-KNS_Person)',
        'knesset_factions — סיעות לפי כנסת (מ-KNS_Faction)',
        'offices — משרדי ממשלה (מ-KNS_GovMinistry)',
        'governments — ממשלות מ-GovernmentNum ב-KNS_PersonToPosition (אין KNS_Government). שורה חדשה נוצרת, is_active עובר אליה, והקודמת נסגרת',
        'knesset_memberships + minister_appointments — שני יעדים משליפה אחת של KNS_PersonToPosition',
      ],
    },
    {
      id: 'source',
      title: 'מקור הנתונים',
      paragraphs: [
        'ה-API הרשמי של הכנסת מחזיר Atom/XML בפורמט OData v2 מעל HTTPS. ב-GitHub Actions נעשה שימוש ב-curl_cffi (חיקוי Chrome) כדי לעבור חסימות WAF על IP של רנרים. אם OData עדיין מחזיר HTML — יש נפילה ל-CSV של Hasadna לאותה ישות.',
      ],
      code: 'https://knesset.gov.il/Odata/ParliamentInfo.svc',
      table: {
        headers: ['ישות OData', 'טבלת יעד', 'הערות'],
        rows: [
          ['KNS_Person', 'people', 'PersonID, שם, מגדר, אימייל'],
          ['KNS_Faction', 'knesset_factions', 'FactionID, שם, תאריכים — צבע וקואליציה ידניים'],
          ['KNS_GovMinistry', 'offices', 'GovMinistryID, שם משרד. name ידני לא נדרס; משרד שנעלם מהפיד נסגר'],
          ['KNS_PersonToPosition', 'governments', 'GovernmentNum על מינוי שר. אין KNS_Government'],
          ['KNS_PersonToPosition', 'knesset_memberships', 'PositionID ∈ {43, 61} = חבר כנסת'],
          ['KNS_PersonToPosition', 'minister_appointments', 'שורות עם GovernmentNum + GovMinistryID. is_acting רק בהכנסה'],
        ],
      },
    },
    {
      id: 'tables',
      title: 'טבלאות במסד הנתונים',
      paragraphs: [
        'הטבלאות הבאות מתעדכנות בכל סנכרון מלא. שדות שלא קיימים ב-OData (למשל is_coalition, color בסיעות) נשארים לעדכון ידני או לסקריפטים נלווים. סטטוס קואליציה נשמר רק ב־knesset_factions — לא ב־knesset_memberships.',
      ],
      table: {
        headers: ['טבלה', 'מפתח upsert', 'שימוש באתר'],
        rows: [
          ['knessets', 'knesset_number', 'בורר כנסת ב-/knesset'],
          ['people', 'knesset_person_id', 'שמות ותמונות ח"כ. PersonID חדש מקושר לשורת מועמד רק בהתאמת שם ייחודית'],
          ['knesset_factions', 'knesset_faction_id', 'סיעות, צבעים, קואליציה'],
          ['knesset_memberships', 'knesset_position_id', 'מפת הימין + רשימת סיעות'],
          ['offices', 'knesset_category_id', 'שמות משרדים בטולטיפ'],
          ['governments', 'government_number', 'הממשלה הפעילה בכותרת ובעמוד הממשלה'],
          ['minister_appointments', 'knesset_position_id', 'תפקידים ממשלתיים בטולטיפ. מזהה שנעלם מהפיד המלא מוחלף רק כשיש מחליף חי'],
        ],
      },
    },
    {
      id: 'run',
      title: 'הרצה',
      paragraphs: [
        'הסקריפט נמצא ב-Layer 1 - Gathering Data/knesset/. סנכרון מלא רץ אוטומטית כל יום, ואחריו סנכרון ועדות לכנסת הנוכחית — כולל סעיפי סדר יום של אותה כנסת — ובדיקת עקביות. סעיפי סדר היום נקראים במלואם ביום שישי או בהרצה עם רענון מלא. אפשר גם להריץ ידנית סנכרון מלא, טבלה בודדת, או מצב בדיקה לשדות שמגיעים מה-API.',
      ],
      code: `# סנכרון מלא (גם מה ש-GitHub Actions מריץ)
python load_all_knesset_data.py

# טבלה בודדת
python load_all_knesset_data.py --table people

# בדיקת שדות מה-API
python load_all_knesset_data.py --discover`,
    },
    {
      id: 'related',
      title: 'סקריפטים נלווים',
      paragraphs: [
        'לאחר הסנכרון, סקריפטים נוספים משלימים נתונים שלא מגיעים מה-OData:',
      ],
      list: [
        'km_images.py — מקשר קבצי JPEG מקומיים לשדה image_url ב-people',
        'merge_duplicate_people_k26_replacements.sql — מיזוג ידני של זוגות כפולים (מועמד + ח״כ) אחרי אישור; הסנכרון עצמו לא מוחק שורות people',
        'cleanup_duplicate_minister_appointment_naim.sql — מחיקת מינוי כפול זהה אחרי אישור',
        'קישור זמני מרשימות הבחירות — כשאין FactionID ב-OData, לחברי הכנסת הנוכחית',
        'fix_faction_links.py / fix_faction_links_all.py — ממלא faction_id בחברויות חסרות (קישור שהתקבל נשמר עד ש-OData שולח FactionID)',
        'load_knesset_committees.py — ועדות הכנסת הנוכחית, וסעיפי סדר יום (KNS_CmtSessionItem) רק לישיבות של אותה כנסת',
        'check_knesset_consistency.py — משווה כנסת פעילה, ממשלה פעילה, שרים פתוחים, סיעות חסרות, ועדות נוכחיות וסעיפי סדר יום מול OData',
        'check.py — בדיקות תקינות אד-הוק',
      ],
    },
    {
      id: 'site-updates',
      title: 'עדכון לפס החדשות בדף הבית',
      paragraphs: [
        'שלב 7 בצינור העריכה (יצירת עדכון) קורא לכלי המשותף לעדכוני האתר. שלב 6 משווה חברויות ומינויים לפני ואחרי ושומר שינויים ממתינים; שלב 7 מייצר מהם כותרת עברית לפס החדשות עם קישור לעמוד הכנסת.',
        'בממשק העריכה אפשר לראות את הכותרת שנוצרה, לערוך אותה ולשמור מחדש. ריצות CLI ו-GitHub Actions פולטות את העדכון אוטומטית בסיום סנכרון החברויות והמינויים — רק כשיש diff אמיתי בשדות האלה (לא על הוספת אדם/סיעה בלבד).',
        'בלי שינוי אמיתי או בכשל ביצירת הכותרת — אין כתיבה לפס; הסנכרון עצמו לא נפגע.',
      ],
    },
  ],
}
