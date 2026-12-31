"""ChEMBL form matching uses neither names nor partial structure keys."""
import hashlib
import importlib.util
import io
import pathlib
import sqlite3
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "analysis" / "answer_keys"))
import behaviour_forms as forms  # noqa: E402
import behaviour  # noqa: E402


class FormSourceTests(unittest.TestCase):
    def test_require_complete_unique_hierarchy_and_known_parents(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript("""
            CREATE TABLE molecules(parent_molregno, chembl_id);
            INSERT INTO molecules VALUES(1, 'P'), (2, 'Q');
            CREATE TABLE molecule_forms(parent_molregno, chembl_id, is_parent);
            INSERT INTO molecule_forms VALUES(2, 'Y', 0), (1, 'X', 0), (1, 'P', 1);
        """)
        digest = hashlib.sha256(b"X\tP\nY\tQ\n").hexdigest()
        with patch.object(forms, "HIERARCHY_SHA256", digest):
            self.assertEqual(forms.hierarchy(db, {"P", "Q"}), {"X": "P", "Y": "Q"})
            with self.assertRaisesRegex(ValueError, "Invalid"):
                forms.hierarchy(db, {"Q"})
            db.execute("INSERT INTO molecule_forms VALUES(2, 'X', 0)")
            with self.assertRaisesRegex(ValueError, "duplicate"):
                forms.hierarchy(db, {"P", "Q"})
            db.execute("DELETE FROM molecule_forms WHERE chembl_id='X'")
            with self.assertRaisesRegex(ValueError, "complete"):
                forms.hierarchy(db, {"P", "Q"})

    def test_structure_file_checks_id_and_full_key(self):
        header = b"chembl_id\tcanonical_smiles\tstandard_inchi\tstandard_inchi_key\n"
        row = b"X\tignored\tignored\tGIYXAJPCNFJEHY-UHFFFAOYSA-N\n"
        self.assertEqual(forms.read_keys(io.BytesIO(header + row), {"X"}, set()),
                         {"X": "GIYXAJPCNFJEHY-UHFFFAOYSA-N"})
        self.assertEqual(forms.read_keys(io.BytesIO(header + row), {"Y"}, set()), {})
        key = "GIYXAJPCNFJEHY-UHFFFAOYSA-N"
        self.assertEqual(forms.read_keys(io.BytesIO(header + row), {"Y"}, {key}), {"X": key})
        for bad in [row, header + row + row, header + row[:-4]]:
            with self.assertRaises(ValueError):
                forms.read_keys(io.BytesIO(bad), {"X"}, set())


class FormResolutionTests(unittest.TestCase):
    def setUp(self):
        self.parents = {"P": {"chembl_id": "P", "inchikey": "p"},
                        "Q": {"chembl_id": "Q", "inchikey": "q"}}
        self.links = {"F": "P", "G": "P", "H": "Q"}
        self.keys = {"P": "p", "Q": "q", "F": "f", "G": "g", "H": "h"}

    def resolve(self, *tested):
        return forms.resolve(tested, self.parents, self.links, self.keys)

    def test_direct_wins_and_unique_alternate_is_recorded(self):
        selected, records = self.resolve("f", "p", "h", "unknown")
        self.assertEqual(selected, {"p": self.parents["P"], "h": self.parents["Q"]})
        self.assertEqual(records["f"]["status"], "parent_already_tested")
        self.assertEqual(records["p"]["status"], "direct")
        self.assertEqual(records["h"], {"parent": "Q", "tested": "H", "status": "form"})
        self.assertEqual(records["unknown"]["status"], "unmatched")

    def test_competing_forms_or_keys_leave_no_arbitrary_winner(self):
        selected, records = self.resolve("f", "g")
        self.assertFalse(selected)
        self.assertEqual(records["g"]["status"], "multiple_tested_forms")
        self.keys["F"] = "q"
        selected, records = self.resolve("q")
        self.assertFalse(selected)
        self.assertEqual(records["q"]["status"], "ambiguous")

    def test_other_chembl_hits_are_not_catalogue_links(self):
        self.keys["outside"] = "x"
        self.keys["duplicate"] = "f"
        selected, records = self.resolve("x", "f", "y")
        self.assertFalse(selected)
        self.assertEqual(records["x"], {"status": "outside_catalogue", "tested": "outside"})
        self.assertEqual(records["f"]["status"], "ambiguous")
        self.assertEqual(records["y"]["status"], "unmatched")

    def test_changed_parent_is_refused_and_unkeyed_form_cannot_match(self):
        del self.keys["H"]
        self.assertFalse(self.resolve("h")[0])
        self.keys["P"] = "changed"
        with self.assertRaisesRegex(ValueError, "mismatch"):
            self.resolve("f")

    @unittest.skipUnless(importlib.util.find_spec("numpy"), "analysis-only NumPy")
    def test_group_queries_after_finding_neighbours_in_the_full_pool(self):
        import numpy as np
        a = np.repeat(np.eye(2), 2, axis=0)
        reach = np.zeros((4, 4), dtype=bool)
        reach[0, 1] = reach[1, 0] = True
        result = behaviour.agreement(a, a, 1, reach, ["form", "direct", "form", "direct"])
        for group in ("direct", "form"):
            self.assertEqual(result["by_route"][group],
                             {"identities": 2, "mean_common": 1, "reachable_common": 1})

    @unittest.skipUnless(importlib.util.find_spec("rdkit"), "analysis-only RDKit")
    def test_chloride_guess_alone_or_opposite_stereochemistry_cannot_qualify(self):
        rows = [dict(PlateWell=str(i), SMILES=s) for i, s in enumerate(
            ["C[C@@H](O)CN", "C[C@@H](O)CN.Cl", "C[C@H](O)CN.Cl"])]
        library = behaviour.structures(rows)
        parent, salt, opposite = library.values()
        parents = {"P": {"chembl_id": "P", "inchikey": parent}}
        for verified in [False, True]:
            keys = {"P": parent, "F": salt}
            selected, records = forms.resolve([salt, opposite], parents,
                                               {"F": "P"} if verified else {}, keys)
            counts = forms.chloride_check(rows, library, {salt, opposite},
                                          {parent: parents["P"]}, records)
            self.assertEqual(counts["proposed_parents"], 1)
            self.assertEqual(counts["verified_same_form_and_parent"], int(verified))
            self.assertEqual(set(selected), {salt} if verified else set())
            self.assertEqual(records[opposite]["status"], "unmatched")
