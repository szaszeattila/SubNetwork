"""Small fixtures for the step 9 audit, independent of downloaded screens."""
import importlib.util
import io
import pathlib
import sys
import unittest
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "analysis" / "answer_keys"))
import behaviour as b  # noqa: E402


def well(run, group, index, code):
    return dict(run=run, run_description=f"Leo BM {group}.1", well_index=index,
                platewell=code, name="same name")


class BehaviourIdentityTests(unittest.TestCase):
    def test_only_unique_complete_keys(self):
        parents = [{"inchikey": k} for k in (None, "abc-X", "abc-Y", "def", "def")]
        self.assertEqual(b.unique_parents(parents), {"abc-X": parents[1], "abc-Y": parents[2]})

    def test_preserve_positions_pool_identical_structures_and_skip_controls(self):
        rows = [well(7, 4, 5, "A"), well(7, 4, 1, "DMSO"), well(3, 9, 2, "B")]
        self.assertEqual(b.layout(rows, {"A": "x", "B": "x"}), {"x": [(4, 0), (9, 2)]})

    def test_reject_unmapped_duplicate_or_split_runs(self):
        for other in (well(1, 3, 2, "B"), well(1, 3, 1, "A"), well(1, 6, 2, "A")):
            with self.assertRaises(ValueError):
                b.layout([well(1, 3, 1, "A"), other], {"A": "x"})

    @unittest.skipUnless(importlib.util.find_spec("rdkit"), "analysis-only RDKit")
    def test_salts_and_stereoisomers_stay_separate(self):
        rows = [dict(PlateWell=str(i), SMILES=s) for i, s in enumerate(
            ["C[C@@H](O)CN", "C[C@H](O)CN", "C[C@@H](O)CN.Cl"])]
        self.assertEqual(len(set(b.structures(rows).values())), 3)
        with self.assertRaises(ValueError):
            b.structures(rows + rows)


@unittest.skipUnless(importlib.util.find_spec("numpy"), "analysis-only NumPy")
class BehaviourRepeatabilityTests(unittest.TestCase):
    def test_motion_rows_binned_separately_and_wrong_shape_rejected(self):
        import numpy as np
        data, archive = io.BytesIO(), io.BytesIO()
        np.save(data, np.arange(202500, dtype="<f8").reshape(2, 101250))
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("motion.npy", data.getvalue())
        bins = b.binned_motion(archive, 2)
        self.assertEqual(bins.shape, (2, 810))
        np.testing.assert_array_equal(bins[:, 0], [62, 101312])
        with self.assertRaisesRegex(ValueError, "size"):
            b.binned_motion(archive, 1)

    def test_split_before_averaging_and_reject_empty_or_flat_halves(self):
        import numpy as np
        motion = np.array([[1, 2], [5, 0], [0, 3]])
        samples = {"x": [(1, 0), (1, 1), (9, 2)]}
        a, c, minimum = b.profiles(samples, ["x"], motion, {1})
        self.assertEqual(minimum, 1)
        self.assertGreater(a[0, 0], 0)
        np.testing.assert_allclose(a, -c)
        with self.assertRaisesRegex(ValueError, "Missing"):
            b.profiles(samples, ["x"], motion, {1, 9})
        with self.assertRaisesRegex(ValueError, "Constant"):
            b.profiles(samples, ["x"], motion * 0, {1})

    def test_no_self_neighbours_include_ties_and_adjust_chance(self):
        import numpy as np
        x = np.eye(4)
        self.assertTrue(np.array_equal(b.neighbours(x, 1), ~np.eye(4, dtype=bool)))
        report = b.agreement(x, x, 1)
        self.assertEqual(report["self_first"], [4, 4])
        self.assertEqual(report["chance_common"], 3)
        self.assertEqual(report["lists_with_ties"], 8)

    def test_independent_lists_and_reach_intersection(self):
        import numpy as np
        a = np.repeat(np.eye(2), 2, axis=0)
        other = a[[0, 2, 1, 3]]
        reach = np.zeros((4, 4), dtype=bool)
        reach[0, 1] = reach[1, 0] = True
        report = b.agreement(a, other, 1, reach)
        self.assertEqual(report["none"], 4)
        self.assertEqual(report["reachable"], {"first": 2, "second": 0, "common": 0})
        self.assertAlmostEqual(report["chance_common"], 1 / 3, places=6)
        self.assertEqual(b.agreement(a, a, 1, reach)["reachable"]["common"], 2)
