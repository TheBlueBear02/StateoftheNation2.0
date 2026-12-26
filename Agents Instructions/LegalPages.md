# Legal / Info Pages — אודות ותנאי שימוש

> See [ProjectOverview.md](./ProjectOverview.md) for stack and shared conventions.
> SEO checklist: [SeoAndWebStandards.md](./SeoAndWebStandards.md).

Public static Hebrew content pages linked from the site footer. `/about` is also in the redesigned navbar (`HomeHeader`) and the homepage Q&A.

## Routes

| URL | Title | App file | View |
|-----|-------|----------|------|
| `/about` | אודות | `src/app/about/page.tsx` | `src/views/AboutPage.tsx` |
| `/terms` | תנאי שימוש | `src/app/terms/page.tsx` | `src/views/TermsPage.tsx` |

Styles: both pages use the redesigned look (`HomeHeader`, `SiteFooter`, `src/components/home/home.css` tokens). `/about` adds `src/views/AboutPage.css` (`.hm-ab-*`); `/terms` adds `src/views/TermsPage.css` (`.hm-terms*`).

## Footer links

`src/components/SiteFooter.tsx` exposes `FOOTER_LINKS`:

- אודות → `/about`
- תנאי שימוש → `/terms`

Rendered in `.site-footer__end` above the copyright line. Styles live in `src/App.css`.

## Page structure

### תנאי שימוש (`/terms`)

```
SiteLayout
└─ main.static-info-page__main
   └─ section (container, max readable width ~720px)
      ├─ PageBreadcrumb (`תנאי שימוש`)
      ├─ h1
      └─ legal body (sections 1–7 + contact mailto)
```

### אודות (`/about`)

```
div.hm.hm-about
├─ .hm-topbar + HomeHeader (new navbar, date + term stamp)
├─ main
│  ├─ section.hm-ab-hero
│  │  ├─ h1 (no breadcrumb: it only repeated the title)
│  │  ├─ lead paragraph, second paragraph (why the site exists)
│  │  ├─ .hm-points (ללא פוזיציות / ללא פרשנויות / 100% נתונים, as on the homepage)
│  │  └─ podium bear (`/home/podium-bear.webp`), beside the text on desktop, under it up to 1020px
│  └─ section.hm-ab-author
│     └─ .hm-ab-card: grey 16px-radius founder card
│        ├─ portrait (`/images/my_image.png`), full width on phones
│        └─ name (h2), bio, social buttons
└─ SiteFooter
```

Author card socials (open in new tab):

| Network | URL |
|---------|-----|
| X | https://x.com/GabbaiAmir |
| LinkedIn | https://www.linkedin.com/in/amir-gabbai-2ab485219 |

Icons: `x-icon` and `linkedin-icon` in `public/icons.svg`. The card matches the office cards on `/government`.

## SEO

- Hebrew `title` + `description` + `alternates.canonical` on each `page.tsx`.
- Both paths are listed in `src/app/sitemap.ts` (yearly change frequency, low priority).

## Content notes

- **תנאי שימוש:** full legal copy in `TermsPage.tsx` (last updated January 2025); contact `stateofthenation2025@gmail.com`.
- **אודות:** mission intro + Amir Gabbai founder card in `AboutPage.tsx`.
