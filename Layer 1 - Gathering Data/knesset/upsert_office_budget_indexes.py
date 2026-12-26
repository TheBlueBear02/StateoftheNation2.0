#!/usr/bin/env python3
"""Add ministry תקציב indexes from Open Budget ביצוע בפועל, and fix transport.

Transport תקציב is the full office total: ordinary section 0040 plus development
section 0079. Other offices use the matching ministry sections, combining codes
when the current office spans more than one budget section.

Writes the source SQLite snapshot and, unless --sqlite-only, Supabase.
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
DB = Path(__file__).resolve().parent / "office_dashboard_source.db"
ICON = "/images/offices/המשרד לביטחון לאומי/policy/תקציב.svg"
ORIGIN = "https://next.obudget.org"
START_YEAR = 2009
END_YEAR = 2025

# sqlite office id, sqlite index id, supabase office id, name, codes, subtract codes
# Transport is an update of the existing index, handled separately.
OFFICES = [
    (102, 70, 1994, "משרד ראש הממשלה", ["0004"], ["00045203", "00045212", "00045213"]),
    (103, 71, 1996, "משרד האנרגיה והתשתיות", ["0034"], []),
    (104, 72, 1997, "משרד הכלכלה והתעשייה", ["0038"], []),
    (105, 73, 1998, "משרד המורשת, החוסן הלאומי והלכידות החברתית", ["00045212"], []),
    (106, 74, 1999, "משרד החדשנות, המדע והטכנולוגיה", ["001940"], []),
    (107, 75, 2000, "משרד החקלאות וביטחון המזון", ["0033"], []),
    (108, 76, 2001, "משרד המנהלות וההתיישבות", ["00045213"], []),
    (109, 77, 2004, "משרד הבריאות", ["0024"], []),
    (1, 23, 2005, "משרד הביטחון", ["0015"], []),
    (110, 79, 2006, "משרד המשפטים", ["0008"], []),
    (111, 80, 2007, "משרד העלייה, הקליטה והתפוצות", ["0030", "00045203"], []),
    (112, 81, 2008, "משרד החוץ", ["0009"], []),
    (113, 82, 2009, "משרד התיירות", ["0037"], []),
    (114, 83, 2010, "המשרד להגנת הסביבה", ["0026"], []),
    (115, 84, 2012, "משרד העבודה והרווחה", ["0023", "0036"], []),
    (116, 85, 2013, "משרד התרבות והספורט", ["001941", "001942", "001943"], []),
    (117, 86, 2014, "משרד התקשורת", ["0039"], []),
    (118, 87, 2015, "משרד הבינוי והשיכון", ["0029", "0070", "0042"], []),
    (119, 88, 2016, "משרד הפנים", ["0006", "0018", "0068"], []),
    (120, 89, 2017, "המשרד לשירותי דת", ["0022"], []),
]

TRANSPORT = {
    "sqlite_office_id": 3,
    "sqlite_index_id": 24,
    "supabase_office_id": 294,
    "supabase_index_id": 10,
    "name": "משרד התחבורה והבטיחות בדרכים",
    "codes": ["0040", "0079"],
}


def source_url(codes: list[str]) -> str:
    return f"{ORIGIN}/i/budget/{codes[0]}/{END_YEAR}"


def info_for(office: str) -> str:
    # No "בכל שנה": the site shows the frequency (indexes.frequency) next to the title.
    return f"תקציב {office} בפועל"


def warm_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7",
            "Referer": ORIGIN + "/",
            "Origin": ORIGIN,
        }
    )
    session.get(ORIGIN + "/", timeout=30).raise_for_status()
    return session


def query(session: requests.Session, sql: str) -> list[dict]:
    response = session.get(ORIGIN + "/api/query", params={"query": sql}, timeout=90)
    response.raise_for_status()
    payload = response.json()
    status = payload.get("status") or []
    if any("bot" in str(item).lower() for item in status):
        raise SystemExit(f"obudget blocked the query: {status}")
    rows = list(payload.get("rows") or [])
    pages = int(payload.get("pages") or 1)
    for page in range(2, pages + 1):
        more = session.get(
            ORIGIN + "/api/query", params={"query": sql, "page": page}, timeout=90
        )
        more.raise_for_status()
        rows.extend(more.json().get("rows") or [])
    return rows


def load_budget_rows(session: requests.Session, codes: list[str]) -> dict[tuple[int, str], float | None]:
    code_list = ",".join(f"'{code}'" for code in codes)
    rows = query(
        session,
        "select year, code, net_executed from raw_budget "
        f"where year >= {START_YEAR} and year <= {END_YEAR} and code in ({code_list}) "
        "order by year, code",
    )
    out: dict[tuple[int, str], float | None] = {}
    for row in rows:
        value = row.get("net_executed")
        out[(int(row["year"]), str(row["code"]))] = None if value is None else float(value)
    return out


def series_for(
    values: dict[tuple[int, str], float | None],
    codes: list[str],
    subtract: list[str],
) -> list[tuple[str, float]]:
    points: list[tuple[str, float]] = []
    for year in range(START_YEAR, END_YEAR + 1):
        parts = [values.get((year, code)) for code in codes]
        if any(part is None for part in parts):
            continue
        total = sum(float(part) for part in parts)
        for code in subtract:
            extra = values.get((year, code))
            if extra is not None:
                total -= float(extra)
        if total <= 0:
            continue
        points.append((str(year), total))
    return points


def comma(value: float) -> str:
    return f"{value:,.0f}" if float(value).is_integer() else f"{value:,.2f}"


def upsert_sqlite(office_id: int, index_id: int, office: str, codes: list[str], points: list[tuple[str, float]]) -> None:
    con = sqlite3.connect(DB)
    with con:
        existing = con.execute("SELECT id FROM offices WHERE id = ?", (office_id,)).fetchone()
        if existing:
            con.execute("UPDATE offices SET name = ?, is_shown = 1 WHERE id = ?", (office, office_id))
        else:
            con.execute(
                "INSERT INTO offices (id, name, minister_id, is_shown) VALUES (?, ?, 0, 1)",
                (office_id, office),
            )
        con.execute(
            "INSERT OR REPLACE INTO indexes "
            "(id, name, info, icon, office_id, is_kpi, alert, chart_type, source, is_shown) "
            "VALUES (?, 'תקציב', ?, ?, ?, 0, 0, 'bar', ?, 1)",
            (index_id, info_for(office), ICON, office_id, source_url(codes)),
        )
        con.execute("DELETE FROM indexes_data WHERE index_id = ?", (index_id,))
        con.executemany(
            "INSERT INTO indexes_data (index_id, label, value) VALUES (?, ?, ?)",
            [(index_id, label, comma(value)) for label, value in points],
        )
    con.close()


def supabase_headers(key: str) -> dict[str, str]:
    return {
        "apikey": key,
        "Authorization": "Bearer " + key,
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def sb_get(url: str, key: str, path: str) -> list[dict]:
    response = requests.get(url + "/rest/v1/" + path, headers=supabase_headers(key), timeout=30)
    response.raise_for_status()
    return response.json()


def sb_write(url: str, key: str, method: str, path: str, payload) -> list[dict]:
    response = requests.request(
        method,
        url + "/rest/v1/" + path,
        headers=supabase_headers(key),
        json=payload,
        timeout=30,
    )
    if response.status_code >= 300:
        raise SystemExit(f"supabase {method} {path} failed: {response.status_code} {response.text}")
    return response.json() if response.text else []


def upsert_supabase(
    url: str,
    key: str,
    office_id: int,
    office: str,
    codes: list[str],
    points: list[tuple[str, float]],
    index_id: int | None = None,
) -> int:
    row = {
        "office_id": office_id,
        "name": "תקציב",
        "info": info_for(office),
        "icon": ICON,
        "is_kpi": False,
        "alert": False,
        "higher_is_better": True,
        "chart_type": "bar",
        "source": source_url(codes),
        "is_shown": True,
    }
    if index_id is None:
        found = sb_get(
            url,
            key,
            f"indexes?select=id&office_id=eq.{office_id}&name=eq.%D7%AA%D7%A7%D7%A6%D7%99%D7%91",
        )
        index_id = int(found[0]["id"]) if found else None
    if index_id is None:
        created = sb_write(url, key, "POST", "indexes", row)
        index_id = int(created[0]["id"])
    else:
        sb_write(url, key, "PATCH", f"indexes?id=eq.{index_id}", row)

    payload = [
        {
            "index_id": index_id,
            "label": label,
            "value": value,
            "recorded_at": f"{label}-01-01",
        }
        for label, value in points
    ]
    headers = supabase_headers(key)
    headers["Prefer"] = "resolution=merge-duplicates,return=minimal"
    response = requests.post(
        url + "/rest/v1/index_data?on_conflict=index_id,recorded_at",
        headers=headers,
        json=payload,
        timeout=60,
    )
    if response.status_code >= 300:
        raise SystemExit(f"index_data upsert failed for {office}: {response.status_code} {response.text}")
    return index_id


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--sqlite-only", action="store_true")
    args = parser.parse_args()

    load_dotenv(ROOT / ".env")
    session = warm_session()
    codes = sorted(
        {
            code
            for item in OFFICES
            for code in [*item[4], *item[5]]
        }
        | set(TRANSPORT["codes"])
    )
    values = load_budget_rows(session, codes)

    transport_points = series_for(values, TRANSPORT["codes"], [])
    if not transport_points or transport_points[-1][0] != str(END_YEAR):
        raise SystemExit(f"transport series missing {END_YEAR}: {transport_points[-3:]}")
    print(
        f"transport {TRANSPORT['codes']} {transport_points[-1][0]} = {comma(transport_points[-1][1])} "
        f"({len(transport_points)} pts)"
    )

    prepared: list[tuple] = []
    for sqlite_office, sqlite_index, supabase_office, office, office_codes, subtract in OFFICES:
        points = series_for(values, office_codes, subtract)
        if not points or points[-1][0] != str(END_YEAR):
            raise SystemExit(f"{office}: missing {END_YEAR} executed total ({points[-2:]})")
        print(f"{office}: {points[-1][0]} = {comma(points[-1][1])} ({len(points)} pts) codes={office_codes}")
        prepared.append((sqlite_office, sqlite_index, supabase_office, office, office_codes, points))

    upsert_sqlite(
        TRANSPORT["sqlite_office_id"],
        TRANSPORT["sqlite_index_id"],
        TRANSPORT["name"],
        TRANSPORT["codes"],
        transport_points,
    )
    for sqlite_office, sqlite_index, _supabase_office, office, office_codes, points in prepared:
        upsert_sqlite(sqlite_office, sqlite_index, office, office_codes, points)

    if args.sqlite_only:
        print("sqlite updated")
        return

    supabase_url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not supabase_url or not service_key:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_KEY are required")

    transport_id = upsert_supabase(
        supabase_url,
        service_key,
        TRANSPORT["supabase_office_id"],
        TRANSPORT["name"],
        TRANSPORT["codes"],
        transport_points,
        TRANSPORT["supabase_index_id"],
    )
    print(f"supabase transport index {transport_id}")
    for _sqlite_office, _sqlite_index, supabase_office, office, office_codes, points in prepared:
        index_id = upsert_supabase(
            supabase_url, service_key, supabase_office, office, office_codes, points
        )
        print(f"supabase {office}: index {index_id}")


if __name__ == "__main__":
    main()
