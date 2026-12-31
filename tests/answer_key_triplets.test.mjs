// Score artificial lists only. Even a baseline would spend the holdout.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { KEYS, loadKey } from "../analysis/similarity_harness/harness.mjs";
import { compare, confirmationArgument, exact, loadTriplets, scores, validate }
  from "../analysis/answer_keys/triplets.mjs";
import { overlap, previouslyCompared, structureTags } from "../analysis/answer_keys/triplet_audit.mjs";
import { fingerprint } from "../analysis/answer_keys/controls.mjs";

const a = { id: 1, anchor: "a", left: "b", right: "c", choice: "L", axis: "mu", tags: ["family"] };
const b = { ...a, id: 2, right: "d", choice: "R", tags: [] };
const c = { ...a, id: 3, anchor: "d", tags: ["family", "species"] };

test("compare raw scores, count ties as failures, and report anchor means separately", () => {
  const before = (q, m) => ({ b: 2, c: 2, d: 3 })[m];
  const after = (q, m) => ({ b: 2, c: 1.99999999, d: 1 })[m];
  const { overall, challenges } = compare([a, b, c], before, after);
  assert.deepEqual(overall.before, { correct: 1, fraction: 1/3, ties: 2, anchor_mean: 0.25 });
  assert.deepEqual(overall.after, { correct: 2, fraction: 2/3, ties: 0, anchor_mean: 0.75 });
  assert.equal(overall.gained, 2);
  assert.equal(overall.lost, 1);
  assert.equal(challenges.family.gained, 2);
  assert.equal(challenges.species.n, 1);
  assert.deepEqual(challenges.mu, overall);
});

test("score lookup preserves zero, caches anchors and fails on absent or invalid scores", () => {
  let calls = 0;
  const score = scores({ sharedTargets(q) {
    calls++;
    assert.equal(q, 10);
    return [{ molecule: { id: 20 }, score: 0 }, { molecule: { id: 30 }, score: -1 }];
  } }, new Map([["a", 10], ["b", 20], ["c", 30]]));
  assert.equal(compare([a], score, score).overall.before.correct, 1);
  assert.equal(calls, 1);
  assert.throws(() => compare([b], score, score), /invalid score/);
  for (const bad of [null, Infinity, NaN]) assert.throws(() => compare([a], score, () => bad), /invalid score/);
});

test("McNemar exact tails include the observed outcome and are symmetric", () => {
  assert.equal(exact(0, 0), 1);
  assert.equal(exact(4, 4), 1);
  assert.equal(exact(6, 0), 0.03125);
  assert.equal(exact(1, 7), 18/256);
  assert.equal(exact(7, 1), exact(1, 7));
});

test("the holdout is unavailable for sweeps and CLI requires one real change", async () => {
  assert.equal("triplets" in KEYS, false);
  await assert.rejects(() => loadKey("triplets", {}));
  const arg = "species_exponent=0.25";
  for (const args of [[], [arg], ["--confirm", arg, arg], ["--confirm", "species_exponent=0.5"],
    ["--confirm", "species_exponent=0.2.5"], ["--confirm", "species_exponent=2"]]) {
    assert.throws(() => confirmationArgument(args));
  }
  assert.equal(confirmationArgument(["--confirm", arg]).value, 0.25);
});

test("exclude prior full-zero comparisons in either order, respect half credit and unjudged", () => {
  const key = { labelled: [1], peersOf: () => new Set([2]), judged: (x) => x !== 4,
    gain: (q, peers, x) => x === 5 ? 0.5 : 0 };
  assert.ok(previouslyCompared(key, 1, 2, 3));
  assert.ok(previouslyCompared(key, 1, 3, 2));
  for (const x of [4, 5]) assert.ok(!previouslyCompared(key, 1, 2, x));
  assert.ok(!previouslyCompared(key, 3, 2, 1));
});

test("shared species require the same protein and different taxa, incidental means only those hits", () => {
  const targets = [{ name: "KCNH2", chembl_id: "CHEMBL240", tax_id: 1 },
    { tax_id: 1 }, { tax_id: 2 }, { target_type: "PROTEIN FAMILY" }];
  const ids = [[0,1,2,3], [0], [0,1], [0,2,3], []];
  const v = { targetsOf: (q) => new Map(ids[q].map((i) => [i, true])),
    lookupTarget: (i) => targets[i], proteinKey: () => "protein:A" };
  assert.ok(overlap(v, 0, 1).incidental);
  assert.ok(!overlap(v, 0, 2).species);
  assert.deepEqual(overlap(v, 0, 3), { incidental: false, family: true, species: true });
  assert.throws(() => overlap(v, 0, 4), /No visible/);
});

test("structure conflicts require nonempty scaffolds, inclusive cutoffs and correct orientation", () => {
  const p = (n, scaffold) => ({ fp: fingerprint([...Array(n).keys()], 32), scaffold });
  assert.deepEqual(structureTags(p(10,"a"), p(3,"b"), p(4,"a")), ["closer_alternative", "strict_conflict"]);
  assert.deepEqual(structureTags(p(10,"a"), p(3,null), p(4,"a")), ["closer_alternative"]);
  assert.deepEqual(structureTags(p(10,"a"), p(4,"a"), p(3,"b")), []);
});

test("frozen source-backed key validates without scoring and rejects corruptions", () => {
  const key = loadTriplets();
  assert.equal(key.items.length, 141);
  assert.equal(new Set(key.items.map((r) => r.anchor)).size, 64);
  const first = key.items[0];
  const duplicate = { ...first, id: 2, left: first.right, right: first.left };
  assert.throws(() => validate({ ...key, items: [first, duplicate] }), /duplicate/);
  for (const k of ["mu", "kd"]) {
    const row = key.items.find((r) => r.axis === k);
    const p = key.parents[row.anchor];
    const corrupted = { ...p, spl: "", kd_nM: [1, 2] };
    assert.throws(() => validate({ ...key, parents: { ...key.parents, [row.anchor]: corrupted } }), /Unsupported/);
  }
  assert.throws(() => validate({ ...key, items: [{ ...first, votes: ["?", "L"] }] }), /Unresolved/);
});

test("both independent review records reconcile to the frozen votes in opposite orders", () => {
  const file = new URL("../analysis/answer_keys/runs/2026-12-30/triplet_reviews.json", import.meta.url);
  const reviews = JSON.parse(readFileSync(file, "utf8"));
  const { items } = loadTriplets();
  assert.equal(reviews.length, items.length);
  reviews.forEach(({ id, original, reversed }, i) => {
    assert.equal(id, items[i].id);
    assert.ok(original[1].trim() && reversed[1].trim());
    assert.deepEqual([original[0], { L: "R", R: "L" }[reversed[0]]], items[i].votes);
  });
});
