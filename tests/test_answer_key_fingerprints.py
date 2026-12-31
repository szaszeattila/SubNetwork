"""Synthetic motion and split checks. No downloaded wells or network required."""
import importlib.util
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "analysis" / "answer_keys"))
if importlib.util.find_spec("numpy") and importlib.util.find_spec("torch"):
    import numpy as np
    import fingerprints as fp
    import fingerprint_models as models
else:
    raise unittest.SkipTest("Optional fingerprint analysis needs NumPy and PyTorch")


class FingerprintTests(unittest.TestCase):
    def test_vehicle_is_local_to_solvent_and_run(self):
        rows = [dict(run=i, platewell=c) for i, c in [
            (1, "a"), (1, "b"), (1, "DMSO"), (1, "DMSO"), (1, "H2O"),
            (1, "EUGENOL"), (2, "DMSO"), (2, "a")]]
        x = np.array([8, 4, 1, 3, 7, 500, 10, 8], dtype=float)[:, None]
        solvents = {"a": "DMSO", "b": "H2O"}
        y = fp.adjusted(rows, solvents, x)
        np.testing.assert_array_equal(y[[0, 1, 7], 0], [6, -3, -2])
        self.assertTrue(np.isnan(y[2:7]).all())
        with self.assertRaisesRegex(ValueError, "controls"):
            fp.adjusted(rows, dict(solvents, a="H2O"), x)

    def test_partial_split_removes_missing_identity_from_both_halves(self):
        owner = np.array([0, 0, 0, 1, 2, 2])
        keep, parts = fp.partition(owner, np.array([2, 1, 1, 2, 1, 2]), (1,), 3)
        np.testing.assert_array_equal(keep, [True, False, True])
        x = np.array([3, 2, 6, 555, 4, 7])[:, None]
        means = fp.half_means(x, parts, np.arange(6))
        np.testing.assert_array_equal(means[:, 0], [4, 4, 3, 7])

    def test_shuffle_never_changes_run_or_solvent(self):
        rows = [dict(run=r, platewell=c) for r, c in [(1, "a"), (2, "a"), (1, "b"), (1, "c")]]
        samples = {"x": [(1, 0), (2, 1)], "y": [(1, 2)], "z": [(1, 3)]}
        *_, strata = fp.design(["x", "y", "z"], samples, rows, {"a": "D", "b": "D", "c": "W"})
        self.assertEqual(strata, [[0, 2], [1], [3]])
        order = fp.permute(strata, 4, np.random.default_rng(7))
        self.assertEqual(set(order[[0, 2]]), {0, 2})
        np.testing.assert_array_equal(order[[1, 3]], [1, 3])

    def test_neighbourhood_excludes_self_includes_ties_and_keeps_reach_separate(self):
        x = np.vstack([np.eye(4)] * 2)
        reach = np.zeros((4, 4), dtype=bool)
        no = fp.scores(x, reach, k=1)
        self.assertEqual(no["mean_common"], 3)
        self.assertEqual(no["tied_lists"], 8)
        self.assertEqual(no["self_first"], [4, 4])
        self.assertEqual(no["reachable_common"], 0)
        reach[0, 1] = True
        self.assertEqual(fp.scores(x, reach, k=1), dict(no, reachable_common=1))

    def test_correlation_and_distance_have_distinct_orderings(self):
        a = np.array([[1, 0, 0], [10, 0, 0], [0, 1, 0]], dtype=float)
        b = np.array([[1, 0, 0], [2, 0, 0], [0, 1, 0]], dtype=float)
        x = np.vstack((a, b))
        reach = np.zeros((3, 3), dtype=bool)
        self.assertLess(fp.scores(x, reach, k=1)["mean_common"],
                        fp.scores(x, reach, pearson=True, k=1)["mean_common"])
        with self.assertRaisesRegex(ValueError, "Flat"):
            fp.scores(np.ones_like(x), reach, pearson=True, k=1)


class ModelTests(unittest.TestCase):
    def test_no_same_parent_or_overlapping_components_in_training(self):
        records = {"x": {"parent": "P"}, "salt": {"parent": "P"}, "stereo": {}, "z": {}}
        groups = {"x": {"A"}, "salt": {"B"}, "stereo": {"A", "C"}, "z": {"D"}}
        self.assertEqual(models.training_keys(records, ["x"], groups), ["z"])

    @unittest.skipUnless(importlib.util.find_spec("rdkit"), "RDKit needed")
    def test_salts_and_stereoisomers_share_exclusion_group(self):
        rows = [dict(PlateWell=i, SMILES=s) for i, s in enumerate(
            ["C[C@@H](O)CN", "C[C@H](O)CN.Cl", "CCC.Cl"])]
        groups = models.fragments(rows, {0: "x", 1: "y", 2: "z"})
        self.assertEqual(groups["x"], groups["y"])
        self.assertTrue(groups["x"].isdisjoint(groups["z"]))

    def test_training_pairs_use_local_indices_and_cross_runs(self):
        samples = {"x": [(1, 2), (1, 0), (2, 3)], "y": [(2, 1)]}
        rows = [dict(run=r) for r in (3, 4, 3, 4)]
        idx, pairs = models.model_pairs(samples, ["x"], rows)
        self.assertEqual(idx, [2, 0, 3])
        np.testing.assert_array_equal(pairs, [[0, 2], [1, 2]])
        ids = np.array([0, 0, 1, 1])
        runs = np.array([3, 4, 3, 4])
        neg = models.negatives(np.arange(4), ids, runs, np.random.default_rng(33))
        np.testing.assert_array_equal(neg[:, 1], [3, 2, 1, 0])

    def test_pair_audit_uses_zero_for_same_and_refuses_negative_indices(self):
        p = np.array([[0, 1], [1, 2], [2, 3]])
        labels = np.array([[0], [0], [1]])
        identities = ["a", "a", "b", "b"]
        audit = models.pair_audit(p, labels, identities)
        self.assertEqual(audit["same_label_different_identity"], 1)
        self.assertEqual(audit["different_label_same_identity"], 1)
        with self.assertRaises(ValueError):
            models.pair_audit(-p, labels, identities)
