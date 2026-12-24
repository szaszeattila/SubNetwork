// Directions a measured claim's row names (D28, 2026-11-11).
//
// What is locked in: where GtoPdb gives an action at a pair, or ChEMBL labels a
// functional assay's result there, the measured claims at that pair name the
// direction and its source instead of reading "no direction". A functional
// claim's own label also sorts it under that action's heading, and the
// mechanism filter keeps what the heading lists (the user's call, 2026-11-11).
// No tier, no line colour and no D15 opposition reads it (whether either of the
// last two should is open in docs/COHORT-2.md, D28).
//
// Run with: node --test tests/cohort_viewer_directions.test.mjs

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { loadViewer, plain, buildData, buildGtopdb, withGtopdbFile, molecule, target, claim,
         endpoint, observation } from "./cohort_harness.mjs";

const D2 = { accession: "P14416", gene_symbol: "DRD2", description: "Dopamine D2 receptor" };

// Two molecules at one protein, each with a binding claim and a functional one;
// molecule 1's functional result is labelled ANTAGONIST in two studies,
// molecule 2's AGONIST in one.
function labelled() {
  const functional = (over) => claim(Object.assign({
    role: "functional", tier: "preliminary", tier_reason: "one_publication",
    multiple_study_support: 0, supporting_endpoint_class: null,
    endpoints: [endpoint({ endpoint_class: "functional:IC50", supported: 0 })],
  }, over));
  return buildData({
    molecules: [
      molecule({ id: 1, chembl_id: "CHEMBL1", name: "BLOCKER ONE" }),
      molecule({ id: 2, chembl_id: "CHEMBL2", name: "AGONIST TWO" }),
    ],
    targets: [target({ chembl_id: "T_D2", name: "Dopamine D2 receptor", components: [D2] })],
    claims: [
      claim({ id: 1, molecule: 1, target: "T_D2" }),
      functional({ id: 2, molecule: 1, target: "T_D2", assay_actions: [["ANTAGONIST", 2]] }),
      claim({ id: 3, molecule: 2, target: "T_D2" }),
      functional({ id: 4, molecule: 2, target: "T_D2", assay_actions: [["AGONIST", 1]] }),
    ],
  });
}

describe("a measured claim names the pair's direction and its source", () => {
  test("a functional-assay label is named on the binding and the functional row", () => {
    const v = loadViewer(labelled());
    const binding = v.allClaims().find((c) => c.id === 1);
    const functional = v.allClaims().find((c) => c.id === 2);
    for (const c of [binding, functional]) {
      assert.match(v.claimDetail(c),
        /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per 2 functional studies$/);
    }
    assert.match(v.claimDetail(v.allClaims().find((c) => c.id === 3)), /Agonist<span class="help-text">[^<]+<\/span><\/span>, per 1 functional study$/);
  });

  test("GtoPdb's action at the pair is named as GtoPdb's", () => {
    const data = withGtopdbFile(labelled(), buildGtopdb({ actions: [
      { molecule: 1, target: "T_D2", action_type: "ANTAGONIST", gtp_type: "Antagonist",
        gtp_action: "Antagonist", primary_target: 0, endogenous: 0, gtp_ligand_id: 1,
        gtp_target_id: 215 },
    ], claims: [], status: {}, release: "2026.3" }));
    const v = loadViewer(data);
    const detail = v.claimDetail(v.allClaims().find((c) => c.id === 1));
    assert.match(detail, /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per GtoPdb and 2 functional studies$/);
  });

  test("ChEMBL's own curated direction at the pair is named too, once per action", () => {
    const v = loadViewer(buildData({
      molecules: [molecule({ id: 1, chembl_id: "CHEMBL1", name: "BLOCKER ONE" })],
      targets: [target({ chembl_id: "T_D2", name: "Dopamine D2 receptor", components: [D2] })],
      claims: [
        claim({ id: 1, molecule: 1, target: "T_D2" }),
        claim({ id: 2, molecule: 1, target: "T_D2", role: "curated", action_type: "ANTAGONIST",
                tier_reason: "curated_support", curated_support: 1, multiple_study_support: 0,
                endpoints: [], supporting_endpoint_class: null }),
        claim({ id: 3, molecule: 1, target: "T_D2", role: "functional",
                assay_actions: [["ANTAGONIST", 1], ["INVERSE AGONIST", 1]] }),
      ],
    }));
    const detail = v.claimDetail(v.allClaims().find((c) => c.id === 1));
    assert.match(detail, /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per ChEMBL and 1 functional study; .*Inverse agonist<span class="help-text">[^<]+<\/span><\/span>, per 1 functional study$/);
  });

  test("the headings no longer say a measured group has no direction", () => {
    const v = loadViewer(labelled());
    v.setClaimGrouping("mechanism");
    const html = v.showMolecule(v.lookupMolecule(1));
    assert.match(html, /class="claim-kind"[^\n]*?>Binding</);
    assert.doesNotMatch(html, /measured (affinity|activity), no direction/);
  });

  test("a label in a layer the basis filter hides is not named", () => {
    const broader = loadViewer(buildData({
      molecules: [molecule({ id: 1, chembl_id: "CHEMBL1", name: "X" })],
      targets: [target({ chembl_id: "T_D2", components: [D2] })],
      claims: [
        claim({ id: 1, molecule: 1, target: "T_D2" }),
        claim({ id: 2, molecule: 1, target: "T_D2", role: "functional", basis: "broader",
                assay_actions: [["AGONIST", 1]] }),
      ],
    }));
    broader.setFilter("basis", "human_direct");
    assert.equal(broader.measuredDirections(broader.allClaims()[0]).length, 0);
    broader.setFilter("basis", "all");
    assert.equal(broader.measuredDirections(broader.allClaims()[0]).length, 1);
  });
});

describe("a functional claim sits under the action its assay label gives", () => {
  // 2026-11-11, the user's call: caffeine's functional ANTAGONIST results
  // belong under Antagonist, and the mechanism filter keeps what the heading
  // lists.
  test("it is grouped under that action, and its row says it was functional", () => {
    const v = loadViewer(labelled());
    const groups = v.claimGroups(v.moleculeClaims(1), "mechanism");
    assert.deepEqual(plain(groups.map((g) => [g.heading, g.rows.map((c) => [c.role, c.id])])),
      [["Antagonist", [["functional", 2]]], ["Effect not recorded", [["binding", 1]]]]);
    const byId = (id) => v.allClaims().find((c) => c.id === id);
    // The line's own label says the kind of claim; the action is named with
    // whose it is, one phrase for every heading (2026-12-24).
    const under = v.claimDetail(byId(2), true, "ANTAGONIST");
    assert.doesNotMatch(under, /^functional · /);
    assert.match(under, /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per 2 functional studies$/);
    // Under Effect not recorded, a direction from elsewhere at the pair is still named.
    assert.match(v.claimDetail(byId(1), true, null), /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per 2 functional studies/);
  });

  test("a claim with two labels is under both, as the filter keeps it for either", () => {
    const v = loadViewer(buildData({
      molecules: [molecule({ id: 1, chembl_id: "CHEMBL1", name: "X" })],
      targets: [target({ chembl_id: "T_D2", components: [D2] })],
      claims: [claim({ id: 1, molecule: 1, target: "T_D2", role: "functional",
                       assay_actions: [["ANTAGONIST", 2], ["INVERSE AGONIST", 1]] })],
    }));
    const headings = v.claimGroups(v.moleculeClaims(1), "mechanism").map((g) => g.heading);
    assert.deepEqual(plain(headings), ["Antagonist", "Inverse agonist"]);
    // Under one, the row names that one first and the other after it.
    assert.match(v.claimDetail(v.allClaims()[0], true, "ANTAGONIST"),
      /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per 2 functional studies; .*Inverse agonist<span class="help-text">[^<]+<\/span><\/span>, per 1 functional study$/);
    assert.match(v.claimDetail(v.allClaims()[0], true, "INVERSE AGONIST"),
      /Inverse agonist<span class="help-text">[^<]+<\/span><\/span>, per 1 functional study; .*Antagonist<span class="help-text">[^<]+<\/span><\/span>, per 2 functional studies$/);
    for (const token of ["ANTAGONIST", "INVERSE AGONIST"]) {
      v.resetFilters();
      v.toggleMechanism(token);
      assert.ok(v.mechanismAllowed(v.allClaims()[0]), token);
    }
  });

  test("the mechanism filter keeps it, counts it and offers its action", () => {
    const v = loadViewer(labelled());
    const counts = v.actionCounts();
    assert.deepEqual(plain(counts.rows.map((r) => r.action).sort()), ["AGONIST", "ANTAGONIST"]);
    assert.equal(counts.curated, 2);
    assert.equal(counts.uncurated, 2);
    v.toggleMechanism("ANTAGONIST");
    const byId = (id) => v.allClaims().find((c) => c.id === id);
    assert.deepEqual(plain(v.allClaims().filter(v.claimVisible).map((c) => c.id)), [2]);
    assert.equal(v.hiddenReason(byId(4)), "mechanism");
    assert.equal(v.hiddenReason(byId(1)), "mechanism_none");
  });

  test("a measured claim GtoPdb gives an action at is under that action too", () => {
    const data = withGtopdbFile(labelled(), buildGtopdb({ actions: [
      { molecule: 1, target: "T_D2", action_type: "ANTAGONIST", gtp_type: "Antagonist",
        gtp_action: "Antagonist", primary_target: 0, endogenous: 0, gtp_ligand_id: 1,
        gtp_target_id: 215 },
    ], claims: [], status: {}, release: "2026.3" }));
    const v = loadViewer(data);
    const groups = v.claimGroups(v.moleculeClaims(1), "mechanism");
    assert.deepEqual(plain(groups.map((g) => [g.heading, g.rows.map((c) => [c.role, c.id])])),
      [["Antagonist", [["binding", 1], ["functional", 2]]]]);
  });
});

describe("ChEMBL's curated action reaches the measurements beside it, as GtoPdb's does", () => {
  // 2026-12-23, the user's call. Display and the Action filter only.
  const curated = (over) => claim(Object.assign({ role: "curated", tier_reason: "curated_support",
    curated_support: 1, multiple_study_support: 0, endpoints: [], supporting_endpoint_class: null }, over));
  const viewer = (over = {}) => loadViewer(buildData({
    molecules: [molecule({ id: 1, chembl_id: "CHEMBL1", name: "X" })],
    targets: [target({ chembl_id: "T_D2", components: [D2] })],
    claims: [claim({ id: 1, molecule: 1, target: "T_D2" }),
             curated(Object.assign({ id: 2, molecule: 1, target: "T_D2", action_type: "ANTAGONIST" }, over))],
  }));
  const measured = (v) => v.allClaims().find((c) => c.id === 1);

  test("it is under that action, the filter keeps it, and its row names the curators", () => {
    const v = viewer();
    assert.deepEqual(plain(v.claimDirections(measured(v))), ["ANTAGONIST"]);
    v.setFilter("mechanism", ["ANTAGONIST"]);
    assert.equal(v.claimVisible(measured(v)), true);
    v.setFilter("mechanism", ["uncurated"]);
    assert.equal(v.claimVisible(measured(v)), false);
    assert.match(v.claimDetail(measured(v), true, "ANTAGONIST"), /Antagonist<span class="help-text">[^<]+<\/span><\/span>, per ChEMBL$/);
    // No tier moves, and it is still a measured claim.
    assert.equal(v.isCuratedRole(measured(v)), false);
    assert.ok(!measured(v).curated_support);
  });

  test("an action withheld as an error, or never named, gives none", () => {
    for (const over of [{ action_type: null },
                        { action_type: null, action_exclusion: "contradicted by its own reference" }]) {
      const v = viewer(over);
      assert.equal(v.claimDirections(measured(v)).length, 0);
    }
  });

  test("one in a layer the basis filter hides gives none, as its row says", () => {
    const v = viewer({ basis: "broader" });
    v.setFilter("basis", "human_direct");
    assert.equal(v.claimDirections(measured(v)).length, 0);
    v.setFilter("basis", "all");
    assert.equal(v.claimDirections(measured(v)).length, 1);
  });
});

describe("a functional-assay label is shown and sorted, never counted", () => {
  test("it moves no tier, no line colour and no opposition", () => {
    const plain = loadViewer(labelled());
    const v = loadViewer(labelled());
    for (const c of v.allClaims()) {
      // claimActions is what the line colour and D15 read.
      assert.equal(v.claimActions(c).length, 0);
      assert.equal(c.tier, plain.allClaims().find((p) => p.id === c.id).tier);
    }
    for (const e of v.catalogueGraph().edges) assert.equal(v.edgeActions(e).length, 0);
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_comparable, 0);       // ANTAGONIST against AGONIST, never compared
    assert.ok(!row.all_opposed);
  });

  test("a curated claim's row names no extra direction", () => {
    const v = loadViewer(labelled());
    const c = Object.assign({}, v.allClaims()[0], { role: "curated", action_type: "AGONIST" });
    assert.equal(v.measuredDirections(c).length, 0);
  });

  test("a measurement row names its functional-assay label", () => {
    const v = loadViewer(labelled());
    const html = v.observationRowHTML(observation({ assay_type: "F",
      assay_action_type: "ANTAGONIST" }), [{ study_key: "pmid:1", provenance_class: "publication" }]);
    assert.match(html, /ChEMBL&#39;s assay label<span class="help-text">[^<]+<\/span><\/span>: ANTAGONIST/);
    const none = v.observationRowHTML(observation(), [{ study_key: "pmid:1",
      provenance_class: "publication" }]);
    assert.doesNotMatch(none, /assay label/);
  });
});
