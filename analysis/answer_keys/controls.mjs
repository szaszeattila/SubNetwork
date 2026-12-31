// Step 5. Shared-use and structure diagnostics. No confirmation or adoption.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { catalogue, grade, HarnessError, loadKey, loadPayload, loadViewer, METRIC,
  ndcgAt, NDCG_K, patchConstant, ROOT } from "../similarity_harness/harness.mjs";
import { bootstrap, mean, mulberry32, ndcgScores, pairedDeltas, SETTINGS }
  from "../similarity_harness/paired.mjs";
import { groupsOf, inputHashes } from "./baseline.mjs";
import { loadRule } from "./decide.mjs";
import { frozenKey, provenance } from "./freeze.mjs";

export const changes = Object.fromEntries(SETTINGS
  .filter(([k]) => ["evidence_curated", "target_weight_broad", "evidence_preliminary"].includes(k))
  .map(([k, value]) => [k, value]));
const variants = ["current", ...Object.keys(changes)];
const B = 10000;

export function ranking(data, variant) {
  const patch = variant === "current" ? undefined : patchConstant(variant, changes[variant]);
  const viewer = loadViewer(data, patch), i = data.fields.molecules.indexOf("id");
  // Keep the viewer's order for nDCG and use raw scores for tie-aware AUC.
  return new Map(data.molecules.map((m) => [m[i], Array.from(viewer.sharedTargets(m[i]),
    (r) => ({ id: r.molecule.id, score: r.score }))]));
}

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const mapNames = (names, f) => Object.fromEntries(names.map((name) => [name, f(name)]));
const settings = { neighbours: 5, caliper: 0.05, tighter: 0.025, distant: 0.30, close: 0.40 };
const mechanism = ["moa_against_structure", "moa_with_structure"];
const strata = ["all", "shared", "disjoint", "within_use", "structure", "observed",
  "joint", "tighter", "joint_exact", "against_structure", "with_structure", "against_use", "with_use"];

function popcount(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function fingerprint(bits, size) {
  const words = new Uint32Array(size / 32);
  for (const b of bits) words[b >>> 5] |= 1 << (b & 31);
  return { words, count: bits.length };
}

export function tanimoto(a, b) {
  if (!a || !b) return null;
  let common = 0;
  for (let i = 0; i < a.words.length; i++) common += popcount(a.words[i] & b.words[i]);
  return common / (a.count + b.count - common);
}

export function neighbours(similarities, k) {
  const positive = [...similarities].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
  const cutoff = positive[k - 1]?.[1] ?? 0;
  return new Set(positive.filter(([, s]) => s >= cutoff).map(([id]) => id));
}

export function share(a, b) {
  if (!a?.size || !b?.size) return null;
  for (const x of a) if (b.has(x)) return true;
  return false;
}

export function inputs(data, file) {
  const bytes = readFileSync(file), indications = JSON.parse(bytes);
  if (indications.release !== catalogue(data).release || indications.phase !== 4) {
    throw new HarnessError("Indication snapshot requires the same ChEMBL release and phase 4");
  }
  const [id, cid, smiles] = ["id", "chembl_id", "smiles"].map((f) => data.fields.molecules.indexOf(f));
  if ([id, cid, smiles].includes(-1)) throw new HarnessError("Missing identity or SMILES column");
  const rows = data.molecules.map((r) => [r[cid], r[smiles]]);
  const { structures, ...info } = JSON.parse(execFileSync("python3",
    [join(ROOT, "analysis/answer_keys/control_inputs.py"), "--structures"],
    { input: JSON.stringify(rows), maxBuffer: 1 << 26 }));
  const profiles = new Map();
  data.molecules.forEach((r, i) => {
    const s = structures[i];
    profiles.set(r[id], { uses: new Set(indications.uses[r[cid]] || []),
      fp: s && fingerprint(s[0], info.bits), scaffold: s && s[1] });
  });
  const values = [...profiles.values()];
  const counts = { known_use: values.filter((p) => p.uses.size).length,
    structure: values.filter((p) => p.fp).length, scaffold: values.filter((p) => p.scaffold).length,
    both: values.filter((p) => p.fp && p.uses.size).length };
  if (!counts.both) throw new HarnessError("No overlap between control data and graph");
  return { profiles, info: { ...info, counts, indications_sha256: hash(bytes), ...settings } };
}

// Within a query, each eligible full-credit vs zero-credit comparison has
// equal weight. Retain an exact tie as 0.5 even if display order breaks it.
export function comparisons(answers, others, width) {
  const totals = mapNames(strata, () => ({ pairs: 0, wins: Array(width).fill(0) }));
  const wins = Array(width);
  function count(name) {
    const t = totals[name];
    t.pairs++;
    for (let i = 0; i < width; i++) t.wins[i] += wins[i];
  }
  for (const a of answers) for (const b of others) {
    for (let i = 0; i < width; i++) {
      wins[i] = a.scores[i] === b.scores[i] ? 0.5 : +(a.scores[i] > b.scores[i]);
    }
    count("all");
    const use = a.shared != null && b.shared != null, same = use && a.shared === b.shared;
    if (same) {
      count(a.shared ? "shared" : "disjoint");
      count("within_use");
    } else if (use) count(a.shared ? "with_use" : "against_use");
    if (a.sim == null || b.sim == null) continue;
    if (use) count("observed");
    const gap = Math.abs(a.sim - b.sim);
    if (gap <= settings.caliper + 1e-12) {
      count("structure");
      if (same) {
        count("joint");
        // Sensitivity: two shared-use candidates must share at least one
        // identical indication with each other AND the anchor.
        if (!a.shared || share(a.commonUses, b.commonUses)) count("joint_exact");
      }
    }
    if (same && gap <= settings.tighter + 1e-12) count("tighter");
    if (a.distant && b.close) count("against_structure");
    if (a.close && b.distant) count("with_structure");
  }
  return totals;
}

export function binaryJudgements(key, query, candidates) {
  const peers = key.peersOf(query), answers = [], others = [];
  for (const row of candidates) {
    if (key.judged && !key.judged(row.id, query)) continue;
    if (peers.has(row.id)) answers.push(row);
    else if (!key.gain || key.gain(query, peers, row.id) === 0) others.push(row);
  }
  return { answers, others };
}

export function classify(key, query, candidates) {
  const { answers, others } = binaryJudgements(key, query, candidates);
  const totals = comparisons(answers, others, variants.length);
  if (key.moaOf) {
    // A stricter subset of the EPC hard cases. Require positive annotation
    // on all three molecules. Zero-credit alternatives share no eligible MoA.
    const known = (r) => share(key.moaOf.get(query), key.moaOf.get(r.id));
    const hard = (r) => r.close || r.distant;
    const subset = comparisons(answers.filter((r) => hard(r) && known(r)),
      others.filter((r) => hard(r) && known(r) === false), variants.length);
    for (const name of mechanism) totals[name] = subset[name.slice(4)];
  }
  return totals;
}

function queryData(id, profiles, orders) {
  const q = profiles.get(id);
  const sim = new Map();
  // Choose neighbours across the entire catalogue before asking which
  // ones the target ranking reaches. Never fill a gap with the next hit.
  if (q.fp) for (const [m, p] of profiles) if (id !== m && p.fp) sim.set(m, tanimoto(q.fp, p.fp));
  const nearest = neighbours(sim, settings.neighbours);
  const scoreMaps = orders.map((rows) => new Map(rows.map((r) => [r.id, r.score])));
  const candidates = orders[0].map((r) => {
    const p = profiles.get(r.id), similarity = sim.get(r.id);
    const scaffold = q.scaffold && p.scaffold;
    const shared = share(q.uses, p.uses);
    const commonUses = shared ? new Set([...q.uses].filter((x) => p.uses.has(x))) : null;
    return { id: r.id, shared, commonUses, sim: similarity,
      close: !!scaffold && q.scaffold === p.scaffold && similarity >= settings.close,
      distant: !!scaffold && q.scaffold !== p.scaffold && similarity <= settings.distant,
      scores: scoreMaps.map((m) => m.get(r.id)) };
  });
  if (orders.some((o) => o.length !== candidates.length) ||
      candidates.some((c) => !c.scores.every(Number.isFinite))) {
    throw new HarnessError(`Candidate lists changed for ${id}`);
  }
  return { candidates, structure: nearest,
    use: new Set(candidates.filter((c) => c.shared).map((c) => c.id)) };
}

function paired(values, ids, key) {
  if (!values.length) return null;
  const groups = key ? [...groupsOf(ids, values, key).values()] : values.map((x) => [x]);
  return { mean: mean(values), ci: bootstrap(groups, mulberry32(31), B), groups: groups.length };
}

function summarize(rows, key, ids = [...rows.keys()]) {
  const values = ids.map((id) => rows.get(id));
  const count = values.reduce((n, x) => n + x.pairs, 0);
  return { n: ids.length, ...(key ? { pairs: count } : { reachable_peers: count }),
    current: paired(values.map((r) => r.values[0]), ids, key),
    delta: mapNames(variants.slice(1), (name) => {
      const i = variants.indexOf(name);
      return paired(values.map((r) => r.values[i] - r.values[0]), ids, key);
    }) };
}

export function flags(keyScores, control) {
  const ids = [...keyScores[0].keys()].filter((id) => control.has(id));
  return { n: ids.length, changes: mapNames(variants.slice(1), (name) => {
    if (!ids.length) return null;
    const i = variants.indexOf(name);
    const key = mean(ids.map((id) => keyScores[i].get(id) - keyScores[0].get(id)));
    const other = mean(ids.map((id) => control.get(id).values[i] - control.get(id).values[0]));
    return { key, control: other, flag: key > 0 && other >= key };
  }) };
}

function analyze(keys, profiles, lists) {
  const names = Object.keys(keys), controls = { use: new Map(), structure: new Map() };
  const rows = mapNames(names, (k) =>
    mapNames(keys[k].moaOf ? [...strata, ...mechanism] : strata, () => new Map()));
  const queries = new Map();
  for (const [name, key] of Object.entries(keys)) for (const q of key.labelled) {
    if (!queries.has(q)) queries.set(q, []);
    queries.get(q).push(name);
  }
  for (const id of profiles.keys()) {
    const orders = lists.map((l) => l.get(id));
    if (!orders[0].length) continue;
    const data = queryData(id, profiles, orders);
    for (const [name, scores] of Object.entries(controls)) {
      const peers = data[name];
      const n = data.candidates.filter((r) => peers.has(r.id)).length;
      if (!n) continue;
      scores.set(id, { pairs: n,
        values: orders.map((o) => ndcgAt(o.map((r) => +peers.has(r.id)), NDCG_K)) });
    }
    for (const name of queries.get(id) || []) {
      const totals = classify(keys[name], id, data.candidates);
      for (const [s, t] of Object.entries(totals)) {
        if (t.pairs) rows[name][s].set(id, { pairs: t.pairs, values: t.wins.map((x) => x / t.pairs) });
      }
    }
  }
  const report = {};
  for (const [name, key] of Object.entries(keys)) {
    const scores = lists.map((l) => ndcgScores(grade({
      sharedTargets: (q) => l.get(q).map((molecule) => ({ molecule })),
    }, key)));
    const original = { n: scores[0].size, current: mean([...scores[0].values()]),
      delta: mapNames(variants.slice(1), (v) =>
        mean(pairedDeltas(scores[0], scores[variants.indexOf(v)], name).deltas)) };
    const r = rows[name];
    report[name] = { original,
      controls: mapNames(Object.keys(controls), (c) => flags(scores, controls[c])),
      auc: { ...mapNames(Object.keys(r), (s) => summarize(r[s], key)),
        observed_on_joint_queries: summarize(r.observed, key, [...r.joint.keys()]) } };
  }
  return { controls: mapNames(Object.keys(controls), (name) => summarize(controls[name], null)),
    keys: report };
}

export async function run(dir, rank = ranking) {
  const data = loadPayload(), rule = loadRule(), keys = {};
  const bytes = readFileSync(join(dir, "onsides.json")), frozen = JSON.parse(bytes);
  for (const name of Object.keys(rule.keys)) {
    keys[name] = name.startsWith("onsides") ? frozenKey(data, name, frozen) : await loadKey(name, data);
  }
  const { profiles, info } = inputs(data, join(dir, "indications.json"));
  const lists = variants.map((v) => rank(data, v));
  return { catalogue: catalogue(data), source: await provenance(), rule: rule.version,
    metric: METRIC, bootstrap_resamples: B, sha256: inputHashes(), frozen_sha256: hash(bytes),
    inputs: info, changes, ...analyze(keys, profiles, lists) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, ...extra] = process.argv.slice(2);
  if (!dir || extra.length) throw new HarnessError("Supply a directory with onsides.json and indications.json");
  console.log(JSON.stringify(await run(dir), null, 2));
}
