#!/usr/bin/env python3
"""Read what FDA's own drug labels say a catalogue molecule is approved for (D29).

ChEMBL's Approved for a disease is wrong in both directions. 228 in-scope
diseases rest on a WHO ATC class and nothing else, which is how a drug is filed
and not an approval: phenelzine's depression is one FDA approves and caffeine's
ADHD one it does not. And ChEMBL 37 has no approval at all for some FDA has
given: suzetrigine for acute pain, nipocalimab for myasthenia gravis. A US
label states its approved uses in words, so this reads them, as a second
source beside ChEMBL's (the user, 2026-12-24).

The drug is matched by identifier alone (invariant 15). A molecule's UNIIs are
the ones FDA registers for its structure and its salts' (InChIKey, in FDA's
UNII file) and the one DrugCentral files with its ChEMBL ID, which is the only
route a protein has; a UNII reaching two entries is refused. Only a label
carrying an application (NDA, ANDA, BLA) or sold under an OTC monograph is
read; FDA publishes the labels of products it never approved, and those say
nothing here (D23).

The disease is not matched by a program. An indication is a sentence, and
"not indicated for" names a disease as plainly as "indicated for" does. So
`review` prints each candidate beside the label's words, whoever reviews it
reads them and decides, and the decision is written in config/cohort1_fda_indications.json with the set id
and the words it rests on (or, in `considered_and_not_entered`, the reason it
was turned down). `check` refuses an entry whose words are no longer in its
label, or whose label is not of its molecule.

  fetch     download openFDA's bulk label files (1.8 GB), cached
  extract   keep the labels that carry a catalogue molecule's UNII, and every
            label the committed file quotes
  review    print the candidates not yet decided
  check     check the committed file against the labels it quotes

`extract` reads DrugCentral's dump, so it needs pg_restore
(docs/REPRODUCING.md). Nothing here is part of a build: the committed file is
read by scripts/resolve_cohort_fda_indications.py, offline.
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
import pathlib
import re
import sqlite3
import sys
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from cohort import common  # noqa: E402

CACHE = ROOT / "db" / "cache" / "openfda"
INDEX_URL = "https://api.fda.gov/download.json"
LABELS = CACHE / "catalogue_labels.json.gz"
UNIIS = CACHE / "catalogue_uniis.json"
REVIEWED = ROOT / "config" / "cohort1_fda_indications.json"
USER_AGENT = "SubNetwork/1.0 (drug-target interaction map)"

APPLICATION = re.compile(r"^(NDA|ANDA|BLA)", re.I)
MONOGRAPH = re.compile(r"^(M\d{3}|part\d{3})", re.I)


# ------------------------------------------------------------------ fetch

def _download(url: str, path: pathlib.Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    tmp = path.with_suffix(path.suffix + ".part")
    with urllib.request.urlopen(req, timeout=300) as src, open(tmp, "wb") as out:
        while chunk := src.read(1 << 20):
            out.write(chunk)
    tmp.replace(path)


def fetch(refresh: bool = False) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    index = CACHE / "download.json"
    if refresh or not index.exists():
        _download(INDEX_URL, index)
    label = json.loads(index.read_text())["results"]["drug"]["label"]
    for part in label["partitions"]:
        path = CACHE / part["file"].rsplit("/", 1)[1]
        if refresh or not path.exists():
            _download(part["file"], path)
    print(f"openFDA labels of {label['export_date']}: {label['total_records']} in "
          f"{len(label['partitions'])} files")


# ---------------------------------------------------------------- extract

def catalogue_uniis(conn, chembl, by_inchikey: dict, identifiers: list[dict]) -> dict[str, int]:
    """{UNII: parent_molregno}, refusing a UNII that reaches two entries."""
    import resolve_cohort_drugcentral as dc
    import resolve_cohort_mesh_structure as ms
    reached = collections.defaultdict(set)
    for parent, structures in ms.structures_for(conn, chembl):
        for _, key in structures:
            for u in by_inchikey.get(key, ()):
                reached[u].add(parent)
    matched, _ = dc.match(conn, identifiers)
    parent_of_struct = {s: p for p, s in matched.items()}
    for r in identifiers:
        if r["id_type"] == "UNII" and int(r["struct_id"]) in parent_of_struct:
            reached[r["identifier"]].add(parent_of_struct[int(r["struct_id"])])
    return {u: next(iter(ps)) for u, ps in reached.items() if len(ps) == 1}


def label_kind(applications: list[str]) -> str | None:
    """'label' for an approved application, 'monograph' for an OTC monograph, or None."""
    if any(APPLICATION.match(a) for a in applications):
        return "label"
    if any(MONOGRAPH.match(a) for a in applications):
        return "monograph"
    return None


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def reviewed() -> dict:
    return json.loads(REVIEWED.read_text(encoding="utf-8"))


def read_label(rec: dict, uniis: dict[str, int], quoted=frozenset()) -> dict | None:
    """One openFDA label that states a use, where it is an approved product's of
    a catalogue molecule or one the committed file quotes. openFDA files some
    labels, mostly of drugs no longer sold, with no codes at all."""
    o = rec.get("openfda") or {}
    parents = sorted({uniis[u] for u in o.get("unii", []) if u in uniis})
    kind = label_kind(o.get("application_number", []))
    text = " ".join(rec.get("indications_and_usage") or [])
    if not text.strip() or not (parents and kind or rec.get("set_id") in quoted):
        return None
    return {"set_id": rec.get("set_id"), "parents": parents, "kind": kind,
            "applications": sorted(o.get("application_number", [])),
            "substances": sorted(o.get("substance_name", [])),
            "n_active": len(set(o.get("unii", []))),
            "brand": (o.get("brand_name") or [None])[0],
            "manufacturer": (o.get("manufacturer_name") or [None])[0],
            "effective": rec.get("effective_time"),
            "text": squash(text)}


def _read_part(args) -> list[dict]:
    path, uniis, quoted = args
    with zipfile.ZipFile(path) as zf:
        with zf.open(zf.namelist()[0]) as fh:
            doc = json.load(fh)
    return [r for r in (read_label(x, uniis, quoted) for x in doc["results"]) if r]


def extract(db: pathlib.Path, workers: int = 3) -> None:
    import resolve_cohort_drugcentral as dc
    import resolve_cohort_mesh_structure as ms
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    by_key, _ = ms.load_unii(ms.UNII_FILE)
    uniis = catalogue_uniis(conn, common.chembl(), by_key, dc.read_dump()["identifier"])
    UNIIS.write_text(json.dumps(uniis, indent=0, sort_keys=True))
    label = json.loads((CACHE / "download.json").read_text())["results"]["drug"]["label"]
    parts = [CACHE / p["file"].rsplit("/", 1)[1] for p in label["partitions"]]
    quoted = frozenset(e["set_id"] for e in reviewed()["entries"])
    kept = []
    with ProcessPoolExecutor(workers) as pool:
        for rows in pool.map(_read_part, [(p, uniis, quoted) for p in parts]):
            kept.extend(rows)
    kept.sort(key=lambda r: r["set_id"])
    with gzip.open(LABELS, "wt", encoding="utf-8") as fh:
        json.dump({"export_date": label["export_date"], "labels": kept}, fh)
    print(f"{len(uniis)} UNIIs of {len(set(uniis.values()))} molecules; {len(kept)} labels of "
          f"{len({p for r in kept for p in r['parents']})} molecules kept")


# ----------------------------------------------------------------- review

def mesh_terms(scope: dict[str, str]) -> dict[str, set[str]]:
    """{a MeSH entry term, lower case: the in-scope headings it names}."""
    import xml.etree.ElementTree as ET
    import resolve_cohort_mesh_structure as ms
    path = sorted((ms.pharm.CACHE / "mesh").glob("desc*"))[-1]
    terms = collections.defaultdict(set)
    with (gzip.open(path) if path.suffix == ".gz" else open(path, "rb")) as fh:
        for _, el in ET.iterparse(fh):
            if el.tag != "DescriptorRecord":
                continue
            ui = el.findtext("DescriptorUI")
            for t in el.iter("Term") if ui in scope else ():
                name = t.findtext("String") or ""
                turned = " ".join(reversed([x.strip() for x in name.split(",")]))
                for x in {name, turned}:
                    if len(x) > 4:
                        terms[fold(x)].add(ui)
            el.clear()
    return terms


def fold(text: str) -> str:
    text = re.sub("[\u00ae\u2122]", "", text.lower().replace("\u2019", "'"))
    return re.sub(r"[\s-]+", " ", text).strip()


def _named(args):
    parent, labels, terms = args
    rx = re.compile(r"\b(?:" + "|".join(re.escape(t) for t in
                                        sorted(terms, key=len, reverse=True)) + r")(?:s|es)?\b")
    found = {}
    for lab in labels:
        text = fold(lab["text"])
        for m in rx.finditer(text):
            word = m.group(0)
            for ui in terms.get(word) or terms.get(re.sub("e?s$", "", word)) or ():
                found.setdefault(ui, (lab["set_id"], lab["n_active"],
                                      text[max(0, m.start() - 110):m.end() + 50]))
    return parent, found


def review(db: pathlib.Path, workers: int = 6) -> None:
    """The conditions a label names that the page does not call approved, or
    calls approved by WHO class alone, and that nobody has decided on. For a
    molecule with no approved condition at all, any in-scope one is listed."""
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    scope = dict(conn.execute("SELECT mesh_id, label FROM indication_scope WHERE in_scope = 1"))
    who = {p: (c, n) for p, c, n in conn.execute(
        "SELECT parent_molregno, chembl_id, pref_name FROM molecules")}
    rows = collections.defaultdict(lambda: collections.defaultdict(set))
    for p, m, h, phase, basis in conn.execute(
            "SELECT parent_molregno, mesh_id, mesh_heading, phase_label, approval_basis"
            " FROM molecule_indications"):
        scope.setdefault(m, h)
        rows[p][m].add(basis if phase == "Approved" else None)
    done = reviewed()
    done = {(e["chembl_id"], e["mesh_id"])
            for e in done["entries"] + done["considered_and_not_entered"]}
    labels = collections.defaultdict(dict)
    with gzip.open(LABELS, "rt", encoding="utf-8") as fh:
        for r in sorted(json.load(fh)["labels"], key=lambda r: (r["n_active"] > 1,
                                                                -int(r["effective"] or 0))):
            for p in r["parents"] if r["kind"] == "label" else ():
                if len(labels[p]) < 12:
                    labels[p].setdefault(r["text"][:300], r)
    terms = dict(mesh_terms(scope))
    n = 0
    with ProcessPoolExecutor(workers) as pool:
        for p, found in pool.map(_named, [(p, list(v.values()), terms)
                                          for p, v in sorted(labels.items())], chunksize=8):
            approved = {m for m, b in rows[p].items() if b - {None, "atc"}}
            for m, (set_id, n_active, words) in found.items():
                if m in approved or (who[p][0], m) in done or (approved and m not in rows[p]):
                    continue
                n += 1
                print(f"{who[p][1]} {who[p][0]} | {scope[m]} {m} | {set_id}"
                      f"{' combination' if n_active > 1 else ''} | ...{words}")
    print(f"{n} candidates undecided")


# ------------------------------------------------------------------ check

def problems(entries: list[dict], labels: dict[str, dict], parent_of: dict[str, int]) -> list[str]:
    """What the labels no longer bear out, one line each."""
    out = []
    for e in entries:
        name = f"{e['name']} / {e['mesh_heading']}"
        lab = labels.get(e["set_id"])
        if lab is None:
            out.append(f"{name}: label {e['set_id']} is not in openFDA's files")
            continue
        if e["matched_by"] == "unii" and parent_of.get(e["chembl_id"]) not in lab["parents"]:
            out.append(f"{name}: label {e['set_id']} carries no UNII of {e['chembl_id']}")
        if e["verdict"] == "names_it" and squash(e["words"]) not in lab["text"]:
            out.append(f"{name}: label {e['set_id']} no longer says \"{e['words']}\"")
    return out


def check(db: pathlib.Path) -> int:
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    parent_of = {c: p for p, c in conn.execute("SELECT parent_molregno, chembl_id FROM molecules")}
    with gzip.open(LABELS, "rt", encoding="utf-8") as fh:
        doc = json.load(fh)
    entries = reviewed()["entries"]
    bad = problems(entries, {r["set_id"]: r for r in doc["labels"]}, parent_of)
    print("\n".join(bad + [f"{len(entries)} entries checked against openFDA's labels of "
                           f"{doc['export_date']}: {len(bad)} not borne out"]))
    return 1 if bad else 0


STEPS = ("fetch", "extract", "review", "check")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("step", choices=STEPS)
    parser.add_argument("--refresh", action="store_true", help="fetch: download again")
    parser.add_argument("--db", type=pathlib.Path, default=common.COHORT_DB)
    args = parser.parse_args(argv)
    if args.step == "fetch":
        fetch(args.refresh)
    elif args.step == "extract":
        extract(args.db)
    elif args.step == "review":
        review(args.db)
    else:
        return check(args.db)
    return 0


if __name__ == "__main__":
    sys.exit(main())
