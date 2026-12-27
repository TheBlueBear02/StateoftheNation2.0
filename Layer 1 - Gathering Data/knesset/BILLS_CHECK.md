# Knesset bills: what the source gives, and a draft for our tables

Checked 27 Dec 2026 against the live Knesset service. **Nothing here is applied**: no table was made, no
data was saved, no pipeline was changed. The tables need Amir's approval first.

## Verdict

Yes, bills can be added. The source is the one the Knesset pipeline already reads
(`https://knesset.gov.il/Odata/ParliamentInfo.svc`), it answers up to 100 rows a page, and its ids match ours.

## Knesset 26 today

| | |
|---|---|
| Bills | 1,194 (1,193 private, 1 government) |
| Tabled, waiting for a preliminary reading (104) | 1,002 |
| Stopped (177) | 183 |
| In the House Committee, to pick a committee (106) | 4 |
| Preparing for second and third reading (113) | 1 |
| Passed the third reading (118) | 4 |
| Bill to person rows | 1,833: 1,795 initiators, 38 others who joined |
| People in those rows | 76, and all 76 are in our `people` table |
| Bills on committee agendas we already store | 14, and all 14 are in the bills list |

The four that passed: the Attorney General law repeal, Courts law amendment 105 repeal, Basic Law: The Judiciary
amendment 4 repeal, and the Communications (broadcasts) law repeal.

## What each source table gives

- `KNS_Bill`: name, type (government / private / committee), status, committee, publication date, last update.
- `KNS_BillInitiator`: who proposed it (`IsInitiator`) and who joined, in order. `PersonID` = `people.knesset_person_id`.
- `KNS_DocumentBill`: links to the PDF and DOC text.
- `KNS_Status`: Hebrew status names (bills are `TypeID` 2).
- `KNS_BillHistoryInitiator`: people who were removed as initiators, and why.
- `KNS_IsraelLawMinistry`: ministry per existing law, not per bill.

## What is missing

- **No status history.** The source has only today's status. To show a timeline we must record changes ourselves from
  the day we start.
- **No summary for this Knesset.** `SummaryLaw` is empty on all 1,194 bills.
- **No ministry on a bill.** Linking a bill to an office needs its committee or its text. Only 5 bills have a committee now.
- **Votes were not checked here.** This service has no vote tables.

## Draft tables (not applied)

```sql
create table public.knesset_bills (
  id bigint generated always as identity primary key,
  knesset_bill_id integer not null unique,          -- KNS_Bill.BillID
  knesset_id bigint not null references public.knessets (id),
  name text not null,
  sub_type_id integer,                              -- 53 government, 54 private, 55 committee
  sub_type_desc text,
  status_id integer,
  status_desc text,
  committee_id bigint references public.knesset_committees (id),
  publication_date date,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.knesset_bill_people (
  bill_id bigint not null references public.knesset_bills (id) on delete cascade,
  person_id bigint not null references public.people (id),
  is_initiator boolean not null,
  ordinal integer,
  primary key (bill_id, person_id)
);

-- Written by our sync whenever a bill's status changes: the source keeps no history.
create table public.knesset_bill_status_changes (
  id bigint generated always as identity primary key,
  bill_id bigint not null references public.knesset_bills (id) on delete cascade,
  status_id integer not null,
  status_desc text,
  seen_at timestamptz not null default now()
);
```

Before applying: check that the id types match the live tables, and add row level security with read only access for
the public, as the other Knesset tables have.

## Suggested order

1. Approve the tables.
2. Sync Knesset 26 only: about 12 bill pages and 19 people pages, then only rows changed since the last run.
3. Link committee agenda items to bills through `knesset_item_id` (`item_type_id` 2).
4. Only then a page: bills per Knesset member, and bills in each committee.
