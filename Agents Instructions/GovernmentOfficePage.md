# GovernmentOfficePage

> See [ProjectOverview.md](./ProjectOverview.md) for repo structure and [GovernmentPage.md](./GovernmentPage.md) for the office cards and budget board that link here.

One ministry in the government that appointed people to that `offices` row. Each office id belongs to a single government. The route uses the same shell as `/government` (`.hm`, `HomeHeader`, `SiteFooter`).

Route: `/government/[officeId]`

`/government/dashboard` stays a separate static route and is not captured by this page.

## Page Structure

```
┌─────────────────────────────────────────────────────────┐
│  hm-topbar + HomeHeader                                 │
├─────────────────────────────────────────────────────────┤
│  Breadcrumb: הממשלה / {office name}                     │
│  Office name + government number + תקופת כהונה          │
│  Latest תקציב, when one matches                         │
│  Link to /government/dashboard?office=&index=           │
│  שרים, then סגני שרים when the office has deputies      │
├─────────────────────────────────────────────────────────┤
│  SiteFooter                                             │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Role |
|------|------|
| `src/app/government/[officeId]/page.tsx` | Metadata, JSON-LD, `notFound` for a non-numeric id |
| `src/views/GovernmentOfficePage.tsx` | Page shell |
| `src/hooks/useGovernmentOffice.ts` | Office name + government id from that office's appointments |

## Data

- Office name prefers `offices.knesset_category_name`, then `offices.name`.
- The government is the `government_id` on that office's appointments.
- Ministers and deputies come from `useGovernmentMinisters` for that government, using the same end-of-term snapshot as `/government`, including the cap when a stored end date runs past the next government's start. The page picks the group whose `officeId` matches, then falls back to the office name.
- Budget uses `useOfficeBudgets` + `resolveOfficeBudget`, including the name aliases used by the government treemap. The dashboard link is the budget snapshot `href` when a budget exists.
- A missing office, or an office with no appointments, shows **המשרד לא נמצא**.

## Cards

Each office card on `/government` links to `/government/{officeId}` when the group has an office id.
