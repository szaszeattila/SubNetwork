#!/usr/bin/env python3
"""Backfill molecule_us_labels in db/cohort1.db: what FDA's drug labels say about a condition (D29).

ChEMBL calls 228 in-scope diseases Approved on a WHO ATC class and nothing
else, and misses approvals FDA has given (suzetrigine for acute pain). This
lays a second source beside it: config/cohort1_fda_indications.json, where
each entry is one molecule and one condition, read off a US label and decided
on one at a time (scripts/check_fda_indications.py) - `names_it`, with the label's words, or
`does_not_name_it` for a WHO-class-only disease no US label of the drug lists.

It never changes ChEMBL's record: molecule_indications keeps ChEMBL's phase
and basis, and the page puts the two side by side. Display only, never an
admission route and never evidence about a target. FDA is one regulator, so a
label that does not name a condition says nothing about approval elsewhere.

Offline: reads the committed file only. Writes only molecule_us_labels and one
build_manifest key. Idempotent, with --dry-run.
"""
from __future__ import annotations

import argparse
import collections
import json
import pathlib
import re
import sqlite3
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from cohort import common  # noqa: E402

REVIEWED = common.ROOT / "config" / "cohort1_fda_indications.json"
VERDICTS = ("names_it", "does_not_name_it")
SET_ID = re.compile(r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")

DDL = """
CREATE TABLE IF NOT EXISTS molecule_us_labels (
    parent_molregno INTEGER NOT NULL REFERENCES molecules(parent_molregno),
    mesh_id         TEXT NOT NULL,
    mesh_heading    TEXT NOT NULL,
    verdict         TEXT NOT NULL CHECK (verdict IN ('names_it', 'does_not_name_it')),
    words           TEXT,
    set_id          TEXT NOT NULL,
    application     TEXT,
    combined_with   TEXT,
    PRIMARY KEY (parent_molregno, mesh_id)
)
"""


def rows_of(conn, entries: list[dict]) -> list[tuple]:
    """The table's rows, refusing any entry this catalogue cannot hold."""
    parent_of = {c: p for p, c in conn.execute("SELECT parent_molregno, chembl_id FROM molecules")}
    scope = {m for m, in conn.execute("SELECT mesh_id FROM indication_scope WHERE in_scope = 1")}
    here = set(conn.execute("SELECT DISTINCT parent_molregno, mesh_id FROM molecule_indications"))
    rows, seen = [], set()
    for e in entries:
        name = f"{e['chembl_id']} / {e['mesh_heading']}"
        p = parent_of.get(e["chembl_id"])
        if p is None:
            raise common.PolicyError(f"{name}: no such molecule in the catalogue")
        if e["mesh_id"] not in scope and (p, e["mesh_id"]) not in here:
            raise common.PolicyError(f"{name}: {e['mesh_id']} is outside the adopted scope")
        if (p, e["mesh_id"]) in seen:
            raise common.PolicyError(f"{name}: entered twice")
        if e["verdict"] not in VERDICTS or not SET_ID.match(e["set_id"]):
            raise common.PolicyError(f"{name}: verdict or set id not understood")
        if (e["verdict"] == "names_it") != bool(e.get("words")):
            raise common.PolicyError(f"{name}: a label that names it needs its words, and only then")
        seen.add((p, e["mesh_id"]))
        rows.append((p, e["mesh_id"], e["mesh_heading"], e["verdict"], e.get("words"), e["set_id"],
                     e.get("application"), "|".join(e.get("combined_with") or []) or None))
    return sorted(rows)


def backfill(conn, doc: dict, sha256: str | None = None) -> dict:
    conn.execute(DDL)
    rows = rows_of(conn, doc["entries"])
    conn.execute("DELETE FROM molecule_us_labels")
    conn.executemany("INSERT INTO molecule_us_labels VALUES (?,?,?,?,?,?,?,?)", rows)
    bases = collections.defaultdict(set)
    for p, m, phase, basis in conn.execute("SELECT parent_molregno, mesh_id, phase_label,"
                                           " approval_basis FROM molecule_indications"):
        bases[(p, m)].add(basis if phase == "Approved" else None)
    kinds = collections.Counter()
    for r in rows:
        approved = bases.get((r[0], r[1]), set()) - {None}
        kinds["not_listed" if r[3] == "does_not_name_it" else
              "confirms_who_class" if approved == {"atc"} else
              "confirms_chembl" if approved else "chembl_has_no_approval"] += 1
    summary = {"source": "openFDA drug labels", "export_date": doc["openfda_export_date"],
               "reviewed": doc["reviewed"], "sha256": sha256, "entries": len(rows),
               "molecules": len({r[0] for r in rows}), **dict(sorted(kinds.items()))}
    conn.execute("INSERT OR REPLACE INTO build_manifest(key, value) VALUES (?, ?)",
                 ("fda_indications", json.dumps(summary)))
    return summary


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="report, write nothing")
    parser.add_argument("--db", type=pathlib.Path, default=common.COHORT_DB)
    args = parser.parse_args(argv)
    if not args.db.exists():
        raise SystemExit(f"{args.db} does not exist.")
    conn = sqlite3.connect(args.db, isolation_level=None)
    try:
        conn.execute("BEGIN")
        s = backfill(conn, json.loads(REVIEWED.read_text(encoding="utf-8")),
                     common.sha256(REVIEWED))
        conn.execute("ROLLBACK" if args.dry_run else "COMMIT")
    finally:
        conn.close()
    print(json.dumps(s, indent=1) + ("\ndry run, nothing written" if args.dry_run else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
