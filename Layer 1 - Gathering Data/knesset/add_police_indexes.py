#!/usr/bin/env python3
"""Add the six police-yearbook indexes to office_dashboard_source.db (idempotent).

Each value comes from the newest yearbook that prints it. 2016-2020 home burglaries are
from the ten-year chart on p. 24 of the 2025 edition; extortion 2018, 2019 and 2020 are
from the 2022, 2023 and 2024 editions.
"""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

DB = Path(__file__).resolve().parent / "office_dashboard_source.db"
SOURCE = "https://www.gov.il/he/departments/publications/reports/police_statistical_2025"
POLICE = "images/offices/המשרד לביטחון לאומי"
ROADS = "images/offices/משרד התחבורה"

# key, name, info, icon, office, is_kpi, chart, first year, values
INDEXES = [
    (64, "שיעור הפשיעה", "מספר תיקי החקירה שנפתחו בשנה לכל אלף תושבים",
     f"{POLICE}/kpi/שיעור הפשיעה.svg", "המשרד לביטחון לאומי", 1, "line", 2016,
     [38.1, 37.6, 35.3, 32.7, 30.4, 32.0, 31.3, 30.8, 28.8, 28.3]),
    (65, "פריצות לבתים", "מספר תיקי החקירה שנפתחו בשנה על פריצות לבתים",
     f"{POLICE}/kpi/התפרצויות לבתי דירה.svg", "המשרד לביטחון לאומי", 1, "bar", 2016,
     [18499, 17605, 14049, 12181, 8782, 8606, 8592, 7740, 5927, 6333]),
    (66, "שוטרים שעזבו את המשטרה",
     "מספר שוטרי הקבע שעזבו את המשטרה בשנה: התפטרות, פרישה לגמלאות, פיטורים או פטירה",
     f"{POLICE}/kpi/שוטרים שעזבו.svg", "המשרד לביטחון לאומי", 1, "bar", 2016,
     [957, 929, 1059, 1160, 1077, 1513, 2124, 1854, 1861, 2282]),
    (67, "סחיטה ודמי חסות", "מספר תיקי החקירה שנפתחו בשנה על סחיטה, כולל דמי חסות",
     f"{POLICE}/kpi/סחיטה ודמי חסות.svg", "המשרד לביטחון לאומי", 1, "bar", 2018,
     [1595, 1353, 1562, 1617, 1514, 1742, 1804, 2178]),
    (68, "תאונות דרכים חמורות", "מספר תאונות הדרכים הקשות והקטלניות בשנה",
     f"{ROADS}/תאונות דרכים חמורות.svg", "משרד התחבורה והבטיחות בדרכים", 1, "bar", 2016,
     [2064, 2314, 2086, 2061, 1726, 1938, 1915, 1909, 1914, 1854]),
    (69, "דוחות תנועה", "מספר דוחות התנועה שנתנה המשטרה בשנה, כולל אזהרות והזמנות לדין",
     f"{POLICE}/policy/דוחות תנועה.svg", "המשרד לביטחון לאומי", 0, "bar", 2016,
     [840520, 1209634, 1125979, 1242565, 1423775, 1240387, 1201322, 986058, 1090894, 1459604]),
]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(DB)
    with con:
        for key, name, info, icon, office, is_kpi, chart, first, values in INDEXES:
            (office_id,) = con.execute("SELECT id FROM offices WHERE name = ?", (office,)).fetchone()
            row = con.execute("SELECT name FROM indexes WHERE id = ?", (key,)).fetchone()
            if row and row[0] != name:
                raise SystemExit(f"index id {key} is already used by {row[0]!r}")
            con.execute(
                "INSERT OR REPLACE INTO indexes "
                "(id, name, info, icon, office_id, is_kpi, alert, chart_type, source, is_shown) "
                "VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 1)",
                (key, name, info, icon, office_id, is_kpi, chart, SOURCE),
            )
            con.execute("DELETE FROM indexes_data WHERE index_id = ?", (key,))
            con.executemany(
                "INSERT INTO indexes_data (index_id, label, value) VALUES (?, ?, ?)",
                [(key, str(first + i), v) for i, v in enumerate(values)],
            )
            print(f"{key} {name}: {len(values)} points")
    con.close()


if __name__ == "__main__":
    main()
