// Five-key baseline and a sensitivity analysis. No pairwise confirmations.
// node analysis/answer_keys/baseline.mjs --frozen answers.json > run.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { catalogue, grade, HarnessError, KEYS, loadKey, loadPayload, loadViewer,
  memoised, METRIC, patchConstant, ROOT } from "../similarity_harness/harness.mjs";
import { bootstrap, compareGrades, detectable, firstClass, holm, median, mulberry32,
  ndcgScores, pairedDeltas, SETTINGS, signFlip, SMALL_SETTINGS } from "../similarity_harness/paired.mjs";
import { loadRule, parseCandidate, validateRule, verdict } from "./decide.mjs";
import { drift, frozenKey, provenance, snapshot } from "./freeze.mjs";

export function groupsOf(ids, values, key) {
  const groups = new Map();
  ids.forEach((id, i) => {
    const group = key.ingredientOf ? key.ingredientOf.get(id) : firstClass(key, id);
    if (group == null) throw new HarnessError(`No cluster for ${key.name} question ${id}`);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(values[i]);
  });
  return groups;
}

export function baseline(g, key, B) {
  if (!g.scoreable) throw new HarnessError(`Empty baseline for ${key.name}`);
  const scores = ndcgScores(g), values = [...scores.values()];
  const groups = [...groupsOf([...scores.keys()], values, key).values()];
  return { version: key.version, labelled: key.labelled.length, scoreable: g.scoreable,
    unanswerable: g.unanswerable, cluster: key.ingredientOf ? "ingredient" : "first class",
    groups: groups.length, largest_group: Math.max(...groups.map((xs) => xs.length)),
    ndcg: g.ndcg, ci: bootstrap(values.map((x) => [x]), mulberry32(1), B),
    ci_group: bootstrap(groups, mulberry32(2), B), class_ndcg: g.classNdcg,
    mrr: g.mrr, top1: g.top1, filtered_ndcg: g.filtered.ndcg };
}

// Flipping each group sum is equivalent to flipping every question in that
// group together. signFlip divides all permutations by the same constant.
// Report the range of pooled effects after dropping any one group.
export function groupedTest(before, after, key, B, repeat = 0) {
  const { ids, deltas } = pairedDeltas(ndcgScores(before), ndcgScores(after));
  return groupedDeltas(ids, deltas, key, B, repeat);
}

export function groupedDeltas(ids, deltas, key, B, repeat = 0,
  { sign_seed = 17, bootstrap_seed = 19 } = {}) {
  const byGroup = groupsOf(ids, deltas, key);
  const groups = [...byGroup.values()], names = [...byGroup.keys()];
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const totals = groups.map(sum), total = sum(totals);
  const omit = groups.length > 1 ? totals.map((t, i) =>
    (total - t) / (ids.length - groups[i].length)) : [];
  const range = omit.length ? [Math.min(...omit), Math.max(...omit)] : null;
  return { p: signFlip(totals, mulberry32(sign_seed), B),
    // A second seed and more draws distinguish borderline calls from stable
    // ones. This separate family has no role in either primary verdict.
    ...(repeat ? { repeat: { p: signFlip(totals, mulberry32(23), repeat) } } : {}),
    groups_with_change: totals.filter((t) => t !== 0).length,
    ci: bootstrap(groups, mulberry32(bootstrap_seed), B),
    leave_one_out: range, omitted_groups: range && range.map((d) => names[omit.indexOf(d)]) };
}

export function summarize(cells, rule) {
  // Distinct corrections. Including the diagnostics in the adoption family
  // would change v1.1.0, as would correcting each candidate separately.
  holm(cells, rule.test.alpha);
  holm(cells.map((x) => x.grouped), rule.test.alpha);
  return [...new Set(cells.map((x) => x.candidate))].map((candidate) => {
    const rows = cells.filter((x) => x.candidate === candidate);
    const ordinary = verdict(rows, rule);
    const grouped = verdict(rows.map((x) => ({ ...x, holm: x.grouped.holm })), rule);
    return { candidate, ordinary, grouped, changed: ordinary.qualifies !== grouped.qualifies };
  });
}

const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

export function inputHashes() {
  const files = ["viz/graph.data.js", "viz/gtopdb.data.js", "viz/index.html",
    "analysis/similarity_harness/fda_keys.json", "analysis/answer_keys/adoption_rule.json"];
  return Object.fromEntries(files.map((f) => [f, hash(join(ROOT, f))]));
}

async function main() {
  const rule = loadRule(), B = rule.test.resamples;
  const problems = validateRule(rule, Object.keys(KEYS));
  if (problems.length) throw new HarnessError(problems.join("\n"));
  const [flag, path, ...extra] = process.argv.slice(2);
  if (flag !== "--frozen" || !path || extra.length) throw new HarnessError("Use --frozen FILE");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  const data = loadPayload(), names = Object.keys(rule.keys), keys = {};
  for (const k of names) keys[k] = await loadKey(k, data);
  const source = await provenance();
  const changes = drift(saved, snapshot(data, keys, source));
  if (changes.rules_changed) throw new HarnessError("The frozen answers use different label rules");
  const base = memoised(loadViewer(data)), original = {}, grades = {}, results = {};
  for (const k of names) {
    if (k.startsWith("onsides")) {
      original[k] = grade(base, keys[k]);
      keys[k] = frozenKey(data, k, saved);
    }
    grades[k] = grade(base, keys[k]);
    results[k] = baseline(grades[k], keys[k], B);
    if (original[k]) results[k].live_ndcg = original[k].ndcg;
  }
  const cells = [], repeat = 100000;
  for (const [name, value] of SETTINGS) {
    const candidate = parseCandidate(`${name}=${value}`).label;
    const viewer = memoised(loadViewer(data, patchConstant(name, value)));
    for (const k of names) {
      const after = grade(viewer, keys[k]);
      const cell = compareGrades(grades[k], after, keys[k], { B, label: candidate + " " + k });
      cells.push({ candidate, setting: name, key: k, ...cell,
        grouped: groupedTest(grades[k], after, keys[k], B, repeat) });
    }
  }
  const small = new Set(SMALL_SETTINGS.map(([name]) => name));
  for (const k of names) {
    const spread = cells.filter((c) => c.key === k && small.has(c.setting)).map((c) => c.sd);
    results[k].detectable = detectable(median(spread), grades[k].scoreable);
  }
  const verdicts = summarize(cells, rule);
  holm(cells.map((c) => c.grouped.repeat), rule.test.alpha);
  console.log(JSON.stringify({ catalogue: catalogue(data), source, rule: rule.version, metric: METRIC,
    resamples: B, grouped_repeat_resamples: repeat, alpha: rule.test.alpha, frozen_sha256: hash(path), frozen_drift: changes,
    sha256: inputHashes(),
    baseline: results, verdicts, cells }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exitCode = 2; });
}
