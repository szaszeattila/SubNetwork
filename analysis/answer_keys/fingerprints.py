"""Compare fingerprints on the fixed 152-parent screen without scoring the graph."""
import argparse
import hashlib
import json
from collections import defaultdict
from itertools import combinations

import numpy as np
import torch

import behaviour as base
import behaviour_forms as forms
import fingerprint_models as models

CACHE = base.CACHE.parent / "fingerprints"
REFERENCE = base.HERE / "runs/2026-12-31/behaviour_forms.json"
ORIGINAL = {"first_five": (1, 2, 3, 4, 5), "odd": (1, 3, 5, 7, 9)}
DRAWS = 100
SEED = 452


def adjusted(rows, solvents, motion):
    """Use only same-run, same-solvent controls. Return NaN on unused rows."""
    controls, treated = defaultdict(list), defaultdict(list)
    for i, row in enumerate(rows):
        run, code = row["run"], row["platewell"]
        if code in ("DMSO", "H2O"):
            controls[run, code].append(i)
        elif code not in base.CONTROLS:
            treated[run, solvents[code]].append(i)
    result = np.full_like(motion, np.nan, dtype=float)
    for group, indices in treated.items():
        if not controls[group]:
            raise ValueError(f"No vehicle controls for {group}")
        result[indices] = motion[indices] - motion[controls[group]].mean(axis=0)
    return result


def design(keys, samples, rows, solvents):
    # Rows are grouped by identity so we can average contiguous slices.
    owner, groups, indices = [], [], []
    strata = defaultdict(list)
    for j, key in enumerate(keys):
        for g, i in samples[key]:
            r = rows[i]
            strata[r["run"], solvents[r["platewell"]]].append(len(indices))
            indices.append(i)
            groups.append(g)
            owner.append(j)
    if len(set(indices)) != len(indices):
        raise ValueError("Repeated evaluation well")
    return np.array(owner), np.array(groups), np.array(indices), list(strata.values())


def permute(strata, n, rng):
    order = np.arange(n)
    for indices in strata:
        order[indices] = rng.permutation(indices)
    return order


def partition(owner, groups, first, n):
    side = np.isin(groups, first)
    counts = np.array([np.bincount(owner[mask], minlength=n) for mask in (side, ~side)])
    valid = (counts > 0).all(axis=0)
    parts = []
    for mask, count in zip((side, ~side), counts):
        indices = np.flatnonzero(mask & valid[owner])
        sizes = count[valid]
        parts.append((indices, np.cumsum(sizes) - sizes, sizes[:, None]))
    return valid, parts


def half_means(x, parts, order):
    return np.vstack([np.add.reduceat(x[order[idx]], starts, axis=0) / sizes
                      for idx, starts, sizes in parts])


def scores(features, reach, pearson=False, k=5):
    """Compare half-specific lists. No target information enters the distances."""
    n = len(reach)
    if n <= k or len(features) != 2 * n or not np.isfinite(features).all():
        raise ValueError("Invalid fingerprint population")
    if pearson:
        features = features - features.mean(axis=1, keepdims=True)
        norm = np.linalg.norm(features, axis=1, keepdims=True)
        if (norm == 0).any():
            raise ValueError("Flat fingerprint")
        features = features / norm
    # Negative squared distance, equivalent in order to Pearson on unit vectors.
    sim = 2 * (features @ features.T)
    if not pearson:
        sq = (features ** 2).sum(axis=1)
        sim -= sq[:, None] + sq[None, :]
    np.fill_diagonal(sim, -np.inf)
    left, right = [a >= np.partition(a, -k, axis=1)[:, [-k]]
                   for a in (sim[:n, :n], sim[n:, n:])]
    common = left & right
    size = common.sum(axis=1)
    cross = sim[:n, n:]
    return dict(mean_common=round(float(size.mean()), 6),
                majority=int((size > k / 2).sum()), none=int((size == 0).sum()),
                reachable_common=int((common & reach).any(axis=1).sum()),
                self_first=[int((np.diag(cross) == cross.max(axis=i)).sum()) for i in (1, 0)],
                tied_lists=sum(int((m.sum(axis=1) > k).sum()) for m in (left, right)))


def compare(data, embed, parts, order, reach, seeds=False):
    raw, vehicle, log_vehicle, log_raw = [half_means(x, parts, order) for x in data]
    vectors = embed(log_raw)
    result = {
        "pearson": scores(raw, reach, True),
        "vehicle": scores(vehicle, reach, True),
        "log_vehicle": scores(log_vehicle, reach, True),
        "log_distance": scores(log_vehicle, reach),
        "activity": scores(log_vehicle.mean(axis=1, keepdims=True), reach),
        "ensemble": scores(np.hstack(vectors) / np.sqrt(len(vectors)), reach),
    }
    if seeds:
        for seed, output in zip(models.SEEDS, vectors):
            result[f"seed_{seed}"] = scores(output, reach)
    return result


def summary(runs, metrics):
    """Descriptive 5th, median and 95th percentiles, never confidence limits."""
    return {name: {metric: np.round(np.percentile(
        [r[name][metric] for r in runs], [5, 50, 95]), 6).tolist()
        for metric in metrics} for name in runs[0]}


def repeat(data, embed, layout, reach, ref):
    owner, groups, indices, strata = layout
    rng = np.random.default_rng(SEED)
    original, full, partial = {}, [], {}
    order = np.arange(len(indices))
    for others in combinations(range(2, 11), 4):
        first = (1, *others)
        keep, parts = partition(owner, groups, first, len(reach))
        observed = compare(data, embed, parts, order, reach[np.ix_(keep, keep)], seeds=True)
        if not keep.all():
            partial[str(first)] = dict(parents=int(keep.sum()), results=observed)
            continue
        full.append(observed)
        for name, split in ORIGINAL.items():
            if first != split:
                continue
            expected = ref[name]["catalogue"]
            baseline = observed["pearson"]
            if (any(expected[m] != baseline[m] for m in ("mean_common", "majority", "none", "self_first"))
                    or expected["reachable"]["common"] != baseline["reachable_common"]):
                raise ValueError("Form-matched Pearson results changed")
            shuffled = [compare(data, embed, parts, permute(strata, len(order), rng), reach)
                        for _ in range(DRAWS)]
            original[name] = dict(results=observed, shuffle=summary(
                shuffled, ["mean_common", "majority", "reachable_common"]))
    if set(original) != set(ORIGINAL):
        raise ValueError("Missing original partitions")
    typical = summary(full, ["mean_common", "majority", "none", "reachable_common", "tied_lists"])
    for name in typical:
        typical[name]["wins_over_pearson"] = {
            metric: sum(r[name][metric] > r["pearson"][metric] for r in full)
            for metric in ("mean_common", "majority", "reachable_common")}
    return dict(original=original, complete_splits=len(full), percentiles=typical, partial=partial)


WEIGHTS = "twin-nn-saved-model-state-dict.pt.zip"
DEEPFISH = {
    WEIGHTS: "046d3dabf0b3244718312ca6836efcf791211672b309232526ff96057412d394",
    "labels_test.npy": "7956e117809c6ac7de50a3f08998e6e805883d76f0d144caeb951c57fc72b37d",
    "labels_train.npy": "1fbd241105688bd4c551b92f8cd23726b24fd14171c075093ce2fa4ce17856f7",
    "pairs_test.npy": "ff45c90694fc5ed2eb417897cc8a89b035b4844f40b445e9f8f94d44de862ac9",
    "pairs_train.npy": "89ceca358eba42c8d6d7af397d8045f6d038748a700f5e36f94af07bca53ee67",
}


@torch.inference_mode()
def published(rows, library, keys, layout, reach):
    """The deposited network may have seen these compounds. Never train on its pairs."""
    import io
    import zipfile

    for filename, digest in DEEPFISH.items():
        base.verify(CACHE / filename, digest)
    identities = np.array([library.get(r["platewell"], r["platewell"]) for r in rows])
    check, hits = {}, {}
    for split in ("train", "test"):
        pairs = np.load(CACHE / f"pairs_{split}.npy", allow_pickle=False)
        labels = np.load(CACHE / f"labels_{split}.npy", allow_pickle=False)
        check[split] = models.pair_audit(pairs, labels, identities)
        hits[split] = set(identities[pairs.ravel()]) & set(keys)
        check[split]["matched_structures_indexed"] = len(hits[split])
    check["matched_in_both"] = len(hits["train"] & hits["test"])

    with zipfile.ZipFile(CACHE / WEIGHTS) as archive:
        data = archive.read("state_dict_epoch_11_backup.pt")
    state = torch.load(io.BytesIO(data), map_location="cpu", weights_only=True)
    net = models.encoder([20250, 4000, 500, 250, 100, 10])
    net.load_state_dict({k.removeprefix("module.fc2."): v for k, v in state.items()}, strict=True)
    net.eval()
    owner, groups, idx, _ = layout
    sampled = np.empty((len(rows), 20250), dtype=np.float32)
    for start, block in base.motion_blocks(base.CACHE / base.MOTION, len(rows)):
        sampled[start:start+len(block)] = block[:, ::5]
    lo, hi = sampled.min(), sampled.max()
    x = (sampled[idx] - lo) / (hi - lo)
    results = {}
    for name, first in ORIGINAL.items():
        keep, parts = partition(owner, groups, first, len(keys))
        if not keep.all():
            raise ValueError("Incomplete comparison")
        means = half_means(x, parts, np.arange(len(x)))
        z = net(torch.as_tensor(means, dtype=torch.float32))
        results[name] = scores(z.numpy().astype(float), reach)
    return dict(sha256=DEEPFISH, released_pairs=check,
                global_range=[float(lo), float(hi)], diagnostic_only=results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--published", action="store_true", help="Only the released Twin-NN diagnostic")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    graph, compounds, library, rows, samples = base.load_inputs()
    selected, audit, records = forms.match(base.ROOT, graph, samples, compounds, library,
                                            base.unique_parents(graph["parents"]))
    keys = sorted(selected)
    ref = json.loads(REFERENCE.read_text())
    if audit != ref["form_matching"] or len(keys) != ref["matched"]:
        raise ValueError("Unexpected population")
    solvents = {r["PlateWell"]: {"DMSO": "DMSO", "WATER": "H2O"}.get(r["Solvent"].upper())
                for r in compounds}
    layout = design(keys, samples, rows, solvents)
    idx = layout[2]
    if len(idx) != ref["matched_wells"]:
        raise ValueError("Unexpected well count")
    targets = [set(selected[k]["targets"]) for k in keys]
    reach = np.array([[bool(a & b) for b in targets] for a in targets])
    np.fill_diagonal(reach, False)
    result = dict(reference_sha256=hashlib.sha256(REFERENCE.read_bytes()).hexdigest(),
                  numpy=np.__version__, torch=torch.__version__, parents=len(keys), wells=len(idx))
    if args.published:
        result.update(published(rows, library, keys, layout, reach))
    else:
        motion = base.binned_motion(base.CACHE / base.MOTION, len(rows))
        logged = np.log1p(motion)
        data = (motion[idx], adjusted(rows, solvents, motion)[idx],
                adjusted(rows, solvents, logged)[idx], logged[idx])
        groups = models.fragments(compounds, library)
        training = models.training_keys(records, keys, groups)
        if not set(idx).isdisjoint(i for k in training for _, i in samples[k]):
            raise ValueError("Evaluation wells in model training")
        embed, fit = models.fit(logged, samples, training, rows)
        result.update(fit=fit, shuffle_seed=SEED, draws=DRAWS,
                      fixed_wells=sum(len(s) == 1 for s in layout[3]),
                      **repeat(data, embed, layout, reach, ref))
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
