import test from "node:test";
import assert from "node:assert/strict";
import { buildData, buildGtopdb, claim, GTOPDB_FILE, molecule, target, withGtopdbFile }
  from "./cohort_harness.mjs";
import { loadViewer, ndcgAt } from "../analysis/similarity_harness/harness.mjs";
import { evidencePayload } from "../analysis/similarity_harness/evidence.mjs";
import { compareSources, matchedCandidates } from "../analysis/answer_keys/evidence_split.mjs";

function example() {
  const molecules = [1, 2, 3].map((id) => molecule({ id, chembl_id: "CHEMBL" + id }));
  const targets = ["T1", "T2"].map((id) =>
    target({ chembl_id: id, components: [{ accession: "P" + id }] }));
  const curated = { curated_support: 1, multiple_study_support: 0, endpoints: [], n_measurements: 0 };
  return withGtopdbFile(buildData({ molecules, targets, claims: [
    claim({ id: 1, molecule: 1, target: "T1" }),
    claim({ id: 2, molecule: 2, target: "T1", role: "functional" }),
    claim({ ...curated, id: 3, molecule: 1, target: "T2", role: "curated", action_type: "AGONIST" }),
    claim({ ...curated, id: 4, molecule: 3, target: "T1", role: "curated", action_type: "AGONIST" }),
  ] }), buildGtopdb({
    claims: [claim({ ...curated, id: 5, molecule: 3, target: "T2", role: "gtopdb",
      action_type: "ANTAGONIST" })],
    actions: [
      { molecule: 1, target: "T1", action_type: "AGONIST" },
      { molecule: 2, target: "T1", action_type: "ANTAGONIST" },
      { molecule: 1, target: "T2", action_type: "AGONIST" },
    ],
  }));
}

test("measurement projection strips GtoPdb directions and rebuilds prevalence and protein breadth", () => {
  const data = example();
  const d = evidencePayload(data, "measured");
  assert.equal(d[GTOPDB_FILE], undefined);
  const measured = loadViewer(d), combined = loadViewer(evidencePayload(data, "combined"));
  assert.deepEqual(Array.from(measured.allClaims(), (c) => c.role), ["binding", "functional"]);
  assert.equal(measured.directionIndex().byMolecule.size, 0);
  assert.equal(measured.prevalenceIndex().n, 2);
  assert.equal(measured.prevalenceIndex().df.get("T1"), 2);
  assert.equal(measured.prevalenceIndex().degree.get(1), 1);
  assert.equal(measured.sharedTargets(1)[0].molecule.id, 2);
  assert.equal(measured.sharedTargets(1).length, 1);
  assert.equal(combined.directionIndex().byMolecule.size, 3);
  assert.equal(combined.prevalenceIndex().df.get("T1"), 3);
  assert.equal(combined.prevalenceIndex().degree.get(1), 2);
  assert.equal(combined.allClaims().length, 5);
});

test("curation keeps both curators, and a direction without a surviving claim creates no edge", () => {
  const curated = loadViewer(evidencePayload(example(), "curated"));
  assert.deepEqual(Array.from(curated.allClaims(), (c) => c.role), ["curated", "curated", "gtopdb"]);
  assert.equal(curated.sharedTargets(1).length, 1);
  assert.equal(curated.sharedTargets(1)[0].molecule.id, 3);
  assert.equal(curated.sharedTargets(2).length, 0);
  assert.equal(curated.directionIndex().byMolecule.has(2), false);
  assert.equal(curated.directionIndex().byMolecule.get(1).has("PT1"), false);
  assert.equal(curated.directionIndex().byMolecule.get(1).has("PT2"), true);
});

test("a stale sidecar, unknown role, cross-source flag or unknown mode cannot silently change the split", () => {
  const data = example();
  assert.throws(() => evidencePayload(data, "none"), /--evidence/);
  data[GTOPDB_FILE].generated = "yesterday";
  assert.throws(() => evidencePayload(data, "measured"), /matching/);
  const mixed = example();
  mixed.claims[0][mixed.fields.claims.indexOf("curated_support")] = 1;
  assert.throws(() => evidencePayload(mixed, "curated"), /Mixed/);
  const unknown = example();
  unknown.claims[0][unknown.fields.claims.indexOf("role")] = "other";
  assert.throws(() => evidencePayload(unknown, "measured"), /Unexpected/);
});

const key = { name: "toy", labelled: [1, 2, 3, 4, 5],
  ingredientOf: new Map([1, 2, 3, 4, 5].map((i) => [i, String(i)])),
  peersOf: () => new Set([6, 7]), gain: (_, peers, m) => peers.has(m) ? 1 : m === 8 ? 0.5 : 0 };
const view = (lists) => ({ sharedTargets: (q) => (lists[q] || []).map((id) => ({ molecule: { id } })) });

test("reachability partitions the fixed questions, including cross-source-only matches", () => {
  const views = { combined: view({ 1: [6, 7], 2: [6], 3: [7], 4: [6] }),
    measured: view({ 1: [6], 2: [6] }), curated: view({ 1: [7], 3: [7] }) };
  const r = compareSources(key, views, key.ingredientOf);
  assert.deepEqual(r.reach, { both: ["1"], measured_only: ["2"], curated_only: ["3"],
    combined_only: ["4"], neither: ["5"] });
  assert.equal(r.same_questions.n, 1);
  assert.equal(r.same_candidates.n, 0);
  assert.equal(r.same_candidates.ndcg.measured, null);
  assert.throws(() => compareSources(key, { ...views, combined: view({}) }, key.ingredientOf),
    /lost question/);
});

test("intersect before truncating, keep half credit and exclude lists where every candidate is a peer", () => {
  const filler = Array.from({ length: 12 }, (_, i) => 100 + i);
  const r = matchedCandidates(key, {
    combined: view({ 1: [...filler, 8, 6, 9], 2: [6, 7] }),
    measured: view({ 1: [9, 6, 8], 2: [7, 6] }),
    curated: view({ 1: [6, 8, 9], 2: [6] }),
  });
  assert.equal(r.n, 1);
  assert.equal(r.excluded_all_full, 1);
  assert.equal(r.median_candidates, 3);
  assert.equal(r.ndcg.combined, ndcgAt([0.5, 1, 0], 10));
  assert.equal(r.ndcg.curated, 1);
  assert.equal(r.ndcg.measured, ndcgAt([0, 1, 0.5], 10));
  assert.ok(r.measured_minus_combined.delta < 0);
});
