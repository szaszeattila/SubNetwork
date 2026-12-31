// The adoption rule and the paired statistics it stands on
// (analysis/similarity_harness/paired.mjs, analysis/answer_keys/decide.mjs,
// analysis/answer_keys/adoption_rule.json).
//
// The rule is frozen so that a change to a scoring constant is judged by a test
// fixed before the grade is read. These tests hold the instrument, never a
// grade: every input is synthetic, nothing reads viz/graph.data.js or the
// database, so they run offline on a fresh clone with no payload.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32, mean, bootstrap, signFlip, holm, pairedDeltas, pairedCell, compareGrades,
  detectable, questionsNeeded, median, SETTINGS, SMALL_SETTINGS }
  from "../analysis/similarity_harness/paired.mjs";
import { grade, classMrr, memoised, KEYS, CONSTANTS, HarnessError }
  from "../analysis/similarity_harness/harness.mjs";
import { loadRule, validateRule, verdict, confirmation, parseCandidate }
  from "../analysis/answer_keys/decide.mjs";

const rule = loadRule();
const copy = (x) => JSON.parse(JSON.stringify(x));

// ------------------------------------------------------------ random and bootstrap

test("mulberry32 is deterministic for a seed and stays in [0, 1)", () => {
  const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
  const xs = Array.from({ length: 20 }, a), ys = Array.from({ length: 20 }, b);
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs, Array.from({ length: 20 }, c));
});

test("bootstrap: same seed, same interval; the interval holds the mean; equal values give zero width", () => {
  const groups = [[0.1], [0.4], [-0.2], [0.3], [0.0], [0.5], [0.2], [0.1]];
  const one = bootstrap(groups, mulberry32(5), 1000);
  const two = bootstrap(groups, mulberry32(5), 1000);
  assert.deepEqual(one, two);
  const m = mean(groups.flat());
  assert.ok(one[0] <= m && m <= one[1], `${one} should contain ${m}`);
  const flat = bootstrap([[0.25, 0.25], [0.25], [0.25, 0.25, 0.25]], mulberry32(1), 500);
  assert.equal(flat[0], 0.25);
  assert.equal(flat[1], 0.25);
});

test("signFlip: all-zero deltas give p = 1; a one-signed set gives a tiny p; p is in (0, 1]", () => {
  assert.equal(signFlip(new Array(30).fill(0), mulberry32(1), 500), 1);
  const B = 2000;
  const strong = Array.from({ length: 50 }, (_, i) => 0.05 + i * 0.001);
  const p = signFlip(strong, mulberry32(3), B);
  assert.ok(p < 0.01, `p = ${p}`);
  assert.ok(p >= 1 / (B + 1), "never below the floor 1/(B+1)");
  const mixed = signFlip([0.1, -0.1, 0.05, -0.02, 0.03], mulberry32(3), B);
  assert.ok(mixed > 0 && mixed <= 1);
});

// ------------------------------------------------------------------------- Holm

test("holm rejects in order and stops at the first failure", () => {
  const cells = [0.5, 0.001, 0.04, 0.01].map((p) => ({ p }));
  holm(cells, 0.05);
  const by = Object.fromEntries(cells.map((c) => [c.p, c.holm]));
  // thresholds: 0.05/4, 0.05/3, 0.05/2, 0.05/1
  assert.deepEqual(by, { 0.001: true, 0.01: true, 0.04: false, 0.5: false });
});

test("holm: a later p that would pass its own threshold is not rejected once an earlier one failed", () => {
  // sorted: 0.02 (> 0.05/3 = 0.0167, fails), 0.021, 0.022 (<= 0.05/1 would pass alone)
  const cells = [{ p: 0.02 }, { p: 0.021 }, { p: 0.022 }];
  holm(cells, 0.05);
  assert.deepEqual(cells.map((c) => c.holm), [false, false, false]);
  // 0.001 passes; 0.03 > 0.05/2 fails; 0.04 <= 0.05/1 would pass alone but is not reached.
  const stops = [{ p: 0.04 }, { p: 0.001 }, { p: 0.03 }];
  holm(stops, 0.05);
  assert.deepEqual(stops.map((c) => c.holm), [false, true, false]);
});

// ---------------------------------------------------------------- paired cells

const rr = (obj) => new Map(Object.entries(obj));

test("pairedDeltas throws when the question sets differ", () => {
  assert.throws(() => pairedDeltas(rr({ a: 1, b: 0.5 }), rr({ a: 1 }), "x"), /not be paired/);
  assert.throws(() => pairedDeltas(rr({ a: 1, b: 0.5 }), rr({ a: 1, c: 0.5 }), "x"), /not be paired/);
  const { ids, deltas } = pairedDeltas(rr({ a: 0.5, b: 1 }), rr({ a: 1, b: 0.5 }));
  assert.deepEqual(ids, ["a", "b"]);
  assert.deepEqual(deltas, [0.5, -0.5]);
});

test("pairedCell: a class key gives a class interval, an empty one gives null; up and down are counted", () => {
  const base = rr({ a: 0.5, b: 0.5, c: 1, d: 0.25, e: 0.5 });
  const after = rr({ a: 1, b: 0.5, c: 0.5, d: 0.5, e: 1 });
  const key = {
    members: new Map([["X", new Set(["a", "b"])], ["Y", new Set(["c", "d", "e"])]]),
    classesOf: new Map([["a", new Set(["X"])], ["b", new Set(["X"])], ["c", new Set(["Y"])],
      ["d", new Set(["Y"])], ["e", new Set(["Y"])]]),
  };
  const cell = pairedCell(base, after, key, { B: 500 });
  assert.equal(cell.n, 5);
  assert.equal(cell.up, 3);
  assert.equal(cell.down, 1);
  assert.ok(Array.isArray(cell.ciClass) && cell.ciClass.length === 2);
  assert.ok(cell.ci[0] <= cell.delta && cell.delta <= cell.ci[1]);
  assert.ok(cell.p > 0 && cell.p <= 1);
  const label = pairedCell(base, after, { members: new Map() }, { B: 500 });
  assert.equal(label.ciClass, null);
  assert.equal(label.up, 3);
  assert.equal(label.down, 1);
});

test("paired changes use graded, unfiltered nDCG@10 even when the first hit stays first", () => {
  const key = {
    labelled: ["q", "unreachable"], members: new Map(),
    peersOf: () => new Set(["a", "b"]),
    gain: (_, peers, m) => peers.has(m) ? 1 : m === "near" ? 0.5 : 0,
    judged: (m) => m !== "unknown",
  };
  const run = (ids) => grade({
    sharedTargets: (id) => id === "q" ? ids.map((m) => ({ molecule: { id: m } })) : [],
  }, key);
  // The second full hit moves from rank 11 into the top ten. Half credit
  // at rank 3 counts even though the first exact match stays at rank 1.
  const before = run(["a", ...Array.from({ length: 9 }, (_, i) => i), "b"]);
  const after = run(["a", "unknown", "near", "b", ...Array.from({ length: 7 }, (_, i) => i)]);
  const ideal = 1 + 1 / Math.log2(3) + 0.5 / Math.log2(4);
  const cell = compareGrades(before, after, key, { B: 100 });
  assert.equal(cell.n, 1);
  assert.equal(cell.up, 1);
  assert.equal(cell.down, 0);
  assert.equal(before.unanswerable, 1);
  assert.deepEqual(cell.mrr, [1, 1]);
  assert.deepEqual(cell.class_ndcg, [null, null]);
  assert.equal(before.ndcg, 1 / (1 + 1 / Math.log2(3)));
  assert.equal(after.ndcg, (1 + 0.5 / Math.log2(4) + 1 / Math.log2(5)) / ideal);
  assert.ok(after.filtered.ndcg > after.ndcg);
  assert.equal(cell.delta, after.ndcg - before.ndcg);
  assert.deepEqual(cell.ci, [cell.delta, cell.delta]);
});

test("class nDCG weights classes equally and includes zero scores past rank ten", () => {
  const key = {
    labelled: [1, 2, 3],
    members: new Map([["A", new Set([1, 4])], ["B", new Set([2, 3, 4])]]),
    classesOf: new Map([[1, ["A"]], [2, ["B"]], [3, ["B"]]]),
    peersOf: () => new Set([4]),
  };
  const g = grade({
    sharedTargets(id) {
      const ids = id === 1 ? [4] : [...Array.from({ length: 10 }, (_, i) => i + 5), 4];
      return ids.map((m) => ({ molecule: { id: m } }));
    },
  }, key);
  assert.equal(g.scoreable, 3);
  assert.equal(g.ndcg, 1 / 3);
  assert.equal(g.classNdcg, 0.5);
  assert.equal(g.ranks.get(2).ndcg, 0);
});

test("detectable and questionsNeeded follow their stated formulas", () => {
  assert.equal(detectable(0.1, 400), 2.8 * 0.1 / 20);
  assert.equal(questionsNeeded(0.1, 0.004), Math.round(7.84 * 625));
});

test("median of odd and even lists", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

// --------------------------------------------------------------------- settings

test("SMALL_SETTINGS is SETTINGS without the D15 row", () => {
  assert.equal(SETTINGS[0][0], "opposed_pair_factor");
  assert.deepEqual(SMALL_SETTINGS, SETTINGS.slice(1));
  assert.ok(SMALL_SETTINGS.every(([n]) => n !== "opposed_pair_factor"));
});

test("every setting names a real constant and a value that is a change", () => {
  for (const [name, value] of SETTINGS) {
    assert.ok(CONSTANTS[name], `${name} is not in the harness CONSTANTS`);
    assert.notEqual(value, CONSTANTS[name].current, `${name} would be no change`);
  }
});

// -------------------------------------------------------------------- classMrr

test("classMrr: null without members; otherwise the mean of per-class means, first class by name", () => {
  assert.equal(classMrr(new Map(), { members: new Map() }), null);
  assert.equal(classMrr(new Map([["a", { rank: 1 }]]), {}), null);
  // A has 1 question (rr 1); B has 3 (rr 1/2, 1/2, 1/4)... with q4 in both B and C -> B.
  const key = {
    members: new Map([["A", new Set(["q1"])], ["B", new Set(["q2", "q3", "q4"])],
      ["C", new Set(["q4"])]]),
    classesOf: new Map([["q1", new Set(["A"])], ["q2", new Set(["B"])], ["q3", new Set(["B"])],
      ["q4", new Set(["C", "B"])]]),
  };
  const ranks = new Map([["q1", { rank: 1 }], ["q2", { rank: 2 }], ["q3", { rank: 2 }],
    ["q4", { rank: 4 }]]);
  const bMean = (0.5 + 0.5 + 0.25) / 3;
  const expected = (1 + bMean) / 2;
  assert.ok(Math.abs(classMrr(ranks, key) - expected) < 1e-12);
  const overQuestions = (1 + 0.5 + 0.5 + 0.25) / 4;
  assert.notEqual(expected, overQuestions);
});

// -------------------------------------------------------------------- memoised

test("memoised calls sharedTargets once per id, slims rows, and passes other properties through", () => {
  let calls = 0;
  const viewer = {
    flag: "kept",
    sharedTargets(id) {
      calls++;
      return [{ molecule: { id: `${id}-n`, name: "N", admission_reason: "atc", extra: 1 }, score: 9 }];
    },
  };
  const m = memoised(viewer);
  const first = m.sharedTargets("A");
  m.sharedTargets("A");
  m.sharedTargets("B");
  assert.equal(calls, 2);
  assert.deepEqual(first, [{ molecule: { id: "A-n", name: "N", admission_reason: "atc" } }]);
  assert.equal(m.flag, "kept");
});

// ------------------------------------------------------------------ the rule file

test("the rule file validates against the harness's keys", () => {
  assert.deepEqual(validateRule(rule, Object.keys(KEYS)), []);
  assert.equal(rule.version, "1.1.0");
  assert.equal(rule.test.statistic, "nDCG@10");
  assert.deepEqual(Object.keys(rule.keys).sort(), ["epc", "mesh", "onsides", "onsides-all", "pe"]);
  assert.deepEqual(rule.report_only, ["atc", "atc-repaired"]);
  const wrong = copy(rule);
  wrong.test.statistic = "MRR";
  wrong.report_only.push("mesh");
  const issues = validateRule(wrong, Object.keys(KEYS));
  assert.ok(issues.some((x) => x.includes("nDCG@10")));
  assert.ok(issues.some((x) => x.includes("mesh")));
});

test("validateRule reports a missing key, an unknown key and a missing changelog entry", () => {
  const names = Object.keys(KEYS);
  const missing = copy(rule);
  delete missing.keys.mesh;
  assert.ok(validateRule(missing, names).some((s) => /mesh has no provenance/.test(s)));

  const unknown = copy(rule);
  unknown.keys.bogus = { provenance: "x", reads_curation: true };
  assert.ok(validateRule(unknown, names).some((s) => /bogus/.test(s)));

  const stale = copy(rule);
  stale.version = "9.9.9";
  assert.ok(validateRule(stale, names).some((s) => /no changelog entry for version 9\.9\.9/.test(s)));

  const bare = copy(rule);
  delete bare.adopt_when;
  assert.ok(validateRule(bare, names).some((s) => /no adopt_when/.test(s)));
});

// --------------------------------------------------------------------- verdict

const cell = (key, delta, h = true) => ({ key, delta, holm: h });
const all = Object.keys(rule.keys);
// Every key present; those named in `better` are detected better.
const cellsWith = (better, extra = []) =>
  [...all.map((k) => cell(k, 0.01, better.includes(k))), ...extra];

test("verdict: curation-reading keys alone do not qualify", () => {
  const v = verdict(cellsWith(["mesh", "epc", "pe"]), rule);
  assert.equal(v.qualifies, false);
  assert.deepEqual(v.better.sort(), ["epc", "mesh", "pe"]);
  assert.ok(v.reasons.some((r) => r.includes("no key that reads no curation")));
});

test("verdict: two keys of one provenance are one provenance", () => {
  const v = verdict(cellsWith(["onsides", "onsides-all"]), rule);
  assert.equal(v.qualifies, false);
  assert.equal(v.provenances.length, 1);
  assert.ok(v.reasons.some((r) => /1 provenance/.test(r)));
});

test("verdict: neither ATC benchmark contributes a vote or a veto", () => {
  const v = verdict([cell("onsides", 0.01), cell("atc", 0.02), cell("atc-repaired", 0.01)], rule);
  assert.equal(v.qualifies, false);
  assert.deepEqual(v.better, ["onsides"]);
  const ok = verdict([cell("onsides", 0.01), cell("mesh", 0.01), cell("atc", -0.02)], rule);
  assert.equal(ok.qualifies, true);
  assert.deepEqual(ok.worse, []);
});

test("verdict: onsides with MeSH qualifies", () => {
  const v = verdict(cellsWith(["onsides", "mesh"]), rule);
  assert.equal(v.qualifies, true);
  assert.deepEqual(v.reasons, []);
  assert.deepEqual(v.noCuration, ["onsides"]);
});

test("verdict: detected but negative counts as worse, not better", () => {
  const cells = [cell("onsides", 0.02), cell("epc", 0.02), cell("mesh", -0.03)];
  const v = verdict(cells, rule);
  assert.deepEqual(v.worse, ["mesh"]);
  assert.ok(!v.better.includes("mesh"));
  const onlyWorse = verdict([cell("onsides", -0.02), cell("epc", -0.02)], rule);
  assert.deepEqual(onlyWorse.better, []);
  assert.equal(onlyWorse.qualifies, false);
});

test("verdict: a cell that did not survive Holm never counts", () => {
  const v = verdict([cell("onsides", 0.05, false), cell("epc", 0.05, false),
    cell("mesh", -0.05, false)], rule);
  assert.deepEqual(v.better, []);
  assert.deepEqual(v.worse, []);
  assert.equal(v.qualifies, false);
});

// ---------------------------------------------------------------- confirmation

const summary = (negative, opposite, auc, positive = 0.7) =>
  ({ negative: { rate: negative }, opposite: { rate: opposite }, ordering: { auc },
    positive: { rate: positive } });

test("confirmation: equal confirms; a lower negative, opposite or ordering does not; positive alone does", () => {
  const before = summary(0.9, 0.9, 0.95);
  assert.equal(confirmation(before, summary(0.9, 0.9, 0.95), rule).confirmed, true);
  assert.equal(confirmation(before, summary(0.91, 0.95, 0.97), rule).confirmed, true);
  assert.equal(confirmation(before, summary(0.8, 0.9, 0.95), rule).confirmed, false);
  assert.equal(confirmation(before, summary(0.9, 0.8, 0.95), rule).confirmed, false);
  assert.equal(confirmation(before, summary(0.9, 0.9, 0.9), rule).confirmed, false);
  const lowerPositive = confirmation(before, summary(0.9, 0.9, 0.95, 0.1), rule);
  assert.equal(lowerPositive.confirmed, true);
  assert.deepEqual(lowerPositive.rows.map((r) => r.what), ["negative", "opposite", "ordering"]);
});

// -------------------------------------------------------------- parseCandidate

test("parseCandidate parses a change and refuses malformed, unknown and no-change candidates", () => {
  const c = parseCandidate("evidence_curated=1.0");
  assert.equal(c.name, "evidence_curated");
  assert.equal(c.value, 1);
  assert.match(c.label, /evidence_curated 0\.75 -> 1/);
  assert.throws(() => parseCandidate("evidence_curated"), HarnessError);
  assert.throws(() => parseCandidate("evidence_curated=abc"), HarnessError);
  assert.throws(() => parseCandidate("Evidence_Curated=1.0"), HarnessError);
  assert.throws(() => parseCandidate("no_such_constant=1.0"), HarnessError);
  assert.throws(() => parseCandidate("evidence_curated=0.75"), HarnessError);
});
