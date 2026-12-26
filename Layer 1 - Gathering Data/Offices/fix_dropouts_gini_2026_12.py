"""One-time fix (2026-12-23): put two series on a single source each.

  נושרים ממערכת החינוך (index 48, registry key 62), 2016-2025
    The site mixed two CBS definitions: 2016-2021 were "not enrolled anywhere",
    2022-2023 the total. Now every year is the total from the CBS yearbook table
    "תלמידים בכיתות ז-יב שנשרו ממערכת החינוך ... לפי מעבר למסגרת לימוד חלופית",
    GRAND TOTAL row, one school year per edition (edition E = school year ending E-1),
    kept to hundreds like the nightly pipeline.

  שוויון (index 43, registry key 57), 2012-2024
    National Insurance poverty report tables (luhot2024.xlsx), appendix 5, net-income
    Gini × 100. BTL's current series starts in 2012 (every edition: "2012-Y"), so
    2009-2011 cannot come from this source and are DELETED, at the owner's request,
    so the whole chart is one series. Old values, to restore them if needed:
    2009=39.0, 2010=39.5, 2011=37.7.

Usage:  python fix_dropouts_gini_2026_12.py            # check only, writes nothing
        python fix_dropouts_gini_2026_12.py --apply    # write

Every live value must be either the old value listed here or the new one, or nothing
is written. Running it again after success changes nothing.
"""

from __future__ import annotations

import sys
from datetime import datetime, timezone

from store import SupabaseStore

CBS = "https://www.cbs.gov.il/he/publications/DocLib"
DROPOUT_FILES = {
    2016: f"{CBS}/2017/8. ShnatonEducation/st08_27x.xls",
    2017: f"{CBS}/2018/8. ShnatonEducation/st08_27x.xls",
    2018: f"{CBS}/2019/4.ShnatonEducation/st04_27x.xls",
    2019: f"{CBS}/2020/4.ShnatonEducation/st04_27x.xls",
    2020: f"{CBS}/2021/4.ShnatonEducation/st04_27x.xls",
    2021: f"{CBS}/2022/4.ShnatonEducation/st04_27x.xls",
    2022: f"{CBS}/2023/4.ShnatonEducation/st04_27x.xlsx",
    2023: f"{CBS}/2024/4.ShnatonEducation/st04_27x.xlsx",
    2024: f"{CBS}/2025/4.ShnatonEducation/st04_15x.xlsx",
    2025: f"{CBS}/2026/4.ShnatonEducation/st04_15x.xlsx",
}
# year: (old live value or None, new value, exact total in the table)
DROPOUTS = {
    2016: (13600, 17700, 17676),
    2017: (13100, 17300, 17259),
    2018: (13300, 17800, 17809),
    2019: (11600, 15800, 15787),
    2020: (10000, 13400, 13429),
    2021: (11000, 14900, 14937),
    2022: (16100, 16100, 16104),
    2023: (15800, 15800, 15759),
    2024: (None, 18200, 18155),
    2025: (None, 18400, 18424),
}
GINI_URL = "https://www.btl.gov.il/Publications/oni_report/Documents/luhot2024.xlsx"
# year: (old live value or None, new value)
GINI = {
    2012: (37.7, 40.07), 2013: (36.4, 39.50), 2014: (37.1, 39.60), 2015: (37.2, 39.44),
    2016: (36.2, 38.77), 2017: (35.3, 38.02), 2018: (35.6, 37.56), 2019: (35.3, 37.46),
    2020: (34.8, 37.13), 2021: (36.0, 37.60), 2022: (37.49, 37.49), 2023: (36.92, 37.13),
    2024: (None, 36.92),
}
# Removed (year: old live value), see the docstring.
GINI_DELETE = {2009: 39.0, 2010: 39.5, 2011: 37.7}
INDEXES = {
    48: ("נושרים ממערכת החינוך",
         "סך התלמידים בכיתות ז-יב שנשרו ממערכת החינוך של משרד החינוך בשנת הלימודים, "
         "כולל מי שעברו למסגרת לימוד חלופית",
         DROPOUT_FILES[2025]),
    43: ("שוויון", None, GINI_URL),
}
REVIEWER = "fix_dropouts_gini_2026_12.py"


def rows() -> list[dict]:
    out = []
    for year, (old, new, exact) in DROPOUTS.items():
        out.append({"index_id": 48, "year": year, "old": old, "new": float(new), "raw": str(exact),
                    "evidence": {"source_url": DROPOUT_FILES[year], "row": "GRAND TOTAL",
                                 "quote": f"GRAND TOTAL ... {exact}", "rounded_to": 100}})
    for year, (old, new) in GINI.items():
        out.append({"index_id": 43, "year": year, "old": old, "new": float(new), "raw": str(new),
                    "evidence": {"source_url": GINI_URL, "sheet": "נספח 5",
                                 "row": "מדד גיני לאי השוויון בהכנסה (הכנסה נטו)", "scale": 100}})
    return out


def main(apply: bool) -> None:
    sb = SupabaseStore().sb
    for iid, (name, _, _) in INDEXES.items():
        got = sb.table("indexes").select("name").eq("id", iid).execute().data
        if not got or got[0]["name"] != name:
            sys.exit(f"index {iid} is not {name!r}: {got}")

    plan = rows()
    live = {}
    for iid in INDEXES:
        for r in sb.table("index_data").select("recorded_at,value").eq("index_id", iid).execute().data:
            live[(iid, int(r["recorded_at"][:4]))] = float(r["value"])
    changes = []
    for r in plan:
        now = live.get((r["index_id"], r["year"]))
        if now is not None and now not in (r["old"], r["new"]) or now is None and r["old"] is not None:
            sys.exit(f"live value changed since review: index {r['index_id']} {r['year']} = {now}")
        if now != r["new"]:
            changes.append((r, now))
    deletes = []
    for year, old in GINI_DELETE.items():
        now = live.get((43, year))
        if now is not None and now != old:
            sys.exit(f"live value changed since review: index 43 {year} = {now}")
        if now is not None:
            deletes.append(year)
    for r, now in changes:
        print(f"  index {r['index_id']}  {r['year']}  {now} -> {r['new']:g}")
    for year in deletes:
        print(f"  index 43  {year}  {GINI_DELETE[year]} -> deleted")
    print(f"{len(changes) + len(deletes)} change(s)" + ("" if apply else " — check only, run with --apply to write"))
    if not apply:
        return

    stamp = datetime.now(timezone.utc).isoformat()
    for r, now in changes:
        rec = f"{r['year']}-01-01"
        open_rows = (sb.table("index_data_candidates").select("id,value")
                     .eq("index_id", r["index_id"]).eq("recorded_at", rec)
                     .in_("status", ["pending", "approved", "published"]).execute().data)
        stale = [c["id"] for c in open_rows if float(c["value"]) != r["new"]]
        if stale:
            sb.table("index_data_candidates").update({"status": "superseded"}).in_("id", stale).execute()
        sb.table("index_data_candidates").upsert({
            "index_id": r["index_id"], "recorded_at": rec, "label": str(r["year"]),
            "value": r["new"], "raw_value": r["raw"], "method": "table", "evidence": r["evidence"],
            "kind": "new" if now is None else "revision", "previous_value": now,
            "status": "published", "reviewed_by": REVIEWER, "reviewed_at": stamp,
        }, on_conflict="index_id,recorded_at,value,method").execute()
        sb.table("index_data").upsert({
            "index_id": r["index_id"], "recorded_at": rec, "label": str(r["year"]), "value": r["new"],
        }, on_conflict="index_id,recorded_at").execute()
    for year in deletes:
        rec = f"{year}-01-01"
        sb.table("index_data_candidates").update({"status": "superseded"}).eq("index_id", 43) \
            .eq("recorded_at", rec).in_("status", ["pending", "approved", "published"]).execute()
        sb.table("index_data").delete().eq("index_id", 43).eq("recorded_at", rec).execute()
    for iid, (_, info, source) in INDEXES.items():
        patch = {"source": source} | ({"info": info} if info else {})
        sb.table("indexes").update(patch).eq("id", iid).execute()
    print("written")


if __name__ == "__main__":
    main("--apply" in sys.argv)
