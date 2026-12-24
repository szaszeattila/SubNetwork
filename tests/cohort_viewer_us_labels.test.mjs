// D29 (docs/COHORT-2.md): FDA's drug labels as a second approval source beside
// ChEMBL - what the page says where a label names a condition, where it does
// not, and that ChEMBL's own record is never overwritten or hidden.
import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { loadViewer, buildData, molecule } from "./cohort_harness.mjs";

const SET = "3fbc4abf-0f3a-4a1f-92e7-3c21b3a9a000";
const label = (id, heading, names, words, others) =>
  [id, heading, names, words || null, SET, "NDA000001", others || null];
const ATC = (id, heading) => [id, heading, "Approved", "core", 1, null, "atc", null,
                              "N05A (antipsychotics)"];

function viewer(rows, labels, over, meta) {
  return loadViewer(buildData({
    molecules: [molecule(Object.assign({ id: 1, name: "DRUG", max_phase: 4 }, over))],
    indications: rows ? { 1: rows } : {},
    us_labels: labels ? { 1: labels } : null,
    meta: meta || {},
  }));
}
const list = (v) => v.indicationsHTML(v.lookupMolecule(1));

describe("a label that names the condition (D29)", () => {
  const words = "treatment of schizophrenia";

  test("turns a WHO-class-only row into an approval, linked and in the label's words", () => {
    const v = viewer([ATC("D1", "Psychotic Disorders")], [label("D1", "Psychotic Disorders", 1, words)]);
    const h = list(v);
    assert.match(h, /Approved \(US label\)<\/span>/);
    assert.ok(!/WHO drug class only/.test(h));
    assert.match(h, new RegExp('href="https://dailymed[^"]*' + SET + '"[^>]*>FDA label</a>: “treatment of schizophrenia”'));
    // ChEMBL's own ground is still told.
    assert.match(h, /title="Source: an FDA-approved drug label\. ChEMBL&#39;s only source: WHO ATC class N05A/);
  });

  test("raises a lower phase and says what ChEMBL records", () => {
    const v = viewer([["D1", "Pain", "Phase 3", "core", 1, ["NCT1"]]], [label("D1", "Pain", 1, words)],
                     { max_phase: 3 });
    assert.match(list(v), /ChEMBL records phase 3">Approved \(US label\)</);
    assert.match(v.showMolecule(v.lookupMolecule(1)), /Approved for<[^]*?>Pain<\/a>\.<\/div>/);
    assert.match(v.showMolecule(v.lookupMolecule(1)), /approved, per its US label/);
  });

  test("adds a condition ChEMBL has no row for, and says so", () => {
    const v = viewer(null, [label("D9", "Acute Pain", 1, words)], { max_phase: 3 });
    const h = list(v);
    assert.match(h, /Acute Pain<\/a> <span[^>]*ChEMBL has no record for this condition[^>]*>Approved \(US label\)/);
    assert.match(h, /From US drug labels; ChEMBL has no brain or pain condition for it\./);
    const c = v.lookupCondition("D9");
    assert.equal(c.rows.length, 1);
    assert.match(v.showCondition(c), /Approved for it \(1\)/);
    assert.match(v.showCondition(c), /US label · /);
    assert.match(v.searchResultsHTML(v.searchCatalogue("acute pain")), /1 molecule · 1 approved for it/);
  });

  test("an added condition is not counted among ChEMBL's", () => {
    const v = viewer([["D1", "Pain", "Approved", "core", 1, null, "label"]],
                     [label("D9", "Acute Pain", 1, words)], { n_indications_chembl: 7 });
    assert.match(list(v), /only: 1 of ChEMBL&?#?3?9?;?'?s 7, and 1 from US drug labels\./);
  });

  test("an approval of a combination names the other drug wherever it is said", () => {
    const v = viewer([["D1", "Schizophrenia", "Phase 3", "core", 1]],
                     [label("D1", "Schizophrenia", 1, words, "trospium|other")], { max_phase: 3 });
    assert.match(list(v), /Approved with trospium and other \(US label\)/);
    assert.match(v.showMolecule(v.lookupMolecule(1)), />Schizophrenia<\/a> \(with trospium and other\)\./);
    assert.match(v.showCondition(v.lookupCondition("D1")), /US label, with trospium and other · /);
  });

  test("changes nothing where ChEMBL already cites a source of its own", () => {
    const rows = [["D1", "Pain", "Approved", "core", 1, null, "regulator"]];
    assert.equal(list(viewer(rows, [label("D1", "Pain", 1, words)])), list(viewer(rows, null)));
  });
});

describe("a label that does not name it (D29)", () => {
  test("is said as the label's silence, never as not approved", () => {
    const v = viewer([ATC("D1", "ADHD")], [label("D1", "ADHD", 0)]);
    const h = list(v);
    assert.match(h, />WHO drug class only<\/span>/);
    assert.match(h, new RegExp("The <a [^>]*" + SET + "[^>]*>FDA label</a> doesn't list this condition\\."));
    assert.ok(!/not approved/i.test(h));
    assert.match(v.showCondition(v.lookupCondition("D1")), /WHO drug class only<[^]*?\(1\)/);
  });

  test("adds no row and touches no other", () => {
    const rows = [["D1", "Pain", "Phase 2", "core", 1]];
    assert.equal(list(viewer(rows, [label("D1", "Pain", 0), label("D5", "ADHD", 0)])),
                 list(viewer(rows, null)));
  });
});

describe("the labels as a source", () => {
  test("their words are escaped", () => {
    const h = list(viewer([ATC("D1", "Pain")], [label("D1", "Pain", 1, "<img src=x onerror=1>", "<b>x</b>")]));
    assert.ok(!/<img|<b>x/.test(h));
    assert.match(h, /&lt;img src=x/);
  });

  test("About credits openFDA with the export's date, and only when it is there", () => {
    const meta = { fda_indications: JSON.stringify({ export_date: "2026-12-24" }) };
    const rows = [ATC("D1", "Pain")];
    assert.match(viewer(rows, [label("D1", "Pain", 1, "pain")], {}, meta).aboutSourcesHTML(),
                 /openFDA<\/a>'s drug labels, export of 2026-12-24/);
    assert.ok(!/openFDA/.test(viewer(rows, null).aboutSourcesHTML()));
  });
});
