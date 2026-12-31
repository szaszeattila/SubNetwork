"""Identity checks for the separate analysis cache, using small SQLite tables."""
import pathlib
import sqlite3
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "analysis" / "answer_keys"))
import rebuild_inputs as inputs  # noqa: E402


class ExportIdentityTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.chembl = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.addCleanup(self.chembl.close)
        self.chembl.row_factory = sqlite3.Row
        self.chembl.executescript("""
            CREATE TABLE version(name);
            INSERT INTO version VALUES ('Bioassay Ontology 2.0'), ('ChEMBL_37');
            CREATE TABLE molecule_dictionary(molregno,chembl_id);
            CREATE TABLE molecule_hierarchy(molregno,parent_molregno);
            CREATE TABLE compound_structures(molregno,standard_inchi_key);
            INSERT INTO molecule_dictionary VALUES (1,'X'), (2,'Y'), (3,'Z');
            INSERT INTO molecule_hierarchy VALUES (1,1), (2,1), (3,3);
            INSERT INTO compound_structures VALUES (1,'XX'), (2,'YY');
        """)

    def test_parent_first_with_alternate_forms_and_absent_structure(self):
        with patch.object(inputs.selection, "_records", return_value={2: {"chembl_id": "Y"}}):
            rows = inputs.identities(self.db, self.chembl, [(1, "X", "XX"), (3, "Z", None)])
        self.assertEqual(rows, [(1, [("X", "XX"), ("Y", "YY")]), (3, [("Z", None)])])

    def test_another_release_is_refused_even_if_ids_match(self):
        self.chembl.execute("UPDATE version SET name='ChEMBL_36' WHERE name='ChEMBL_37'")
        with self.assertRaisesRegex(ValueError, "Unexpected ChEMBL release"):
            inputs.identities(self.db, self.chembl, [(3, "Z", None)])

    def test_same_molregno_with_another_structure_is_refused(self):
        with self.assertRaisesRegex(ValueError, "identity mismatch"):
            inputs.identities(self.db, self.chembl, [(1, "X", "YY")])

    def test_a_missing_parent_is_not_a_null_structure(self):
        with self.assertRaisesRegex(ValueError, "identity mismatch"):
            inputs.identities(self.db, self.chembl, [(9, "Q", None)])
