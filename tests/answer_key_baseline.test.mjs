// All tests are independent of the local label cache.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grade, ingredientKey, nearestByProfile, readDbClasses } from "../analysis/similarity_harness/harness.mjs";
import { baseline, groupedTest, summarize } from "../analysis/answer_keys/baseline.mjs";
import { loadRule } from "../analysis/answer_keys/decide.mjs";
import { snapshot, drift, frozenKey } from "../analysis/answer_keys/freeze.mjs";
import { overlap, pairedReading, measure } from "../analysis/answer_keys/label_reliability.mjs";

const data = {
  meta: { built_at: "2026-10-16", chembl_release: "chembl_37" },
  fields: { molecules: ["id", "chembl_id", "inchikey", "name"] },
  molecules: [1, 2, 3, 4, 5].map((i) => [i, "CHEMBL" + i, "K" + i, "Drug" + i]),
};
const mapped = new Map([[1, "10"], [2, "10"], [3, "20"], [4, "30"], [5, "40"]]);
const profiles = new Map([["10", new Set("abc")], ["20", new Set("ab")],
  ["30", new Set("ac")], ["40", new Set("a")]]);
const nearest = nearestByProfile(profiles, 1, 2);
const live = ingredientKey("onsides", "1.0.0", new Map(), mapped, nearest, profiles);
const ref = snapshot(data, { onsides: live, "onsides-all": live }, { source: "test" });
const view = { sharedTargets: (id) => [1, 2, 3, 4, 5].filter((m) => m !== id)
  .map((m) => ({ molecule: { id: m } })) };

test("frozen answers preserve ties, unmapped profiles and one ingredient per comparison", () => {
  const key = frozenKey(data, "onsides", JSON.parse(JSON.stringify(ref)));
  assert.deepEqual(key.labelled, live.labelled);
  assert.deepEqual([...key.peersOf(1)], [3, 4]);
  assert.deepEqual([...key.peersOf(3)], [1, 2]);
  assert.equal(key.judged(2, 1), false);
  assert.equal(key.judged(5, 1), true);
  assert.deepEqual(grade(view, key), grade(view, live));
  assert.equal(baseline(grade(view, key), key, 200).groups, 3);
  assert.equal(key.profiles, null);
});

test("an answer snapshot pins the ingredient universe and the half-credit boundary", () => {
  const frozen = structuredClone(ref);
  frozen.scopes.onsides[10] = { peers: ["20"], half: ["30"] };
  const extra = { ...data, molecules: [...data.molecules, [6, "CHEMBL6", "K6", "Drug6"]] };
  const key = frozenKey(extra, "onsides", frozen);
  assert.equal(key.judged(6, 1), false);
  assert.equal(key.gain(1, key.peersOf(1), 4), 0.5);
  assert.equal(drift(ref, frozen).onsides.changed, 1);
  assert.equal(drift(ref, frozen)["onsides-all"].changed, 0);
  frozen.molecules.CHEMBL6 = "50";
  frozen.scopes.onsides[50] = { peers: ["20"], half: [] };
  assert.equal(drift(ref, frozen).onsides.added, 1);
  assert.equal(drift(frozen, ref).molecules.removed, 1);
  assert.equal(key.judged(6, 1), false);
});

test("self matches, double credit, unknown peers and a different ChEMBL release are refused", () => {
  for (const half of [["10"], ["20"], ["55"]]) {
    const copy = structuredClone(ref);
    copy.scopes.onsides[10].half = half;
    assert.throws(() => frozenKey(data, "onsides", copy), /Invalid frozen/);
  }
  const other = { ...data, meta: { ...data.meta, chembl_release: "chembl_38" } };
  assert.throws(() => frozenKey(other, "onsides", ref), /Incompatible/);
});

test("reconstructed inputs require the exact graph date, release and parent identities", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(join(tmpdir(), "answers-"));
  try {
    const path = join(dir, "inputs.sqlite");
    const db = new DatabaseSync(path);
    db.exec(`CREATE TABLE build_manifest(key,value);
      CREATE TABLE molecules(parent_molregno, chembl_id, inchikey);
      CREATE TABLE molecule_classes(parent_molregno,source,code,label);
      CREATE TABLE class_labels(source,code,label);`);
    db.prepare("INSERT INTO build_manifest VALUES('answer_key_inputs', ?)").run(JSON.stringify({
      graph: { built: data.meta.built_at, release: data.meta.chembl_release },
    }));
    for (const row of data.molecules) db.prepare("INSERT INTO molecules VALUES(?,?,?)").run(...row.slice(0, 3));
    db.close();
    await readDbClasses(data, ["fda_epc"], path);
    const wrong = structuredClone(data);
    wrong.molecules[0][2] = "another-key";
    await assert.rejects(readDbClasses(wrong, ["fda_epc"], path), /do not match/);
    await assert.rejects(readDbClasses({ ...data, molecules: data.molecules.slice(1) }, ["fda_epc"], path));
    await assert.rejects(readDbClasses({ ...data, meta: { ...data.meta, built_at: "other" } }, ["fda_epc"], path));
  } finally { rmSync(dir, { recursive: true }); }
});

test("group sign flips do not turn many copies of one effect into independent evidence", () => {
  const ids = Array.from({ length: 50 }, (_, i) => i);
  const scores = (v) => ({ ranks: new Map(ids.map((id) => [id, { ndcg: v }])) });
  const key = { ingredientOf: new Map(ids.map((x) => [x, "one"])) };
  const same = groupedTest(scores(0), scores(1), key, 1000, 2000);
  assert.equal(same.repeat.p, 1);
  assert.equal(same.p, 1);
  assert.equal(same.leave_one_out, null);
  const separate = { ingredientOf: new Map(ids.map((x) => [x, x])) };
  assert.ok(groupedTest(scores(0), scores(1), separate, 1000).p < 0.01);
});

test("one sign per class keeps the pooled question weights and exposes dependence on one class", () => {
  const grades = (xs) => ({ ranks: new Map(xs.map((ndcg, i) => [i, { ndcg }])) });
  const key = { members: new Map([["a", [0, 1]], ["b", [2]]]),
    classesOf: new Map([[0, ["b", "a"]], [1, ["a"]], [2, ["b"]]]) };
  const g = groupedTest(grades([0, 0, 0.25]), grades([0.5, 0.5, 0]), key, 1000);
  assert.deepEqual(g.leave_one_out, [-0.25, 0.5]);
  assert.deepEqual(g.ci, [-0.25, 0.5]);
  assert.deepEqual(g.omitted_groups, ["a", "b"]);
  assert.equal(g.groups_with_change, 2);
});

test("Holm families are separate and a conflict flags a qualifying candidate without vetoing it", () => {
  const cell = (key, delta, p, grouped) => ({ candidate: "x", key, delta, p, grouped: { p: grouped } });
  const rows = [cell("mesh", 1, 0.01, 0.01), cell("onsides", 1, 0.01, 0.06),
    cell("epc", -1, 0.01, 0.01)];
  const [v] = summarize(rows, loadRule());
  assert.ok(v.ordinary.conflict && v.ordinary.qualifies);
  assert.deepEqual(v.ordinary.worse, ["epc"]);
  assert.ok(!v.grouped.qualifies && v.changed);
  assert.ok(rows[1].holm && !rows[1].grouped.holm);
});

test("overlap accounts for tied and short lists, missing neighbours and chance", () => {
  const r = overlap(new Set(["a", "b"]), new Set(["b", "c", "d"]), 11);
  assert.equal(r.overlap, 0.5);
  assert.equal(r.chance, 0.3);
  assert.equal(r.jaccard, 0.25);
  assert.equal(overlap(new Set(), new Set(["a"]), 4), null);
});

test("regulator nDCG compares only shared candidates and uses graded gains", () => {
  const gains = { peers: new Set([1, 2]), half: new Set([3]) };
  const a = pairedReading([4, 3, 1], [1, 3, 5], gains);
  assert.equal(a.label_ndcg, 1);
  assert.ok(a.target_ndcg > 1 / Math.log2(3) && a.target_ndcg < 1);
  assert.equal(a.target_rr, 1 / 3);
  assert.equal(pairedReading([1], [2], gains).target_ndcg, undefined);
  assert.equal(pairedReading([3], [2], gains), null);
});

test("split comparisons exclude one-sided profiles and count duplicate forms only once", () => {
  const a = ["a", "b", "c", "d", "e"], b = ["a", "f", "g", "h", "i"];
  const us = { 10: a, 20: a, 30: b, 40: a };
  const rest = { 10: a, 20: a, 30: b, 40: ["a"] };
  const r = measure({ us, rest }, mapped, view);
  assert.equal(r.common, 3);
  assert.equal(r.comparable, 2);
  assert.equal(r.overlap, 1);
  assert.equal(r.directions.us.matched_n, 2);
});
