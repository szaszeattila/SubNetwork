"""Rebuild only the FDA and label inputs for an existing graph export.

This writes a separate analysis cache, never db/cohort1.db. The original
export fixes the ranking, MeSH memberships and parent identities. Verify every
parent against the pinned ChEMBL release before using its other forms. RxNav
is live, so keep the lookup date and version separate from the graph's date.
"""

import datetime
import json
import pathlib
import sqlite3
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from cohort import common, selection  # noqa: E402
import resolve_cohort_fda_classes as fda  # noqa: E402
import resolve_cohort_label_effects as labels  # noqa: E402
import resolve_cohort_mesh_structure as structures  # noqa: E402

OUTPUT = common.DB / "cache" / "answer_keys" / "inputs.sqlite"


def export():
    script = """
import { loadPayload, catalogue } from './analysis/similarity_harness/harness.mjs';
const data = loadPayload();
const columns = ['id', 'chembl_id', 'inchikey'].map(c => data.fields.molecules.indexOf(c));
if (columns.includes(-1)) throw Error('Missing identity column');
console.log(JSON.stringify({graph: catalogue(data),
  parents: data.molecules.map(row => columns.map(i => row[i]))}));
"""
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT))


def identities(db, chembl, parents):
    """Use only verified parent ids. Retain the standard backfill's form logic."""
    # The version table has a row for every upstream source, in no fixed order.
    if not chembl.execute("SELECT 1 FROM version WHERE lower(name)=?",
                          (common.CHEMBL_RELEASE,)).fetchone():
        raise ValueError("Unexpected ChEMBL release")
    db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE build_manifest(key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE molecules(parent_molregno INTEGER PRIMARY KEY, chembl_id TEXT UNIQUE, inchikey TEXT);
        CREATE TABLE molecule_forms(parent_molregno INTEGER, molregno INTEGER, chembl_id TEXT, is_parent INTEGER);
    """)
    db.executemany("INSERT INTO molecules VALUES(?,?,?)", parents)
    ids = [p for p, _, _ in parents]
    observed = {}
    for chunk in common.chunked(ids):
        marks = ",".join("?" * len(chunk))
        observed.update({p: (cid, key) for p, cid, key in chembl.execute(
            "SELECT m.molregno, m.chembl_id, c.standard_inchi_key FROM molecule_dictionary m"
            " LEFT JOIN compound_structures c ON c.molregno=m.molregno"
            f" WHERE m.molregno IN ({marks})", chunk)})
    for p, cid, key in parents:
        if observed.get(p) != (cid, key):
            raise ValueError(f"Parent identity mismatch for {cid}")
    families = selection._families_for(chembl, ids)
    other = sorted({m for p, family in families.items() for m in family if m != p})
    records = selection._records(chembl, other)
    db.executemany("INSERT INTO molecule_forms VALUES(?,?,?,0)", (
        (p, m, records[m]["chembl_id"]) for p, family in families.items() for m in family if p != m))
    return structures.structures_for(db, chembl)


def rebuild(db, source):
    graph = source["graph"]
    if not graph["built"] or graph["release"] != common.CHEMBL_RELEASE:
        raise ValueError("Expected a dated ChEMBL 37 graph")
    chembl = common.chembl()
    try:
        molecules = identities(db, chembl, source["parents"])
    finally:
        chembl.close()
    other_forms = sum(len(forms) - 1 for _, forms in molecules)
    print(f"Verified {len(molecules)} parents, {other_forms} other forms", flush=True)
    unii = structures.ensure_unii_file()
    by_key, member = structures.load_unii(unii)
    rx = fda.RxNav()
    rx.version()
    info = {"run_date": datetime.date.today().isoformat(), "unii_records": member,
            "unii_archive_sha256": common.sha256(unii), "chembl_release": graph["release"]}
    summary, _, detail, _ = fda.backfill(db, molecules, by_key, rx, info)
    if detail["failed"]:
        raise ValueError(f"{len(detail['failed'])} failed RxNav lookups. Rerun to retry.")
    print(summary["counts"], flush=True)
    archive = labels.ensure_pinned(labels.ONSIDES_FILE, labels.ONSIDES_URL, labels.ONSIDES_SHA256)
    ontology = labels.ensure_pinned(labels.ADRECS_FILE, labels.ADRECS_URL, labels.ADRECS_SHA256)
    ingredients = detail["ingredient"]
    counts, effects, terms, _ = labels.read_onsides(archive, set(ingredients.values()))
    rows = labels.resolve(ingredients, counts, effects, terms, labels.load_hierarchy(ontology))
    labels.write(db, *rows)
    metadata = dict(info, graph=graph, other_forms=other_forms, fda_counts=summary["counts"],
                    lookups_failed=len(detail["failed"]), rxnav=summary["rxnav_version"],
                    rxnav_cache_sha256=summary["rxnav_cache_sha256"],
                    onsides=labels.ONSIDES_VERSION, onsides_sha256=labels.ONSIDES_SHA256,
                    adrecs=labels.ADRECS_VERSION, adrecs_sha256=labels.ADRECS_SHA256)
    db.execute("INSERT INTO build_manifest VALUES('answer_key_inputs', ?)",
               (json.dumps(metadata, sort_keys=True),))
    print(f"{len(rows[0])} labelled molecules, {len(rows[1])} effects")


def main():
    source = export()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as tmp:
        path = pathlib.Path(tmp) / OUTPUT.name
        db = sqlite3.connect(path)
        try:
            with db:
                rebuild(db, source)
        finally:
            db.close()
        path.replace(OUTPUT)
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
