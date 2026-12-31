"""Step 9. Estimate repeatability within the randomized DeepFish screen.

Read pinned local files only. No target scores or behavioural answers are saved.
Use --forms for the follow-up with ChEMBL 37 form links.
"""
import argparse
import csv
import hashlib
import io
import json
import re
import subprocess
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / "db/cache/step9"
LIBRARY = "41467_2024_54375_MOESM3_ESM.zip"
WELLS = "NT650_info.csv"
MOTION = "NT650_MI_data.npy.zip"
PINNED = {
    LIBRARY: "a082153f6a07150de2307ba192e348810579454257de00a03ecb3de0b6a2e75c",
    WELLS: "ced7afe12611adeb2b683015f8aff540d3121b14ef3be73092baf9bd9e6255bc",
    MOTION: "68fb5d35641cd3a8ee6d99a20e0c6b6e98413122f1d3f442882467097b105daa",
}
CONTROLS = {"DMSO", "H2O", "EUGENOL"}


def verify(path, expected):
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError(f"Unexpected SHA-256 for {path.name}")


def structures(rows):
    from rdkit import Chem, rdBase

    records = {}
    with rdBase.BlockLogs():
        for row in rows:
            code = row["PlateWell"]
            if not code or code in records or code in CONTROLS:
                raise ValueError("Invalid library identifier")
            mol = Chem.MolFromSmiles(row["SMILES"])
            key = Chem.MolToInchiKey(mol) if mol and mol.GetNumAtoms() else None
            if not key:
                raise ValueError(f"Invalid structure at {code}")
            records[code] = key
    return records


def layout(rows, library):
    # CSV position indexes the motion array. Do not sort by run or well.
    seen, groups, samples = set(), {}, defaultdict(list)
    for i, row in enumerate(rows):
        run, well = row["run"], int(row["well_index"])
        match = re.fullmatch(r"Leo BM (10|[1-9])\.[1-8]", row["run_description"])
        if not match or (run, well) in seen or not 1 <= well <= 96:
            raise ValueError("Invalid or repeated run/well")
        seen.add((run, well))
        group = int(match[1])
        if groups.setdefault(run, group) != group:
            raise ValueError("Run would cross replicate groups")
        code = row["platewell"]
        if code not in CONTROLS:
            if code not in library:
                raise ValueError("Unknown library identifier")
            samples[library[code]].append((group, i))
    return samples


def unique_parents(parents):
    by_key = defaultdict(list)
    for p in parents:
        if p["inchikey"]:
            by_key[p["inchikey"]].append(p)
    return {k: v[0] for k, v in by_key.items() if len(v) == 1}


def motion_blocks(path, n):
    import numpy as np

    # Stream plate-sized chunks instead of materialising the 5 GB array.
    with zipfile.ZipFile(path) as archive:
        member, = [p for p in archive.infolist() if p.filename.endswith(".npy")]
        # The pinned ZIP lacks ZIP64. Its size wraps exactly once at 4 GiB.
        # Restore the length in memory so zipfile checks the full stream's
        # CRC instead of stopping partway through. Never modify the archive.
        expected = 128 + n * 101250 * 8
        if member.file_size + 2**32 == expected:
            member.file_size = expected
        if member.file_size != expected:
            raise ValueError("Unexpected uncompressed size")
        with archive.open(member) as f:
            fmt = np.lib.format
            if fmt.read_magic(f) != (1, 0):
                raise ValueError("Unexpected NPY version")
            shape, fortran, dtype = fmt.read_array_header_1_0(f)
            if shape != (n, 101250) or fortran or dtype != "<f8":
                raise ValueError("Unexpected motion matrix")
            for start in range(0, n, 96):
                count = min(n - start, 96)
                x = np.frombuffer(f.read(count * shape[1] * dtype.itemsize), dtype=dtype)
                if not np.isfinite(x).all():
                    raise ValueError("Nonfinite motion index")
                yield start, x.reshape(count, 101250)
            if f.read(1):
                raise ValueError("Unexpected trailing data")


def binned_motion(path, n):
    import numpy as np

    result = np.empty((n, 810))
    for start, block in motion_blocks(path, n):
        stop = start + len(block)
        result[start:stop] = block.reshape(len(block), 810, 125).mean(axis=2)
    return result


def profiles(samples, keys, motion, first):
    import numpy as np

    halves = []
    counts = []
    for side in (True, False):
        indices = [[i for group, i in samples[k] if (group in first) == side] for k in keys]
        counts.extend(map(len, indices))
        if not all(indices):
            raise ValueError("Missing replicate half")
        means = np.array([motion[idx].mean(axis=0) for idx in indices])
        centred = means - means.mean(axis=1, keepdims=True)
        norms = np.linalg.norm(centred, axis=1, keepdims=True)
        if (norms == 0).any():
            raise ValueError("Constant profile")
        halves.append(centred / norms)
    return *halves, min(counts)


def neighbours(unit, k):
    import numpy as np

    if len(unit) <= k:
        raise ValueError("Too few alternatives")
    sim = unit @ unit.T
    np.fill_diagonal(sim, -np.inf)
    cutoff = np.partition(sim, -k, axis=1)[:, -k:]
    return sim >= cutoff.min(axis=1, keepdims=True)


def agreement(a, b, k=5, reach=None, routes=None):
    import numpy as np

    left, right = neighbours(a, k), neighbours(b, k)
    shared = left & right
    common = shared.sum(axis=1)
    n = len(a)
    # Expected intersection of independent random subsets, conditional on
    # both observed list sizes (ties included). Not a significance test.
    chance = left.sum(axis=1) * right.sum(axis=1) / (n - 1)
    cross = a @ b.T
    result = dict(identities=n, mean_common=round(float(common.mean()), 6),
                  chance_common=round(float(chance.mean()), 6),
                  none=int((common == 0).sum()), majority=int((common > k / 2).sum()),
                  lists_with_ties=sum(int((m.sum(axis=1) > k).sum()) for m in (left, right)),
                  self_first=[int((np.diag(cross) == cross.max(axis=i)).sum()) for i in (1, 0)])
    if reach is not None:
        result["reachable"] = {name: int((reach & m).any(axis=1).sum())
                               for name, m in [("first", left), ("second", right), ("common", shared)]}
        if routes is not None:
            # Only group the queries. Each group still draws neighbours
            # from the same expanded candidate population.
            result["by_route"] = {}
            for route in sorted(set(routes)):
                mask = np.array(routes) == route
                result["by_route"][route] = dict(
                    identities=int(mask.sum()), mean_common=round(float(common[mask].mean()), 6),
                    reachable_common=int((reach[mask] & shared[mask]).any(axis=1).sum()))
    return result


def audit(samples, parents, motion, records=None):
    import numpy as np

    matched = sorted(samples.keys() & parents.keys())
    routes = [records[k]["status"] for k in matched] if records is not None else None
    targets = [set(parents[k]["targets"]) for k in matched]
    reach = np.array([[bool(a & b) for b in targets] for a in targets])
    np.fill_diagonal(reach, False)
    coverage = Counter(name for k in matched for name in parents[k]["keys"])
    result = dict(matched=len(matched), matched_wells=sum(len(samples[k]) for k in matched),
                  questions=dict(sorted(coverage.items())),
                  outside_both_primary=sum(not {"mesh", "epc"}.intersection(parents[k]["keys"])
                                           for k in matched),
                  with_shared_target=int(reach.any(axis=1).sum()),
                  with_five_alternatives=int((reach.sum(axis=1) >= 5).sum()))
    for name, first in [("first_five", {1, 2, 3, 4, 5}), ("odd", {1, 3, 5, 7, 9})]:
        result[name] = {}
        for group, keys, visible in [("screen", sorted(samples), None), ("catalogue", matched, reach)]:
            a, b, minimum = profiles(samples, keys, motion, first)
            stats = agreement(a, b, reach=visible, routes=routes if group == "catalogue" else None)
            result[name][group] = dict(min_wells_per_half=minimum, **stats)
    return result


def load_inputs():
    """Check the pinned files and preserve CSV row positions for both audits."""
    ref = json.loads((HERE / "runs/2026-12-30/controls.json").read_text())
    for file in ("viz/graph.data.js", "viz/gtopdb.data.js", "viz/index.html",
                 "analysis/similarity_harness/fda_keys.json"):
        verify(ROOT / file, ref["sha256"][file])
    verify(HERE / "runs/2026-12-30/onsides.json", ref["frozen_sha256"])
    for file, digest in PINNED.items():
        verify(CACHE / file, digest)
    graph = json.loads(subprocess.check_output(["node", HERE / "behaviour_catalogue.mjs"], cwd=ROOT))
    if graph["catalogue"] != ref["catalogue"]:
        raise ValueError("Expected the step 5 catalogue")
    with zipfile.ZipFile(CACHE / LIBRARY) as archive:
        raw = archive.read("Supplementary Data 1/NT650_Smiles.csv")
    compounds = list(csv.DictReader(io.StringIO(raw.decode("utf-8"))))
    library = structures(compounds)
    with (CACHE / WELLS).open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    samples = layout(rows, library)
    return graph, compounds, library, rows, samples


def main():
    import numpy as np
    import rdkit

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--forms", action="store_true",
                        help="Include verified forms and write the local identity audit")
    args = parser.parse_args()
    graph, compounds, library, rows, samples = load_inputs()
    used = Counter(r["platewell"] for r in rows if r["platewell"] not in CONTROLS)
    direct = unique_parents(graph["parents"])
    parents, records = direct, None
    if args.forms:
        from behaviour_forms import match
        parents, summary, records = match(ROOT, graph, samples, compounds, library, direct)
    result = dict(catalogue=graph["catalogue"], sha256=PINNED, rdkit=rdkit.__version__,
                  numpy=np.__version__, unique_parent_keys=len(direct),
                  library_rows=len(library), observed_codes=len(used), wells=len(rows),
                  treatment_wells=sum(used.values()), runs=len({r["run"] for r in rows}),
                  wells_per_code=dict(sorted(Counter(used.values()).items())),
                  distinct_structures=len(samples),
                  **audit(samples, parents, binned_motion(CACHE / MOTION, len(rows)), records))
    if args.forms:
        result["form_matching"] = summary
        # One record per tested structure, including unresolved cases. Keep
        # identifiers local, separate from the published aggregate counts.
        for code in sorted(used):
            records[library[code]].setdefault("platewells", []).append(code)
        for key, record in records.items():
            record["wells"] = len(samples[key])
        (CACHE / "form_matches.json").write_text(json.dumps(records, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
