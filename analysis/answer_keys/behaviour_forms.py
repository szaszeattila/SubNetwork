"""Link intact NT-650 structures to catalogue parents via ChEMBL 37 forms."""
import gzip
import hashlib
import os
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

# ChEMBL 37 checksums.txt and the canonical child/parent pairs from the
# December 30 rebuild (molecule_hierarchy, excluding self links).
CHEMREPS = "chembl_37_chemreps.txt.gz"
CHEMREPS_SHA256 = "ea6181ce8dc7af41974e35b92e1febb0c9dcbe2c62f7ccc4a5d983ac19f696e7"
HIERARCHY_SHA256 = "399eab75df294a2c7bfc1fe6a291f798bf2fb78c0f2d90a1dc35a49af7c0ca5d"


def hierarchy(db, parents):
    rows = db.execute("""
        SELECT f.chembl_id, m.chembl_id
        FROM molecule_forms f LEFT JOIN molecules m USING (parent_molregno)
        WHERE f.is_parent=0 ORDER BY f.chembl_id
    """)
    links = {}
    for form, parent in rows:
        if parent not in parents or form in parents or form in links:
            raise ValueError(f"Invalid or duplicate form link for {form}")
        links[form] = parent
    payload = "".join(f"{f}\t{p}\n" for f, p in links.items()).encode()
    if hashlib.sha256(payload).hexdigest() != HIERARCHY_SHA256:
        raise ValueError("Expected the complete December 30 ChEMBL 37 form links")
    return links


def read_keys(lines, wanted, tested):
    # Retain catalogue IDs plus all exact hits in the release, so we can
    # distinguish missing structures from gaps in catalogue coverage.
    if next(lines, b"").rstrip().split(b"\t") != [
            b"chembl_id", b"canonical_smiles", b"standard_inchi", b"standard_inchi_key"]:
        raise ValueError("Unexpected ChEMBL chemical representations header")
    wanted = {cid.encode() for cid in wanted}
    tested = {key.encode() for key in tested}
    result = {}
    for line in lines:
        cid = line.split(b"\t", 1)[0]
        raw_key = line.rstrip(b"\r\n").rsplit(b"\t", 1)[-1]
        if cid not in wanted and raw_key not in tested:
            continue
        chembl_id, key = cid.decode(), raw_key.decode()
        if chembl_id in result or not re.fullmatch(r"[A-Z]{14}-[A-Z]{10}-[A-Z]", key):
            raise ValueError(f"Duplicate or invalid ChEMBL structure for {chembl_id}")
        result[chembl_id] = key
    return result


def resolve(samples, parents, links, keys):
    """One complete tested structure per question. Never mix wells across salts."""
    routes = defaultdict(list)
    for cid, row in parents.items():
        if keys.get(cid) != row["inchikey"]:
            raise ValueError(f"Parent structure mismatch for {cid}")
        if row["inchikey"]:
            routes[row["inchikey"]].append((cid, cid))
    for form, key in keys.items():
        if form not in parents:
            routes[key].append((form, links.get(form)))

    records, by_parent = {}, defaultdict(list)
    for key in sorted(samples):
        candidates = routes[key]
        if len(candidates) != 1:
            records[key] = {"status": "ambiguous" if candidates else "unmatched"}
            continue
        form, parent = candidates[0]
        if parent is None:
            records[key] = {"status": "outside_catalogue", "tested": form}
            continue
        records[key] = {"parent": parent, "tested": form}
        by_parent[parent].append(key)

    selected = {}
    for parent, group in by_parent.items():
        direct = parents[parent]["inchikey"]
        for key in group:
            if key == direct:
                status = "direct"
            elif direct in group:
                status = "parent_already_tested"
            elif len(group) > 1:
                status = "multiple_tested_forms"
            else:
                status = "form"
            records[key]["status"] = status
            if status in ("direct", "form"):
                selected[key] = parents[parent]
    return selected, records


def chloride_check(rows, library, samples, parents, records):
    """Reconcile the earlier single-Cl estimate. This never selects a match."""
    from rdkit import Chem, rdBase

    proposed, accepted = set(), set()
    with rdBase.BlockLogs():
        for row in rows:
            key = library[row["PlateWell"]]
            parts = row["SMILES"].split(".")
            if key not in samples or key in parents or len(parts) != 2 or "Cl" not in parts:
                continue
            parts.remove("Cl")
            guess = Chem.MolToInchiKey(Chem.MolFromSmiles(parts[0]))
            if guess in parents and guess not in samples:
                cid = parents[guess]["chembl_id"]
                proposed.add(cid)
                if records[key]["status"] == "form" and records[key]["parent"] == cid:
                    accepted.add(cid)
    return {"proposed_parents": len(proposed), "verified_same_form_and_parent": len(accepted)}


def match(root, graph, samples, rows, library, direct):
    parents = {p["chembl_id"]: p for p in graph["parents"]}
    if len(parents) != len(graph["parents"]) or graph["catalogue"]["release"] != "chembl_37":
        raise ValueError("Expected distinct ChEMBL 37 parents")
    path = Path(os.environ.get("SUBNETWORK_KEY_DB", root / "db/cohort1.db"))
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        links = hierarchy(db, parents)
    finally:
        db.close()
    archive = root / "db/cache/chembl37" / CHEMREPS
    with archive.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != CHEMREPS_SHA256:
            raise ValueError("Unexpected ChEMBL 37 structure archive")
    with gzip.open(archive) as lines:
        keys = read_keys(lines, parents.keys() | links.keys(), samples)
    selected, records = resolve(samples, parents, links, keys)
    counts = Counter(r["status"] for r in records.values())
    summary = dict(chemreps_sha256=CHEMREPS_SHA256, hierarchy_sha256=HIERARCHY_SHA256,
                   other_forms=len(links), forms_with_key=len(keys.keys() & links.keys()),
                   structures_by_status=dict(sorted(counts.items())),
                   chloride_check=chloride_check(rows, library, samples, direct, records))
    return selected, summary, records
