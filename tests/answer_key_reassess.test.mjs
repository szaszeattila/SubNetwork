import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadRule } from "../analysis/answer_keys/decide.mjs";
import { compareSources, matchedQuestions, scenarios, substitute } from "../analysis/answer_keys/reassess.mjs";

const rule = loadRule();
function row(setting, key, p, delta = 1) {
  return { setting, key, delta, p, holm: false, grouped: { p, holm: false, repeat: { p, holm: false } } };
}

test("optional support still needs two provenances and a gain, with PE and EPC counted once", () => {
  const cells = [
    row("FDA", "epc", 0), row("FDA", "pe", 0),
    row("label", "onsides", 0), row("label", "onsides-all", 0),
    row("classes", "mesh", 0), row("classes", "pe", 0),
    row("loss", "mesh", 0), row("loss", "onsides", 0, -1),
    row("CNS", "mesh", 0), row("CNS", "onsides", 0),
    row("both", "mesh", 0), row("both", "onsides", 0), row("both", "onsides-all", 0),
  ];
  const results = scenarios(cells, rule);
  assert.deepEqual(results.current.refit.ordinary.qualifies, ["CNS", "both"]);
  assert.deepEqual(results.optional.refit.ordinary.qualifies, ["classes", "CNS", "both"]);
  assert.deepEqual(results.optional_no_pe.refit.grouped.qualifies, ["CNS", "both"]);
  assert.deepEqual(results.require_both.refit.grouped.qualifies, ["both"]);
  assert.ok(rule.adopt_when.one_reading_no_curation);
});

test("a smaller Holm family can change a verdict without any positive PE evidence", () => {
  const cells = [row("a", "mesh", 0.001), row("a", "onsides", 0.02), row("a", "pe", 1),
    row("b", "mesh", 1), row("b", "onsides", 0.001), row("b", "pe", 1)];
  cells[0].holm = cells[0].grouped.holm = true;
  cells[4].holm = cells[4].grouped.holm = true;
  const saved = structuredClone(cells);
  const { no_pe } = scenarios(cells, rule);
  assert.equal(no_pe.fixed.tests, 6);
  assert.equal(no_pe.refit.tests, 4);
  assert.deepEqual(no_pe.fixed.ordinary.qualifies, []);
  assert.deepEqual(no_pe.refit.ordinary.qualifies, ["a"]);
  assert.deepEqual(no_pe.refit.grouped.changed_holm, [["a", "onsides"]]);
  assert.deepEqual(cells, saved);
});

test("comparisons pair by molecule across three sources and resample forms of an ingredient together", () => {
  const key = { ingredientOf: new Map([[1, "x"], [2, "x"], [3, "y"]]) };
  const before = { pooled: new Map([[1, 0], [2, 0], [3, 0], [4, 0]]),
    us: new Map([[2, 0], [1, 0], [3, 0]]), rest: new Map([[3, 0], [2, 0], [1, 0], [5, 0]]) };
  const after = structuredClone(before);
  after.us.set(1, 1);
  after.rest.set(2, 1).set(5, 1);
  after.pooled.set(4, 1);
  assert.deepEqual(matchedQuestions(before), [1, 2, 3]);
  const r = compareSources(before, after, key, 1000, 2000);
  assert.equal(r.pooled.delta, 0);
  assert.equal(r.us.delta, 1 / 3);
  assert.deepEqual(r.us_minus_rest, { delta: 0, ci_group: [0, 0] });
  after.rest.delete(5);
  assert.throws(() => compareSources(before, after, key, 100), /scoreable set moved/);
  assert.throws(() => matchedQuestions({ ...before, us: new Map() }), /No common/);
});

test("each source replaces both label columns and corrects the class tests again", () => {
  const cells = [row("a", "mesh", 0.02), row("a", "onsides", 0), row("a", "onsides-all", 0)];
  const reading = (p) => row("a", "onsides", p);
  const changes = { a: { pooled: reading(0), us: reading(1), rest: reading(1) } };
  const r = substitute(cells, { onsides: { changes }, "onsides-all": { changes } }, rule);
  assert.ok(r.pooled.ordinary.a.qualifies);
  assert.deepEqual(r.us.ordinary.a.better, []);
  assert.deepEqual(r.rest.grouped.a.better, []);
});

test("the archived screening reproduces step 3 and its grouped repeat", () => {
  const path = new URL("../analysis/answer_keys/runs/2026-12-30/baseline.json", import.meta.url);
  const { cells, verdicts } = JSON.parse(readFileSync(path));
  const r = scenarios(cells, rule);
  for (const unit of ["ordinary", "grouped"]) {
    const expected = verdicts.filter((v) => v[unit].qualifies).map((v) => v.candidate.split(" ")[0]);
    assert.deepEqual(r.current.refit[unit], { qualifies: expected, changed_holm: [] });
    assert.deepEqual(r.no_pe.refit[unit].qualifies, expected);
  }
  for (const name of Object.keys(r)) {
    for (const correction of ["fixed", "refit"]) {
      assert.deepEqual(r[name][correction].grouped.qualifies, r[name][correction].repeat.qualifies);
    }
  }
});
