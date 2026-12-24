export const HOME_FAQ_ID = 'qa'
export const HOME_FAQ_HREF = `/#${HOME_FAQ_ID}`

export type FaqLink = { href: string; label: string }

export type FaqItem = {
  id: string
  question: string
  /** Plain answer text, also used for FAQ JSON-LD. */
  answer: string
  links?: FaqLink[]
}

/** Homepage Q&A. Answers are the site copy; keep them factual. */
export const HOME_FAQS: FaqItem[] = [
  {
    id: 'what',
    question: 'מה זה מצב האומה?',
    answer:
      'מערכת מצב האומה מאגדת נתונים המודדים את תפקוד משרדי הממשלה והכנסת ממקורות ציבוריים ברחבי הרשת ומנגישה אותם בצורה פשוטה ואינפורמטיבית במקום אחד, ללא פוזיציות ופרשנויות, על מנת שאזרחי ישראל יוכלו להבין מה באמת מצבה של המדינה היום ביחס לשנים קודמות.',
  },
  {
    id: 'find',
    question: 'מה אפשר למצוא באתר?',
    answer:
      'מגוון מדדים המציגים את תפקוד משרדי הממשלה, הרכב הממשלה והכנסת, תמלולים מלאים של ועדות הכנסת ועוד.',
  },
  {
    id: 'sources',
    question: 'מאיפה מגיעים הנתונים?',
    answer:
      'הנתונים נאספים בצורה אוטומטית ממקורות ציבוריים ורשמיים בלבד. עד כה הנתונים הללו "התחבאו" במספר רב של מקומות כמו אתרי ממשלה שונים, דוחות של משרדי הממשלה, נתוני השב״כ ועוד.',
  },
  {
    id: 'opinion',
    question: 'האם יש באתר עמדה פוליטית?',
    answer: 'לא. באתר אין פוזיציות ואין פרשנויות. המטרה היא להנגיש את הנתונים כמו שהם.',
  },
  {
    id: 'who',
    question: 'מי עומד מאחורי האתר?',
    answer:
      'היי! קוראים לי אמיר גבאי ואני הקמתי את הפלטפורמה הזו מתוך רצון לאפשר לאזרחי המדינה לקבל תמונה מלאה ושלמה יותר של מצבה של המדינה ממה שמציגים בתקשורת המוסדית.',
    links: [{ href: '/about', label: 'לעוד פרטים עליי ועל הפרויקט' }],
  },
  {
    id: 'funding',
    question: 'האם האתר ממומן?',
    answer: 'האתר אינו ממומן על ידי אף גורם. הקמתו ותחזוקתו מומנו על ידי בעלי האתר.',
  },
  {
    id: 'error',
    question: 'מצאתי טעות בנתון. מה עושים?',
    answer: 'אפשר לכתוב ל־stateofthenation2025@gmail.com. נבדוק ונתקן אם תימצא טעות.',
    links: [{ href: 'mailto:stateofthenation2025@gmail.com', label: 'לשלוח מייל' }],
  },
]

export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HOME_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.links?.length ? `${item.answer} ${item.links.map((link) => link.label).join(' ')}` : item.answer,
      },
    })),
  }
}
