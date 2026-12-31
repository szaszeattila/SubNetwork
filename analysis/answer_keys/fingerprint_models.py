"""Replicate-only training and the separate released DeepFish diagnostic."""
from collections import defaultdict
from itertools import combinations

import numpy as np
import torch
from torch import nn

SEEDS = (11, 29, 47)


def fragments(compounds, library):
    """Conservative exclusion only. Never use fragments to admit a test query."""
    from rdkit import Chem, rdBase

    groups = defaultdict(set)
    with rdBase.BlockLogs():
        for row in compounds:
            key = library[row["PlateWell"]]
            parts = Chem.GetMolFrags(Chem.MolFromSmiles(row["SMILES"]), asMols=True)
            largest = max(p.GetNumHeavyAtoms() for p in parts)
            for p in parts:
                if p.GetNumHeavyAtoms() >= min(largest, 6):
                    value = Chem.MolToInchiKey(p)
                    if not value:
                        raise ValueError("Missing fragment key")
                    groups[key].add(value.split("-")[0])
    return groups


def training_keys(records, test, groups):
    # Block alternate recorded forms of *any* test parent. Also remove
    # unresolved salts or stereoisomers sharing a major component.
    if not test or any(not groups[k] for k in records):
        raise ValueError("Incomplete exclusion groups")
    parents = {records[k]["parent"] for k in test}
    blocked = set().union(*(groups[k] for k in test))
    return sorted(k for k in records if records[k].get("parent") not in parents
                  and groups[k].isdisjoint(blocked))


def encoder(widths):
    layers = []
    for i, (a, b) in enumerate(zip(widths, widths[1:])):
        layers.append(nn.Linear(a, b))
        if i < len(widths) - 2:
            layers.extend([nn.BatchNorm1d(b), nn.ReLU()])
    return nn.Sequential(*layers)


def model_pairs(samples, keys, rows):
    # All distinct-run positives. Negatives are drawn from training wells only.
    indices, positives = [], []
    for k in keys:
        wells = [i for _, i in samples[k]]
        start = len(indices)
        indices.extend(wells)
        positives.extend((start + a, start + b) for a, b in combinations(range(len(wells)), 2)
                         if rows[wells[a]]["run"] != rows[wells[b]]["run"])
    if not positives or len(indices) != len(set(indices)):
        raise ValueError("Expected distinct training wells and replicate pairs")
    return indices, np.array(positives)


def negatives(anchors, ids, runs, rng):
    others = rng.integers(len(ids), size=len(anchors))
    for _ in range(100):
        invalid = (ids[anchors] == ids[others]) | (runs[anchors] == runs[others])
        if not invalid.any():
            return np.column_stack((anchors, others))
        others[invalid] = rng.integers(len(ids), size=invalid.sum())
    raise ValueError("Cannot draw negatives across structures and runs")


def fit(log_motion, samples, keys, rows):
    """A compact adaptation of the contrastive objective in Gendelev et al."""
    indices, positive = model_pairs(samples, keys, rows)
    x = torch.tensor(log_motion[indices], dtype=torch.float32)
    centre, scale = x.mean(0), x.std(0).clamp_min(1e-6)
    x = (x - centre) / scale
    ids = np.repeat(np.arange(len(keys)), [len(samples[k]) for k in keys])
    runs = np.array([rows[i]["run"] for i in indices])
    models = []
    for seed in SEEDS:
        torch.manual_seed(seed)
        rng = np.random.default_rng(seed)
        model = encoder([x.shape[1], 256, 64, 10])
        opt = torch.optim.Adam(model.parameters(), lr=0.0005, weight_decay=1e-6)
        for _ in range(25):
            pairs = np.vstack((positive, negatives(positive[:, 0], ids, runs, rng)))
            for batch in np.array_split(rng.permutation(len(pairs)), (len(pairs) + 127) // 128):
                z = model(x[pairs[batch].ravel()]).reshape(-1, 2, 10)
                d = torch.linalg.vector_norm(z[:, 0] - z[:, 1], dim=1)
                loss = torch.where(torch.from_numpy(batch < len(positive)), d, (0.5 - d).relu()).square().mean()
                opt.zero_grad()
                loss.backward()
                opt.step()
        models.append(model.eval())

    @torch.inference_mode()
    def embed(averages):
        v = (torch.as_tensor(averages, dtype=torch.float32) - centre) / scale
        return [net(v).numpy().astype(float) for net in models]

    return embed, dict(seeds=SEEDS, epochs=25, training_structures=len(keys),
                       training_wells=len(indices), positives_per_epoch=len(positive))


def pair_audit(pairs, labels, identities):
    """Audit released row indices against full keys before trusting the split."""
    labels = labels.ravel()
    if (not len(labels) or pairs.shape != (len(labels), 2) or not np.issubdtype(pairs.dtype, np.integer)
            or pairs.min() < 0 or pairs.max() >= len(identities)
            or not np.isin(labels, [0, 1]).all()):
        raise ValueError("Invalid released pairs")
    a, b = np.asarray(identities)[pairs].T
    return dict(pairs=len(labels), same_label=int((labels == 0).sum()),
                same_label_different_identity=int(((labels == 0) & (a != b)).sum()),
                different_label_same_identity=int(((labels == 1) & (a == b)).sum()))
