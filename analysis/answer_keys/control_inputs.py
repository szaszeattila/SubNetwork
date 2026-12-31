"""Build step 5 controls from the exported parents and ChEMBL 37.

The default reads the pinned SQLite release. --api is an alternative
while the ChEMBL data service is serving the same release. No molecule
structures or cohort identifiers are submitted to the service.
"""
import argparse
import collections
import json
import os
import pathlib
import sqlite3
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
RELEASE = "chembl_37"
API = "https://www.ebi.ac.uk/chembl/api/data/"


def phase4_sqlite(path):
    db = sqlite3.connect(pathlib.Path(path).resolve().as_uri() + "?mode=ro", uri=True)
    try:
        if not db.execute("SELECT 1 FROM version WHERE lower(name)=?", (RELEASE,)).fetchone():
            raise ValueError("Unexpected ChEMBL release")
        yield from db.execute("""
            SELECT d.drugind_id, m.chembl_id, d.mesh_id
            FROM drug_indication d
            LEFT JOIN molecule_hierarchy h ON h.molregno=d.molregno
            JOIN molecule_dictionary m ON m.molregno=COALESCE(h.parent_molregno,d.molregno)
            WHERE d.max_phase_for_ind=4
        """)
    finally:
        db.close()


def phase4_api(get):
    def check_release():
        if get("status.json")["chembl_db_version"].lower() != RELEASE:
            raise ValueError("The service has moved on. Use the ChEMBL 37 SQLite release.")

    check_release()
    offset, total = 0, None
    while total is None or offset < total:
        page = get("drug_indication.json?max_phase_for_ind=4&limit=1000&only=drugind_id,"
                   "molecule_chembl_id,parent_molecule_chembl_id,mesh_id,max_phase_for_ind"
                   f"&offset={offset}")
        meta, rows = page["page_meta"], page["drug_indications"]
        if total is None:
            total = meta["total_count"]
        if not rows or meta["offset"] != offset or meta["total_count"] != total:
            raise ValueError("Inconsistent indication pages")
        for r in rows:
            if float(r["max_phase_for_ind"]) != 4:
                raise ValueError("Unexpected phase")
            yield (r["drugind_id"], r["parent_molecule_chembl_id"] or r["molecule_chembl_id"],
                   r["mesh_id"])
        offset += len(rows)
    check_release()
    if offset != total:
        raise ValueError("Unexpected indication count")


def indications(parents, rows):
    seen = set()
    uses = collections.defaultdict(set)
    for record, parent, mesh in rows:
        if record in seen:
            raise ValueError("Duplicate drugind_id")
        seen.add(record)
        if parent in parents and mesh:
            uses[parent].add(mesh)
    if not uses:
        raise ValueError("No phase-4 indications matched the export")
    return {"release": RELEASE, "phase": 4, "source_rows": len(seen),
            "uses": {k: sorted(v) for k, v in sorted(uses.items())}}


def structures(rows):
    # Only this command needs RDKit. Fingerprints and scaffold strings stay local.
    import rdkit
    from rdkit import Chem
    from rdkit.Chem import rdFingerprintGenerator
    from rdkit.Chem.Scaffolds import MurckoScaffold

    fp = rdFingerprintGenerator.GetMorganGenerator(radius=2, fpSize=2048, includeChirality=False)
    results, failed = [], []
    for cid, smiles in rows:
        if not smiles:
            results.append(None)
            continue
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            failed.append(cid)
            results.append(None)
            continue
        bits = list(fp.GetFingerprint(mol).GetOnBits())
        scaffold = MurckoScaffold.MurckoScaffoldSmiles(mol=mol, includeChirality=False)
        results.append([bits, scaffold or None])
    return {"rdkit": rdkit.__version__, "radius": 2, "bits": 2048, "chirality": False,
            "failed": failed, "structures": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    flags = parser.add_mutually_exclusive_group()
    flags.add_argument("--structures", action="store_true")
    flags.add_argument("--api", action="store_true")
    args = parser.parse_args()
    if args.structures:
        json.dump(structures(json.load(sys.stdin)), sys.stdout)
        return
    from rebuild_inputs import export
    data = export()
    if data["graph"]["release"] != RELEASE:
        raise ValueError("Unexpected graph release")
    if args.api:
        import requests
        from requests.adapters import HTTPAdapter
        from urllib3.util.retry import Retry

        session = requests.Session()
        session.mount(API, HTTPAdapter(max_retries=Retry(
            total=4, backoff_factor=2, status_forcelist=[429, 500, 502, 503, 504])))

        def get(resource):
            response = session.get(API + resource, timeout=90)
            response.raise_for_status()
            return response.json()

        rows = phase4_api(get)
    else:
        rows = phase4_sqlite(os.environ["CHEMBL_SQLITE_PATH"])
    result = indications({cid for _, cid, _ in data["parents"]}, rows)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
