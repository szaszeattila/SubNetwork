// Roadmap step 7. Replay the December screening and vary its evidence
// requirements. Neither confirmation set is loaded or scored.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { catalogue, grade, ingredientKey, loadKey, loadPayload, loadViewer,
  memoised, METRIC, ONSIDES_KEY, patchConstant, ROOT } from "../similarity_harness/harness.mjs";
import { bootstrap, holm, mean, mulberry32, ndcgScores, pairedCell, pairedDeltas,
  SETTINGS } from "../similarity_harness/paired.mjs";
import { groupedDeltas, groupsOf, inputHashes } from "./baseline.mjs";
import { loadRule, parseCandidate, verdict } from "./decide.mjs";
import { frozenKey, provenance } from "./freeze.mjs";
import { labelHalves, splitAnswers } from "./label_reliability.mjs";

const scopes = ["onsides", "onsides-all"];
const sources = ["pooled", "us", "rest"];
const tests = {
  ordinary: (c) => c,
  grouped: (c) => c.grouped,
  repeat: (c) => c.grouped.repeat,
};
const by = (names, fn) => Object.fromEntries(names.map((name) => [name, fn(name)]));
const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

// Copy before correcting. Every family includes every setting, even when
// only one key is removed. Optional labels still count as one provenance.
function screen(cells, rule, { omit = [], optional = false, both = false, fixed = false } = {}) {
  const policy = { ...rule, adopt_when: { ...rule.adopt_when,
    one_reading_no_curation: optional ? false : rule.adopt_when.one_reading_no_curation } };
  const settings = [...new Set(cells.map((c) => c.setting))];
  const kept = cells.filter((c) => !omit.includes(c.key));
  const result = { tests: fixed ? cells.length : kept.length };
  for (const [unit, select] of Object.entries(tests)) {
    const rows = kept.map((c) => {
      const test = select(c);
      return { setting: c.setting, key: c.key, delta: c.delta, p: test.p, holm: test.holm };
    });
    if (!fixed) holm(rows, rule.test.alpha);
    const qualifies = settings.filter((s) => {
      const v = verdict(rows.filter((r) => r.setting === s), policy);
      return v.qualifies && (!both || scopes.every((k) => v.better.includes(k)));
    });
    const changed = rows.filter((r, i) => r.holm !== select(kept[i]).holm)
      .map((r) => [r.setting, r.key]);
    result[unit] = { qualifies, changed_holm: changed };
  }
  return result;
}

export function scenarios(cells, rule) {
  const options = {
    current: {}, no_pe: { omit: ["pe"] }, optional: { optional: true },
    optional_no_pe: { omit: ["pe"], optional: true },
    classes: { omit: scopes, optional: true },
    mesh_epc: { omit: ["pe", ...scopes], optional: true },
    cns_only: { omit: ["onsides-all"] }, all_only: { omit: ["onsides"] },
    require_both: { both: true },
  };
  return by(Object.keys(options), (name) => ({
    fixed: screen(cells, rule, { ...options[name], fixed: true }),
    refit: screen(cells, rule, options[name]),
  }));
}

// Use the intersection of scoreable molecule questions, never a filtered
// ranking. A different answer set can change ideal DCG and reachability.
export function matchedQuestions(before) {
  const ids = [...before.pooled.keys()].filter((id) =>
    before.us.has(id) && before.rest.has(id));
  if (!ids.length) throw new Error("No common scoreable questions");
  return ids;
}

export function compareSources(before, after, key, B, repeat) {
  const ids = matchedQuestions(before);
  const matched = (scores) => new Map(ids.map((id) => [id, scores.get(id)]));
  const changes = {};
  const readings = by(sources, (source) => {
    pairedDeltas(before[source], after[source], source); // Check the full set first.
    const a = matched(before[source]), b = matched(after[source]);
    const { delta, p, ci, up, down } = pairedCell(a, b, key, { B });
    changes[source] = pairedDeltas(a, b).deltas;
    const grouped = groupedDeltas(ids, changes[source], key, B, repeat);
    return { delta, p, ci, up, down, grouped: { p: grouped.p, ci: grouped.ci, repeat: grouped.repeat } };
  });
  const differences = changes.us.map((d, i) => d - changes.rest[i]);
  const groups = groupsOf(ids, differences, key);
  return { ...readings, us_minus_rest: { delta: mean(differences),
    ci_group: bootstrap([...groups.values()], mulberry32(19), B) } };
}

// Substitute two label columns at a time. Keep the original class p-values,
// but correct them again alongside each source's matched label tests.
export function substitute(cells, comparisons, rule) {
  const settings = [...new Set(cells.map((c) => c.setting))];
  return by(sources, (source) => by(Object.keys(tests), (unit) => {
    const rows = cells.map(({ key, setting, ...original }) => {
      const test = scopes.includes(key) ? comparisons[key].changes[setting][source] : original;
      return { key, setting, delta: test.delta, p: tests[unit](test).p };
    });
    holm(rows, rule.test.alpha);
    return by(settings, (s) => {
      const { better, worse, qualifies } = verdict(rows.filter((r) => r.setting === s), rule);
      return { better, worse, qualifies };
    });
  }));
}

async function main() {
  const dir = join(ROOT, "analysis/answer_keys/runs/2026-12-30");
  const read = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
  const baseline = read("baseline.json"), frozen = read("onsides.json");
  const data = loadPayload(), rule = loadRule(), B = rule.test.resamples;
  assert.equal(rule.version, "1.1.0");
  assert.equal(baseline.rule, rule.version);
  assert.equal(baseline.metric, METRIC);
  assert.equal(baseline.resamples, B);
  assert.equal(baseline.alpha, rule.test.alpha);
  assert.deepEqual(baseline.catalogue, catalogue(data));
  assert.deepEqual(baseline.sha256, inputHashes());
  assert.deepEqual(baseline.source, await provenance());
  assert.equal(baseline.frozen_sha256, hash(join(dir, "onsides.json")));
  assert.equal(frozen.rules_sha256, hash(ONSIDES_KEY));
  const { cells } = baseline, names = Object.keys(rule.keys);
  assert.deepEqual(cells.map((c) => [c.candidate, c.setting, c.key]),
    SETTINGS.flatMap(([s, v]) => names.map((k) => [parseCandidate(s + "=" + v).label, s, k])));
  const repeat = baseline.grouped_repeat_resamples;
  const replay = scenarios(cells, rule);
  for (const unit of ["ordinary", "grouped"]) {
    const expected = SETTINGS.filter((_, i) => baseline.verdicts[i][unit].qualifies).map(([s]) => s);
    assert.deepEqual(replay.current.refit[unit], { qualifies: expected, changed_holm: [] });
  }

  const viewer = memoised(loadViewer(data)), scores = {}, keys = {};
  for (const k of names) {
    keys[k] = scopes.includes(k) ? frozenKey(data, k, frozen) : await loadKey(k, data);
    const g = grade(viewer, keys[k]);
    assert.equal(g.scoreable, baseline.baseline[k].scoreable);
    assert.equal(g.ndcg, baseline.baseline[k].ndcg);
    scores[k] = ndcgScores(g);
  }
  const pe = [...scores.pe.keys()];
  const coverage = { pe: pe.length, outside_epc: pe.filter((id) => !scores.epc.has(id)).length,
    outside_both_classes: pe.filter((id) => !scores.epc.has(id) && !scores.mesh.has(id)).length,
    outside_all_other_keys: pe.filter((id) => names.every((k) => k === "pe" || !scores[k].has(id))).length };

  const halves = labelHalves(), split = {}, before = {}, comparisons = {};
  assert.deepEqual(halves.molecules, Object.fromEntries(keys.onsides.ingredientOf));
  const gradeSources = (v, k) => by(sources, (s) => ndcgScores(grade(v, split[k][s])));
  for (const k of scopes) {
    const key = keys[k], { common, nearest } = splitAnswers(halves.profiles[k], key.ingredientOf);
    split[k] = { pooled: key, ...by(["us", "rest"], (s) =>
      ingredientKey(k, key.version, key.names, key.ingredientOf, nearest[s])) };
    const base = gradeSources(viewer, k);
    before[k] = base;
    const ids = matchedQuestions(base);
    comparisons[k] = { eligible_both: common.length, scoreable: by(sources, (s) => base[s].size),
      matched: ids.length, ingredients: new Set(ids.map((id) => key.ingredientOf.get(id))).size,
      ndcg: by(sources, (s) => mean(ids.map((id) => base[s].get(id)))), changes: {} };
  }
  for (const [setting, value] of SETTINGS) {
    const v = memoised(loadViewer(data, patchConstant(setting, value)));
    for (const k of scopes) {
      const after = gradeSources(v, k);
      const original = cells.find((c) => c.key === k && c.setting === setting);
      assert.equal(mean(pairedDeltas(scores[k], after.pooled).deltas), original.delta);
      comparisons[k].changes[setting] = compareSources(before[k], after, keys[k], B, repeat);
    }
  }
  console.log(JSON.stringify({ catalogue: baseline.catalogue, baseline_sha256: hash(join(dir, "baseline.json")),
    rule: rule.version, metric: METRIC, resamples: B, grouped_repeat_resamples: repeat, alpha: rule.test.alpha,
    coverage, replay, comparisons, substitution: substitute(cells, comparisons, rule) }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exitCode = 2; });
}
