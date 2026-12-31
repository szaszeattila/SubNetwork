"""The indication control is independent of RDKit and of network access."""
import pathlib
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "analysis" / "answer_keys"))
from control_inputs import indications, phase4_api, phase4_sqlite  # noqa: E402


class IndicationControlTests(unittest.TestCase):
    def test_phase_4_folds_forms_deduplicates_and_keeps_all_diseases(self):
        with tempfile.TemporaryDirectory() as folder:
            name = pathlib.Path(folder) / "chembl.db"
            db = sqlite3.connect(name)
            db.executescript("""
                CREATE TABLE version(name);
                INSERT INTO version VALUES ('ChEMBL_37');
                CREATE TABLE molecule_dictionary(molregno,chembl_id);
                INSERT INTO molecule_dictionary VALUES (1,'P'), (2,'F'), (3,'Q');
                CREATE TABLE molecule_hierarchy(molregno,parent_molregno);
                INSERT INTO molecule_hierarchy VALUES (2,1);
                CREATE TABLE drug_indication(drugind_id,molregno,mesh_id,max_phase_for_ind);
                INSERT INTO drug_indication VALUES (1,1,'A',4), (2,2,'A',4),
                    (3,2,'B',4), (4,2,'C',3), (5,3,'D',4), (6,1,NULL,4);
            """)
            db.close()
            r = indications({"P", "F"}, phase4_sqlite(name))
            self.assertEqual(r["uses"], {"P": ["A", "B"]})
            self.assertEqual(r["source_rows"], 5)

    def test_api_requires_the_same_release_and_distinct_records(self):
        with self.assertRaisesRegex(ValueError, "moved on"):
            list(phase4_api(lambda _: {"chembl_db_version": "ChEMBL_38"}))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            indications({"P"}, [(1, "P", "A"), (1, "P", "A")])

    def test_api_paginates_using_actual_rows_and_maps_to_parent(self):
        def get(path):
            if path == "status.json":
                return {"chembl_db_version": "ChEMBL_37"}
            i = int(path.split("offset=")[1])
            return {"page_meta": {"total_count": 2, "offset": i},
                    "drug_indications": [{"drugind_id": i, "max_phase_for_ind": "4.0",
                                          "molecule_chembl_id": "F", "parent_molecule_chembl_id": "P",
                                          "mesh_id": str(i)}]}
        self.assertEqual(indications({"P"}, phase4_api(get))["uses"], {"P": ["0", "1"]})
