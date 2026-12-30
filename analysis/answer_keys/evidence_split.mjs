// Step 4. Change the evidence behind the ranking, never the answer keys.
// node analysis/answer_keys/evidence_split.mjs --frozen onsides.json
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { catalogue, grade, HarnessError, loadKey, loadPayload, loadViewer, memoised,
  METRIC, patchConstant } from "../similarity_harness/harness.mjs";
import { EVIDENCE, evidencePayload } from "../similarity_harness/evidence.mjs";
import { bootstrap, mean, median, mulberry32, ndcgScores, pairedDeltas, SETTINGS }
  from "../similarity_harness/paired.mjs";
import { groupsOf, inputHashes } from "./baseline.mjs";
import { loadRule } from "./decide.mjs";
import { frozenKey, provenance } from "./freeze.mjs";

const B = 10000;
const byMode = (fn) => Object.fromEntries(EVIDENCE.map((mode) => [mode, fn(mode)]));

// Revisit the three settings that cleared screening in steps 1–3.
// With curation alone all evidence weights are equal. A change to that
// common multiplier cannot meaningfully change the order.
const settings = {
  combined: ["evidence_curated", "target_weight_broad", "evidence_preliminary"],
  measured: ["target_weight_broad", "evidence_preliminary"],
  curated: ["target_weight_broad"],
};

function indexes(viewer) {
  const ix = viewer.prevalenceIndex(), roles = {};
  for (const c of viewer.allClaims()) {
    if (viewer.claimVisible(c)) roles[c.role] = (roles[c.role] || 0) + 1;
  }
  return { roles, molecules: ix.n, targets: ix.df.size,
    molecules_with_direction: viewer.directionIndex().byMolecule.size };
}

// Each arm uses a new page instance. Keep only the ranked candidates for
// the keys' questions, so that no index is shared between page instances.
function rankings(payload, ids, patch) {
  const viewer = loadViewer(payload, patch);
  const lists = new Map();
  for (const id of ids) {
    lists.set(id, Array.from(viewer.sharedTargets(id), (r) => ({ molecule: { id: r.molecule.id } })));
  }
  return { indexes: indexes(viewer), sharedTargets: (id) => lists.get(id) };
}

function summary(g) {
  return { scoreable: g.scoreable, unreachable: g.unanswerable, ndcg: g.ndcg ?? null,
    mrr: g.mrr ?? null, top1: g.top1 ?? null,
    median_candidates: g.scoreable ? median([...g.ranks.values()].map((r) => r.listed)) : null };
}

export function reachability(key, grades, identifiers) {
  const sets = { both: [], measured_only: [], curated_only: [], combined_only: [], neither: [] };
  for (const id of key.labelled) {
    const m = grades.measured.ranks.has(id), c = grades.curated.ranks.has(id);
    const combined = grades.combined.ranks.has(id);
    if ((m || c) && !combined) throw new HarnessError(`Combined ranking lost question ${id}`);
    const group = m && c ? "both" : m ? "measured_only" : c ? "curated_only" :
      combined ? "combined_only" : "neither";
    sets[group].push(identifiers.get(id));
  }
  return sets;
}

// Paired descriptive intervals, with each question retaining its weight.
// These are not adoption tests or an additional selection rule.
function difference(before, after, key) {
  const { ids, deltas } = pairedDeltas(before, after, key.name);
  if (!ids.length) return null;
  const groups = [...groupsOf(ids, deltas, key).values()];
  return { n: ids.length, groups: groups.length, before: mean([...before.values()]),
    after: mean([...after.values()]), delta: mean(deltas),
    ci_group: bootstrap(groups, mulberry32(29), B) };
}

function subset(scores, ids) {
  return new Map(ids.map((id) => [id, scores.get(id)]));
}

function matched(key, scores) {
  const ids = [...scores.combined.keys()].filter((id) => EVIDENCE.every((m) => scores[m].has(id)));
  const common = byMode((m) => subset(scores[m], ids));
  return { n: ids.length, ndcg: byMode((m) => ids.length ? mean([...common[m].values()]) : null),
    measured_minus_combined: difference(common.combined, common.measured, key),
    curated_minus_combined: difference(common.combined, common.curated, key) };
}

export function matchedCandidates(key, views) {
  // Intersect whole lists before applying the cutoff. A full-credit peer
  // reachable in each arm need not be the SAME peer in each one.
  const scores = byMode(() => new Map()), sizes = [];
  let allFull = 0;
  for (const id of key.labelled) {
    const lists = byMode((m) => views[m].sharedTargets(id).map((r) => r.molecule.id));
    const inCuration = new Set(lists.curated);
    const common = new Set(lists.measured.filter((x) => inCuration.has(x)));
    const peers = key.peersOf(id);
    if (![...common].some((x) => peers.has(x))) continue;
    if ([...common].every((x) => peers.has(x))) {
      allFull++;
      continue; // Every permutation would have perfect nDCG.
    }
    sizes.push(common.size);
    for (const m of EVIDENCE) {
      const rows = views[m].sharedTargets(id).filter((r) => common.has(r.molecule.id));
      if (rows.length !== common.size) throw new HarnessError(`Unequal matched candidates for ${id}`);
      const g = grade({ sharedTargets: () => rows }, { ...key, labelled: [id] });
      scores[m].set(id, g.ndcg);
    }
  }
  return { ...matched(key, scores), excluded_all_full: allFull,
    median_candidates: sizes.length ? median(sizes) : null };
}

export function compareSources(key, views, identifiers) {
  const grades = byMode((m) => grade(views[m], key));
  const scores = byMode((m) => ndcgScores(grades[m]));
  return { labelled: key.labelled.length, full_lists: byMode((m) => summary(grades[m])),
    reach: reachability(key, grades, identifiers), same_questions: matched(key, scores),
    same_candidates: matchedCandidates(key, views) };
}

async function main() {
  const [flag, path, ...rest] = process.argv.slice(2);
  if (flag !== "--frozen" || !path || rest.length) throw new HarnessError("Use --frozen FILE");
  const bytes = readFileSync(path), saved = JSON.parse(bytes);
  const rule = loadRule(), data = loadPayload(), keys = {};
  for (const name of Object.keys(rule.keys)) {
    keys[name] = name.startsWith("onsides") ? frozenKey(data, name, saved) : await loadKey(name, data);
  }
  const f = data.fields.molecules;
  const identifiers = new Map(data.molecules.map((r) => [r[f.indexOf("id")], r[f.indexOf("chembl_id")]]));
  const ids = new Set(Object.values(keys).flatMap((key) => key.labelled));
  const payloads = byMode((m) => evidencePayload(data, m));
  const views = byMode((m) => rankings(payloads[m], ids));
  if (views.measured.indexes.molecules_with_direction) throw new HarnessError("Curated direction leaked");
  const results = {}, changes = {};
  for (const [name, key] of Object.entries(keys)) results[name] = compareSources(key, views, identifiers);

  for (const [name, value] of SETTINGS) {
    if (!settings.combined.includes(name)) continue;
    const modes = EVIDENCE.filter((m) => settings[m].includes(name));
    const effect = {};
    for (const mode of modes) {
      const candidate = memoised(loadViewer(payloads[mode], patchConstant(name, value)));
      effect[mode] = {};
      for (const [k, key] of Object.entries(keys)) {
        const before = ndcgScores(grade(views[mode], key)), after = ndcgScores(grade(candidate, key));
        const change = difference(before, after, key);
        effect[mode][k] = { ...change, deltas: new Map(pairedDeltas(before, after).ids.map(
          (id) => [id, after.get(id) - before.get(id)])) };
      }
    }
    // Compare the setting's effect on the same questions in each pair of
    // arms, rather than subtracting means over two different populations.
    for (const mode of modes.slice(1)) {
      for (const [k, key] of Object.entries(keys)) {
        const row = effect[mode][k];
        row.change_vs_combined = difference(
          subset(effect.combined[k].deltas, [...row.deltas.keys()]), row.deltas, key);
      }
    }
    for (const mode of modes) for (const row of Object.values(effect[mode])) delete row.deltas;
    changes[name] = { value, effect };
  }
  console.log(JSON.stringify({ catalogue: catalogue(data), source: await provenance(),
    metric: METRIC, rule: rule.version, bootstrap_resamples: B, sha256: inputHashes(),
    frozen_sha256: createHash("sha256").update(bytes).digest("hex"),
    indexes: byMode((m) => views[m].indexes), keys: results, changes }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exitCode = 2; });
}
