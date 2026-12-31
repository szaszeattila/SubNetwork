import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint, tanimoto, share, comparisons, neighbours, classify, flags }
  from "../analysis/answer_keys/controls.mjs";

const a = (score, sim, shared, more = {}) =>
  ({ scores: [score, score, score, score], sim, shared, ...more });

test("Tanimoto counts shared and union bits, including sign bits and word boundaries", () => {
  const x = fingerprint([0, 31, 32, 2047], 2048), y = fingerprint([31, 32, 64], 2048);
  assert.equal(tanimoto(x, y), 2 / 5);
  assert.equal(tanimoto(x, x), 1);
  assert.equal(tanimoto(x, null), null);
});

test("structure neighbours include boundary ties but never fill from zero similarity", () => {
  const sim = new Map([[1, 0.25], [2, 1], [3, 0], [4, 0.25], [5, 0.1]]);
  assert.deepEqual([...neighbours(sim, 2)], [2, 1, 4]);
  assert.equal(neighbours(sim, 5).size, 4);
});

test("missing uses and structures stay out of the matched denominators", () => {
  assert.equal(share(new Set(["D1"]), new Set()), null);
  assert.equal(share(new Set(["D1"]), new Set(["D2"])), false);
  const result = comparisons([a(1, null, false), a(2, 0.1, null)], [a(1, 0.1, false)], 1);
  assert.equal(result.all.pairs, 2);
  assert.equal(result.disjoint.pairs, 1);
  assert.equal(result.structure.pairs, 1);
  assert.equal(result.observed.pairs, 0);
  assert.equal(result.joint.pairs, 0);
});

test("nested calipers are inclusive and score ties get half credit in each setting", () => {
  const answer = { ...a(1, 0.3, false), scores: [1, 2] };
  const r = comparisons([answer], [a(1, 0.35, false), a(1, 0.325, false), a(0, 0.24, false)], 2);
  assert.deepEqual(r.joint, { pairs: 2, wins: [1, 2] });
  assert.equal(r.tighter.pairs, 1);
  assert.equal(r.joint_exact.pairs, 2);
  assert.equal(r.disjoint.pairs, 3);
});

test("two candidates can share different indications with a multi-use query", () => {
  const shared = (d) => a(1, 0.2, true, { commonUses: new Set([d]) });
  const r = comparisons([shared("D1")], [shared("D1"), shared("D2"), a(2, 0.2, false)], 1);
  assert.equal(r.shared.pairs, 2);
  assert.equal(r.joint.pairs, 2);
  assert.equal(r.joint_exact.pairs, 1);
  assert.equal(r.with_use.pairs, 1);
  assert.equal(r.against_use.pairs, 0);
});

test("hard cases in both directions require labelled alternatives and respect half credit", () => {
  const rows = [1, 2, 3, 4, 5, 6].map((id) => {
    const close = id % 2 === 0;
    return a(id, close ? 0.7 : 0.1, close, { id, close, distant: !close });
  });
  const key = { peersOf: () => new Set([1, 2]), judged: (id) => id !== 5,
    gain: (_, peers, id) => id === 6 ? 0.5 : 0,
    moaOf: new Map([[0, new Set("a")], [1, new Set("a")], [4, new Set("b")]]) };
  const r = classify(key, 0, rows);
  assert.equal(r.all.pairs, 4);
  for (const s of ["against_structure", "with_structure", "against_use", "with_use"]) {
    assert.equal(r[s].pairs, 1);
  }
  assert.equal(r.moa_against_structure.pairs, 1);
  assert.equal(r.moa_with_structure.pairs, 0);
});

test("flags compare positive control gains and key gains on identical questions only", () => {
  const scores = [0, 0.25, 0, 0.5].map((v) => new Map([[1, v], [2, 1 - v]]));
  const r = flags(scores, new Map([[1, { values: [0, 0.25, 1, 0.25] }]]));
  assert.equal(r.n, 1);
  assert.equal(r.changes.evidence_curated.flag, true);
  assert.equal(r.changes.target_weight_broad.flag, false);
  assert.equal(r.changes.evidence_preliminary.flag, false);
});
