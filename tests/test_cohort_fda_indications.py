"""D29: FDA's drug labels as a second approval source, beside ChEMBL's.

Offline: the committed file is checked against itself and against fixtures;
checking it against openFDA's labels is `check_fda_indications.py check`.

Run with: python3 -m unittest discover -s tests
"""
import copy
import json
import pathlib
import re
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))

import check_fda_indications as check  # noqa: E402
import resolve_cohort_fda_indications as fda  # noqa: E402
from cohort import common  # noqa: E402

SCHEMA = (common.ROOT / "db" / "schema_cohort.sql").read_text()
SET = "3fbc4abf-0f3a-4a1f-92e7-3c21b3a9a000"


def entry(cid, mesh, heading, **over):
    return {"chembl_id": cid, "name": "X", "mesh_id": mesh, "mesh_heading": heading,
            "verdict": "names_it", "words": "treatment of " + heading, "set_id": SET,
            "application": "NDA1", "matched_by": "unii", **over}


def doc(*entries):
    return {"openfda_export_date": "2026-12-24", "reviewed": "2026-12-24", "entries": list(entries)}


def cohort_db():
    from cohort import build
    conn = sqlite3.connect(":memory:")
    conn.executescript(SCHEMA)
    status, gap = build.evidence_status_of([])
    for p in (1, 2):
        conn.execute("INSERT INTO molecules(parent_molregno, chembl_id, in_cohort, is_seed,"
                     " route_atc_n, route_indication, admission_reason, evidence_status,"
                     " gap_reason) VALUES (?,?,1,0,1,0,'route_atc_n',?,?)",
                     (p, f"CHEMBL{p}", status, gap))
    cols = [r[1] for r in conn.execute("PRAGMA table_info(indication_scope)")]
    need = {r[1] for r in conn.execute("PRAGMA table_info(indication_scope)") if r[3]}
    for mesh, name, inside in (("D1", "Pain", 1), ("D2", "Epilepsy", 1), ("D3", "Hypertension", 0)):
        row = {"mesh_id": mesh, "label": name, "in_scope": inside}
        for c in need - set(row):
            row[c] = "x"
        conn.execute(f"INSERT INTO indication_scope({','.join(row)}) VALUES"
                     f" ({','.join('?' * len(row))})", list(row.values()))
    assert {"mesh_id", "label", "in_scope"} <= set(cols)
    return conn


class CommittedFileTest(unittest.TestCase):
    """What a reader of the page is told, so held to its own rules."""

    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads(fda.REVIEWED.read_text(encoding="utf-8"))

    def test_each_pair_is_decided_once(self):
        keys = [(e["chembl_id"], e["mesh_id"])
                for e in self.doc["entries"] + self.doc["considered_and_not_entered"]]
        self.assertEqual(len(keys), len(set(keys)))

    def test_an_approval_carries_words_and_a_silence_carries_none(self):
        for e in self.doc["entries"]:
            with self.subTest(e["name"], heading=e["mesh_heading"]):
                self.assertIn(e["verdict"], fda.VERDICTS)
                self.assertEqual(e["verdict"] == "names_it", bool(e.get("words")))
                self.assertRegex(e["set_id"], fda.SET_ID)
                self.assertIn(e["matched_by"], ("unii", "review"))
                if e.get("words"):
                    self.assertEqual(e["words"], check.squash(e["words"]))

    def test_no_otc_monograph_is_taken_for_an_approval(self):
        for e in self.doc["entries"]:
            if e["application"]:
                self.assertRegex(e["application"], r"^(NDA|ANDA|BLA)\d+$", e["name"])

    def test_each_refusal_has_its_reason(self):
        self.assertTrue(all(e["reason"] for e in self.doc["considered_and_not_entered"]))


class BackfillTest(unittest.TestCase):
    def test_it_writes_its_table_and_leaves_chembls_record_alone(self):
        conn = cohort_db()
        before = conn.execute("SELECT * FROM molecule_indications").fetchall()
        d = doc(entry("CHEMBL1", "D1", "Pain", combined_with=["a", "b"]),
                entry("CHEMBL2", "D2", "Epilepsy", verdict="does_not_name_it", words=None))
        for _ in range(2):   # idempotent
            s = fda.backfill(conn, d, "abc")
        rows = conn.execute("SELECT parent_molregno, mesh_id, verdict, words, combined_with"
                            " FROM molecule_us_labels").fetchall()
        self.assertEqual(rows, [(1, "D1", "names_it", "treatment of Pain", "a|b"),
                                (2, "D2", "does_not_name_it", None, None)])
        self.assertEqual((s["chembl_has_no_approval"], s["not_listed"]), (1, 1))
        self.assertEqual(conn.execute("SELECT * FROM molecule_indications").fetchall(), before)
        kept = json.loads(conn.execute("SELECT value FROM build_manifest WHERE key ="
                                       " 'fda_indications'").fetchone()[0])
        self.assertEqual((kept["sha256"], kept["export_date"]), ("abc", "2026-12-24"))

    def test_an_entry_the_catalogue_cannot_hold_stops_it(self):
        good = entry("CHEMBL1", "D1", "Pain")
        for bad in (entry("CHEMBL9", "D1", "Pain"), entry("CHEMBL1", "D3", "Hypertension"),
                    entry("CHEMBL1", "D2", "Epilepsy", words=None),
                    entry("CHEMBL1", "D2", "Epilepsy", set_id="javascript:1"),
                    entry("CHEMBL1", "D2", "Epilepsy", verdict="maybe"), copy.deepcopy(good)):
            with self.assertRaises(common.PolicyError):
                fda.backfill(cohort_db(), doc(good, bad))


class ExportTest(unittest.TestCase):
    def export(self, conn):
        from cohort import export as export_mod
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            disk = sqlite3.connect(str(d / "cohort.db"))
            conn.commit()
            conn.backup(disk)
            disk.close()
            export_mod.export(db_path=d / "cohort.db", out_dir=d / "viz", backup=False)
            text = (d / "viz" / "graph.data.js").read_text()
        return json.loads(re.search(r"const COHORT_GRAPH = (.*);\n$", text, re.S).group(1)
                          if "const COHORT_GRAPH = " in text
                          else re.search(r"= (\{.*\});?\s*$", text, re.S).group(1))

    def test_labels_travel_beside_the_indications(self):
        conn = cohort_db()
        fda.backfill(conn, doc(entry("CHEMBL1", "D1", "Pain", combined_with=["a"]),
                               entry("CHEMBL2", "D2", "Epilepsy", verdict="does_not_name_it",
                                     words=None)))
        p = self.export(conn)
        s = p["strings"]
        row = p["us_labels"]["1"][0]
        self.assertEqual([row[0], s[row[1]], row[2], s[row[3]], row[4], row[5], s[row[6]]],
                         ["D1", "Pain", 1, "treatment of Pain", SET, "NDA1", "a"])
        self.assertEqual(p["us_labels"]["2"][0][2:], [0, None, SET, "NDA1"])
        self.assertEqual(p["indications"], {})

    def test_a_database_without_the_table_still_exports(self):
        conn = cohort_db()
        conn.execute("DROP TABLE molecule_us_labels")
        self.assertEqual(self.export(conn)["us_labels"], {})


class CheckTest(unittest.TestCase):
    LABEL = {"set_id": SET, "parents": [1], "text": "X is indicated for the treatment of Pain in adults."}

    def test_a_quotation_its_label_no_longer_carries_is_reported(self):
        parent = {"CHEMBL1": 1, "CHEMBL2": 2}
        ok = entry("CHEMBL1", "D1", "Pain")
        self.assertEqual(check.problems([ok], {SET: self.LABEL}, parent), [])
        self.assertIn("no longer says", check.problems(
            [entry("CHEMBL1", "D2", "Epilepsy")], {SET: self.LABEL}, parent)[0])
        self.assertIn("carries no UNII", check.problems(
            [entry("CHEMBL2", "D1", "Pain")], {SET: self.LABEL}, parent)[0])
        self.assertIn("is not in", check.problems([ok], {}, parent)[0])

    def test_a_label_counts_only_for_an_approved_product_unless_quoted(self):
        rec = {"set_id": SET, "indications_and_usage": ["treatment of  Pain"], "openfda": {}}
        self.assertIsNone(check.read_label(rec, {}))
        self.assertEqual(check.read_label(rec, {}, frozenset([SET]))["text"], "treatment of Pain")


if __name__ == "__main__":
    unittest.main()
