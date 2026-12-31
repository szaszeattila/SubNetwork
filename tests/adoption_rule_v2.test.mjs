// Artificial grades and summaries only. Never score either holdout here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYS, METRIC } from "../analysis/similarity_harness/harness.mjs";
import { confirm, groupedCell, screen } from "../analysis/answer_keys/rule_v2.mjs";

const rule = JSON.parse(readFileSync(new URL("../analysis/answer_keys/adoption_rule_v2.json", import.meta.url)));
const names = ["mesh", "epc", "pe", "onsides", "onsides-all"];
const cells = (candidate, changes = {}) => names.map((key) => {
  const [delta, p] = changes[key] ?? (["mesh", "epc"].includes(key) ? [0.01, 0.001] : [0, 1]);
  return { candidate, key, delta, n: 40, p: 1, grouped: { p, resamples: 100000 } };
});

test("v2 partitions the harness keys and keeps the confirmation keys outside it", () => {
  assert.equal(rule.version, "2.0.0");
  assert.equal(rule.test.statistic, METRIC);
  assert.deepEqual([...rule.primary, ...rule.diagnostic], names);
  assert.deepEqual([...names, ...rule.benchmarks].sort(), Object.keys(KEYS).sort());
  assert.deepEqual(rule.controls.keys, ["use", "structure"]);
  assert.equal(rule.controls.veto, false);
});

test("flipping a whole class or ingredient preserves question weights", () => {
  const grade = (...values) => ({ ranks: new Map(values.map((ndcg, i) => [i, { ndcg, listed: 5 }])) });
  const base = grade(0, 0, 0), after = grade(0.25, 0.5, 0);
  const key = { classesOf: new Map([[0, ["B", "A"]], [1, ["A"]], [2, ["B"]]]),
    members: new Map([["A", [0, 1]], ["B", [0, 2]]]) };
  const label = { ingredientOf: new Map([[0, "x"], [1, "x"], [2, "y"]]) };
  const a = groupedCell("a", "mesh", key, base, after);
  assert.equal(a.delta, 0.25);
  assert.deepEqual(a.ndcg, [0, 0.25]);
  assert.equal(a.up, 2);
  assert.equal(a.grouped.groups, 2);
  assert.equal(a.grouped.groups_with_change, 1);
  assert.equal(a.grouped.p, 1);
  assert.deepEqual(a.grouped.omitted_groups, ["A", "B"]);
  assert.deepEqual(groupedCell("a", "onsides", label, base, after).grouped,
    { ...a.grouped, omitted_groups: ["x", "y"] });
  assert.throws(() => groupedCell("a", "mesh", label, base, after), /grouping/);
  assert.throws(() => groupedCell("a", "mesh", key, base, grade(0)), /scoreable/);
  assert.throws(() => groupedCell("a", "mesh", key, base, grade(0, NaN, 0)), /invalid/);
  after.ranks.get(1).listed++;
  assert.throws(() => groupedCell("a", "mesh", key, base, after), /list size/);
});

test("each primary must meet the inclusive floor and pass grouped Holm", () => {
  const run = (x) => screen(["a"], cells("a", x));
  assert.equal(run({}).selected, "a");
  for (const epc of [[0.0099999, 0.001], [0.03, 0.06], [-0.02, 0.001]]) {
    const r = run({ epc, pe: [0.1, 0.001], onsides: [0.1, 0.001] });
    assert.equal(r.selected, null);
    assert.deepEqual(r.verdicts[0].failed, ["epc"]);
    assert.equal(r.verdicts[0].conflict, epc[0] < 0);
  }
});

test("correct across the registered search, separately for the diagnostic flags", () => {
  const a = cells("a", { mesh: [0.02, 0.02], epc: [0.02, 0.02], pe: [-0.02, 0.01] });
  const solo = screen(["a"], a);
  assert.equal(solo.selected, "a");
  assert.equal(solo.verdicts[0].conflict, true);
  assert.deepEqual(solo.verdicts[0].losses, ["pe"]);
  const b = cells("b", { mesh: [0, 1], epc: [0, 1] });
  const both = screen(["a", "b"], [...a, ...b]);
  assert.equal(both.selected, null);
  assert.deepEqual(both.verdicts[0].losses, []);
  assert.equal(a[0].grouped.holm, undefined);
});

test("maximize the weaker gain and break ties by registration order", () => {
  const a = cells("a", { mesh: [0.2, 0.001] });
  const b = cells("b", { mesh: [0.02, 0.001], epc: [0.02, 0.001] });
  assert.equal(screen(["a", "b"], [...a, ...b]).selected, "b");
  assert.equal(screen(["c", "a"], [...a, ...cells("c")]).selected, "c");
});

test("incomplete families, duplicate keys and invalid or historical tests fail closed", () => {
  assert.throws(() => screen(["a", "a"], [...cells("a"), ...cells("a")]));
  assert.throws(() => screen(["a", "b"], cells("a")));
  for (const edit of [{ key: "mesh" }, { key: "atc" }, { delta: NaN }, { n: 0 },
    { grouped: { p: 0.001, resamples: 10000 } }, { grouped: { p: null, resamples: 100000 } }]) {
    const rows = cells("a");
    Object.assign(rows[1], edit);
    assert.throws(() => screen(["a"], rows), /invalid/);
  }
});

const chosen = screen(["a", "b"], [...cells("a"), ...cells("b")]);

test("no holdout access on an empty selection or for a qualifying runner-up", () => {
  let calls = 0;
  const read = () => { calls++; };
  assert.throws(() => confirm(chosen, "b", read), /selected/);
  assert.throws(() => confirm({ ...chosen, selected: null }, null, read), /selected/);
  assert.equal(calls, 0);
});

function summaries() {
  const rate = (asked) => ({ asked, reachable: asked, rate: 0.5 });
  const before = { positive: rate(232), negative: rate(160), opposite: rate(94),
    ordering: { lists: 50, auc: 0.8 } };
  return { pairs: { version: "1.0.0", before, after: structuredClone(before) },
    triplets: { version: "1.0.0", overall: { n: 141, anchors: 64,
      before: { correct: 100, anchor_mean: 0.7 }, after: { correct: 101, anchor_mean: 0.71 } } } };
}

test("all three pairwise safeguards and both strict triplet gains are required", () => {
  const run = (edit) => confirm(chosen, "a", () => {
    const { pairs, triplets } = summaries();
    edit(pairs.after, triplets.overall.after);
    return { pairs, triplets };
  }).confirmed;
  assert.equal(run((p) => p.positive.rate = 0.4), true);
  for (const edit of [(p) => p.negative.rate = 0.4, (p) => p.opposite.rate = 0.4,
    (p) => p.ordering.auc = 0.79, (_, t) => t.correct = 100, (_, t) => t.anchor_mean = 0.7,
    (_, t) => t.anchor_mean = 0.69]) assert.equal(run(edit), false);
  for (const edit of [(p) => p.negative.rate = null, (p) => p.opposite.asked--,
    (p) => p.ordering.lists--, (_, t) => t.anchor_mean = NaN]) assert.throws(() => run(edit));
  const missing = summaries();
  missing.triplets.overall.n--;
  assert.throws(() => confirm(chosen, "a", () => missing), /coverage/);
});
