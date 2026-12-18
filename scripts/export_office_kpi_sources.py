"""Write src/content/officeKpiSources.ts from the Layer 1 office KPI YAML files.

Read-only over the pipeline config (kpi_sources.yaml, documents.yaml). Re-run
after either file changes:  python3 scripts/export_office_kpi_sources.py
"""

from __future__ import annotations

import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
OFFICES = ROOT / "Layer 1 - Gathering Data" / "Offices"
OUT = ROOT / "src" / "content" / "officeKpiSources.ts"


def main() -> None:
    entries = yaml.safe_load((OFFICES / "kpi_sources.yaml").read_text(encoding="utf-8"))
    docs = yaml.safe_load((OFFICES / "documents.yaml").read_text(encoding="utf-8")) or {}

    sources = []
    for e in entries:
        adapter = str(e["adapter"])
        family, _, sub = adapter.partition(":")
        sources.append(
            {
                "key": e["key"],
                "adapter": adapter,
                "family": family,
                "docKey": sub if family == "document" and sub else None,
                "params": e.get("params") or {},
                "currentSource": (e.get("current_source") or "").strip() or None,
                "notes": (e.get("notes") or "").strip() or None,
            }
        )

    documents = {}
    for key, spec in docs.items():
        disc = spec.get("discover") or {}
        pages = [p for p in [disc.get("page"), *(disc.get("page_templates") or [])] if p]
        documents[key] = {
            "docKey": key,
            "title": spec.get("title") or key,
            "extractor": spec.get("extractor"),
            "frequency": spec.get("frequency"),
            "pages": pages,
            "seedUrls": list(disc.get("seed_urls") or []),
            "indexes": sorted(int(k) for k in (spec.get("indexes") or {})),
        }

    body = f"""/** Auto-derived from Layer 1 kpi_sources.yaml + documents.yaml.
 *  Regenerate: python3 scripts/export_office_kpi_sources.py */
export type OfficeKpiSource = {{
  key: number
  /** Full adapter string from kpi_sources.yaml, e.g. "document:police_yearbook". */
  adapter: string
  family: string
  docKey: string | null
  params: Record<string, unknown>
  /** Where the figures were originally taken from (reference link). */
  currentSource: string | null
  notes: string | null
}}

export type OfficeKpiDocumentSpec = {{
  docKey: string
  title: string
  extractor: string | null
  frequency: string | null
  /** Listing pages the pipeline searches for new editions. */
  pages: string[]
  /** Known edition URLs the pipeline falls back to. */
  seedUrls: string[]
  indexes: number[]
}}

export const OFFICE_KPI_SOURCES: OfficeKpiSource[] = {json.dumps(sources, ensure_ascii=False, indent=2)}

export const OFFICE_KPI_DOCUMENTS: Record<string, OfficeKpiDocumentSpec> = {json.dumps(documents, ensure_ascii=False, indent=2)}
"""
    OUT.write_text(body, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(sources)} sources, {len(documents)} documents")


if __name__ == "__main__":
    main()
