// What the panels say and how they are laid out, after the 2026-12-24 review of
// their wording: one protein counted once, one measurement not called a median,
// a summary only of what a molecule is approved for, inconclusive results said
// in words, and two molecules side by side.
//
//   node --test "tests/*.test.mjs"

import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { buildData, buildShard, claim, endpoint, loadViewer, molecule, observation, study,
         target } from "./cohort_harness.mjs";

const human = { accession: "P1", gene_symbol: "GENEA", description: "Protein A" };
const rat = { accession: "P2", gene_symbol: "Genea", description: "Protein A" };

function twoSpecies(claims, over = {}) {
  return buildData(Object.assign({
    molecules: [molecule({ id: 1, name: "ALPHA" }), molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
                molecule({ id: 3, chembl_id: "C3", name: "GAMMA" })],
    targets: [
      target({ chembl_id: "TH", name: "Protein A", components: [human] }),
      target({ chembl_id: "TR", name: "Protein A", organism: "Rattus norvegicus", tax_id: 10116,
               human_orthologue: "P1", components: [rat] }),
    ],
    claims,
  }, over));
}

describe("a class or condition counts a protein once, whatever species it was recorded in", () => {
  test("two species' records are one shared target, reached by the union of their molecules", () => {
    // Xanthines listed "Adenosine receptor A1" four times, at 6, 4, 3 and 3 of
    // its 13 molecules, where 7 act on it.
    const v = loadViewer(twoSpecies([
      claim({ id: 1, molecule: 1, target: "TH" }), claim({ id: 2, molecule: 2, target: "TH" }),
      claim({ id: 3, molecule: 2, target: "TR" }), claim({ id: 4, molecule: 3, target: "TR" }),
    ]));
    const h = v.sharedTargetsHTML(new Set([1, 2, 3]), "x", "class_targets");
    assert.equal((h.match(/data-select="target"/g) || []).length, 1);
    assert.match(h, /GENEA · Protein A<div class="small muted">3 of these 3 molecules · 3 in the whole catalogue/);
  });

  test("a protein each molecule meets in a different species is shared", () => {
    const v = loadViewer(twoSpecies([claim({ id: 1, molecule: 1, target: "TH" }),
                                     claim({ id: 2, molecule: 2, target: "TR" })]));
    assert.match(v.sharedTargetsHTML(new Set([1, 2]), "x", "class_targets"), /2 of these 2 molecules/);
  });
});

describe("a value says what it is made of", () => {
  test("one measurement is not a median", () => {
    const v = loadViewer();
    const e = endpoint({ n_measurements: 1, n_publications: 1, median_nm: 29000 });
    assert.equal(v.valuePhrase(e, "Ki"), "Ki 29.0 µM (one measurement)");
    assert.equal(v.valuePhrase(Object.assign({}, e, { n_publications: 0 }), "Ki"),
                 "Ki 29.0 µM (one measurement, not from a published paper)");
    assert.equal(v.valuePhrase(Object.assign({}, e, { n_measurements: 12, n_publications: 11 }), "Ki"),
                 "Ki 29.0 µM, median of 12 measurements in 11 papers");
  });

  test("studies are named as papers only where they are", () => {
    const v = loadViewer();
    assert.equal(v.studiesPhrase({ n_studies: 15, n_publications: 15 }), "15 papers");
    assert.equal(v.studiesPhrase({ n_studies: 3, n_publications: 2 }), "3 studies, 2 of them papers");
    assert.equal(v.studiesPhrase({ n_studies: 1, n_publications: 0 }), "1 study, not a published paper");
  });
});

describe("the molecule panel's summary is what it is approved for, and nothing else", () => {
  const panel = (over, indications) => {
    const v = loadViewer(buildData({ molecules: [molecule(Object.assign({ id: 1 }, over))],
                                     indications: { 1: indications || [] } }));
    return v.showMolecule(v.lookupMolecule(1));
  };

  test("an approval read off the WHO's drug class is never put with the rest (D24)", () => {
    const h = panel({ max_phase: 4 }, [["D1", "Pain", "Approved", "core", 1, null, "regulator"],
                                       ["D2", "Migraine", "Approved", "core", 1, null, "regulator"],
                                       ["D3", "ADHD", "Approved", "core", 1, null, "atc"]]);
    const line = h.slice(h.indexOf('class="summary-line"'), h.indexOf("</div>", h.indexOf('class="summary-line"')));
    assert.match(line, /Approved for<.*>Migraine<\/a> and <a .*>Pain<\/a>\. By WHO drug class only: <a .*>ADHD<\/a>\.$/);
    assert.match(panel({ max_phase: 4 }, [["D3", "ADHD", "Approved", "core", 1, null, "atc"]]),
                 />ADHD<\/a>, by WHO drug class only\.<\/div>/);
  });

  test("a condition outside the page's scope sits in the same list, before the WHO-class ones", () => {
    const h = panel({ max_phase: 4, approved_elsewhere: "Apnea" },
                    [["D1", "Pain", "Approved", "core", 1, null, "label"],
                     ["D3", "ADHD", "Approved", "core", 1, null, "atc"]]);
    assert.match(h, />Pain<\/a> and Apnea\. By WHO drug class only: <a [^>]*>ADHD<\/a>\.<\/div>/);
    assert.ok(!/outside brain and pain/i.test(h));
    assert.match(panel({ max_phase: 4, approved_elsewhere: "Apnea" },
                       [["D3", "ADHD", "Approved", "core", 1, null, "atc"]]),
                 /<\/span> Apnea\. By WHO drug class only: <a [^>]*>ADHD<\/a>\.<\/div>/);
  });

  test("a general condition is named once, with its kinds beside it", () => {
    // MeSH writes a kind back to front, so naproxen read "Arthritis, Arthritis,
    // Gouty, Arthritis, Juvenile and 12 more" (2026-12-24, reported by the user).
    const h = panel({ max_phase: 4, approved_elsewhere: "Arthritis|Arthritis, Gouty|" +
      "Arthritis, Juvenile|Arthritis, Rheumatoid|Bursitis|Fever|Spondylitis|Spondylitis, Ankylosing" });
    assert.match(h, /<\/span> Arthritis \(including Gouty, Juvenile and Rheumatoid\), Bursitis, Fever and /);
    // The rest are counted in conditions, not in names, and the hover reads the same way.
    assert.match(h, /<span title="Arthritis \(including Gouty, Juvenile and Rheumatoid\), Bursitis, Fever, Spondylitis \(including Ankylosing\)">2 more<\/span>\.<\/div>/);
  });

  test("kinds never claim the general condition, and one alone reads in plain order", () => {
    assert.match(panel({ max_phase: 4, approved_elsewhere: "Arthritis, Gouty|Arthritis, Rheumatoid" }),
                 /<\/span> Arthritis \(Gouty and Rheumatoid\)\.<\/div>/);
    assert.match(panel({ max_phase: 4, approved_elsewhere: "Rhinitis, Allergic, Seasonal" }),
                 /<\/span> Seasonal Allergic Rhinitis\.<\/div>/);
  });

  test("a kind keeps its own link, and a WHO-class one is never folded into an approval", () => {
    const h = panel({ max_phase: 4 }, [["D1", "Depressive Disorder", "Approved", "core", 1, null, "label"],
                                       ["D2", "Depressive Disorder, Major", "Approved", "core", 1, null, "label"],
                                       ["D3", "Depressive Disorder, Treatment-Resistant", "Approved", "core", 1, null, "atc"]]);
    assert.match(h, /data-id="D1">Depressive Disorder<\/a> \(including <a [^>]*data-id="D2">Major<\/a>\)\. By WHO drug class only: <a [^>]*data-id="D3">Treatment-Resistant Depressive Disorder<\/a>\.<\/div>/);
  });

  test("a molecule approved for nothing has no summary and is not told so", () => {
    for (const p of [-1, 0, 1, 2, 3, null]) {
      const h = panel({ max_phase: p }, [["D1", "Pain", "Phase 2", "core", 1]]);
      assert.ok(!/summary-line|not approved/i.test(h), String(p));
    }
    assert.match(panel({ max_phase: -1 }), /phase not recorded/);
  });

  test("no sentence says what it does: recorded actions stay in the claims", () => {
    const v = loadViewer(buildData({
      molecules: [molecule({ id: 1, max_phase: 4, approved_elsewhere: "Anxiety" })],
      targets: [target({ chembl_id: "T" })],
      claims: [claim({ id: 1, molecule: 1, target: "T", role: "curated", curated_support: 1,
                       multiple_study_support: 0, action_type: "ANTAGONIST", endpoints: [],
                       supporting_endpoint_class: null })],
    }));
    assert.ok(!/antagonist/i.test(v.approvalSummaryHTML(v.lookupMolecule(1))));
  });

  test("the codes and the formula are folded under Identifiers", () => {
    const h = panel({ molecular_formula: "C8H10N4O2", atc_level5: "N06BC01" });
    const at = h.indexOf('data-fold="identifiers"');
    assert.ok(at > 0 && h.indexOf("C8H10N4O2") > at && h.indexOf("N06BC01") > at);
    assert.ok(!/<details class="section" open><summary[^>]*data-fold="identifiers"/.test(h));
  });
});

describe("the target panel", () => {
  test("lists components only where there are several", () => {
    const v = loadViewer(buildData({ targets: [
      target({ chembl_id: "T1", components: [human] }),
      target({ chembl_id: "T2", target_type: "PROTEIN COMPLEX", components: [human, rat] })] }));
    assert.ok(!/Components/.test(v.showTarget(v.lookupTarget("T1"))));
    assert.match(v.showTarget(v.lookupTarget("T2")), /Components<[^]*?\(2\)/);
  });

  test("gives the protein class as ChEMBL's, and no row where ChEMBL has none", () => {
    const of = (...classes) => {
      const v = loadViewer(buildData({ targets: [target({ chembl_id: "T1",
        target_type: classes.length > 1 ? "PROTEIN COMPLEX" : "SINGLE PROTEIN",
        components: classes.map((c, i) => ({ accession: "P" + i, gene_symbol: "G" + i, protein_class: c })) })] }));
      return v.showTarget(v.lookupTarget("T1"));
    };
    assert.match(of("Membrane receptor > Family A G protein-coupled receptor"),
                 />Protein class \(ChEMBL\)<.*<td>Membrane receptor › Family A G protein-coupled receptor<\/td>/);
    // A class that only repeats the start of a longer one adds nothing.
    assert.match(of("Enzyme|Enzyme > Lyase"), /<td>Enzyme › Lyase<\/td>/);
    assert.match(of("Enzyme > Kinase", "Other cytosolic protein"),
                 /<td>Enzyme › Kinase; Other cytosolic protein<\/td>/);
    for (const none of [null, "Unclassified protein"]) assert.ok(!/Protein class/.test(of(none)));
    assert.match(of("<b>x</b>"), /&lt;b&gt;x/);
  });

  test("a protein in several species gives the human record's class", () => {
    const v = loadViewer(buildData({ targets: [
      target({ chembl_id: "TH", components: [{ ...human, protein_class: "Enzyme > Kinase" }] }),
      target({ chembl_id: "TR", organism: "Rattus norvegicus", human_orthologue: human.accession,
               components: [{ ...rat, protein_class: "Enzyme > Transferase" }] })] }));
    const h = v.showTarget(v.lookupTarget("TR"));
    assert.match(h, /<td>Enzyme › Kinase<\/td>/);
    assert.ok(!/Transferase/.test(h));
  });
});

describe("not directly human is said once, where the species is", () => {
  test("a non-human record's claims carry no pill of their own; a human record's name the reason", () => {
    const v = loadViewer(twoSpecies([
      claim({ id: 1, molecule: 1, target: "TR", basis: "broader", assignment_classes: "nonhuman" }),
      claim({ id: 2, molecule: 1, target: "TR", role: "functional", basis: "broader", assignment_classes: "nonhuman" }),
      claim({ id: 3, molecule: 1, target: "TH", basis: "broader", assignment_classes: "homologous|human_variant" }),
    ]));
    const by = (id) => v.allClaims().find((c) => c.id === id);
    assert.equal(v.basisPill(by(1)), "");
    assert.match(v.basisPill(by(3)), />related protein<.*>mutant protein</);
    v.setClaimGrouping("tier");
    assert.equal((v.showTarget(v.lookupTarget("TH")).match(/>not directly human</g) || []).length, 1);
    // Broader with no reason the page knows still says that much.
    assert.match(v.basisPill({ basis: "broader", target: "TH", assignment_classes: "curated" }),
                 />not directly human</);
  });
});

describe("the interaction panel", () => {
  const v = loadViewer(twoSpecies([claim({ id: 1, molecule: 1, target: "TH" }),
                                   claim({ id: 2, molecule: 1, target: "TH", role: "functional" })]));
  const h = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TH"), null);

  test("both ends open from its title, and there is no section for them", () => {
    assert.match(h, /^<h3><a [^>]*data-select="molecule" data-id="1">ALPHA<\/a> → <a [^>]*data-select="target" data-id="TH">/);
    assert.ok(!/Either end/.test(h));
  });
});

describe("inconclusive results say what was found", () => {
  const v = loadViewer();
  const finding = (over) => v.inconclusiveFinding(observation(Object.assign({
    standard_type: "IC50", standard_relation: null, standard_value: null, standard_units: null,
    value_nm: null, value_status: "unresolved", activity_comment: null }, over)));

  test("a limit, a screen that found little, and a comment in ChEMBL's words", () => {
    const bound = { value_status: "bound", standard_value: 10000, standard_units: "nM" };
    assert.equal(finding(Object.assign({ standard_relation: ">" }, bound)), "no effect up to 10 µM");
    assert.equal(finding(Object.assign({ standard_relation: "<" }, bound)), "stronger than 10 µM");
    assert.equal(finding({ activity_comment: "Inhibition < 50% @ 10 uM and thus dose-reponse curve not measured" }),
                 "under 50% inhibition at 10 µM");
    assert.equal(finding({ activity_comment: "Not Active" }), "“Not Active”");
    assert.equal(finding({}), "no IC50 value recorded");
    assert.equal(finding({ standard_value: 12, standard_units: "%" }), "12 %, not usable as recorded");
  });

  function limited() {
    const data = twoSpecies([claim({ id: 1, molecule: 1, target: "TH" })]);
    const w = loadViewer(data);
    w.lookupMolecule(1).n_claims_limited = 1;
    return w;
  }
  const shard = () => buildShard({
    molecule: 1, studies: [study({})],
    observations: ["IC50", "Ki"].map((t, i) => observation({
      activity_id: i + 1, claim_id: 9, molecule: 1, study: 0, standard_type: t, standard_relation: ">",
      standard_value: 10000, standard_units: "nM", value_status: "bound", value_nm: null, counted: 0 })),
    claims: [claim({ id: 9, molecule: 1, target: "TR", tier: "limited_or_unresolved",
                     tier_reason: "censored_only", multiple_study_support: 0, n_measurements: 0,
                     supporting_endpoint_class: null, endpoints: [] })],
  });

  test("the list is in the molecule's panel, and one finding made two ways is said once", () => {
    const w = limited();
    assert.match(w.showMolecule(w.lookupMolecule(1)), /Inconclusive results<[^]*?\(1\)<\/summary>[^]*?Loading…/);
    w.registerEvidence(shard());
    const h = w.showMolecule(w.lookupMolecule(1));
    const list = h.slice(h.indexOf('data-fold="inconclusive"'));
    assert.match(list, /data-other="TR"[^>]*>Protein A <span class="muted">\(rat\)<\/span>/);
    assert.match(list, /: no effect up to 10 µM \(IC50, Ki\)/);
    assert.ok(!/Loading/.test(list));
  });

  test("its evidence file is asked for only once the section is open", () => {
    const w = limited();
    w.select("molecule", 1);
    w.registerEvidence(shard());
    const detail = w.document.getElementById("detail");
    detail.innerHTML = "SENTINEL";
    assert.equal(w.sectionOpen("inconclusive", false), false);
    // Opening it asks for the file, and the file draws the list when it lands.
    const x = limited();
    x.setSectionOpen("inconclusive", true);
    x.select("molecule", 1);
    x.registerEvidence(shard());
    assert.match(x.document.getElementById("detail").innerHTML, /no effect up to 10 µM/);
  });

  test("a comment from the source is escaped (invariant 11)", () => {
    const w = limited();
    const s = shard();
    w.registerEvidence(s);
    const ev = w.evidenceFor(1);
    ev.byClaim.get(9)[0].value_status = "unresolved";
    ev.byClaim.get(9)[0].standard_value = null;
    ev.byClaim.get(9)[0].activity_comment = "<img src=x>";
    assert.match(w.inconclusiveHTML(w.lookupMolecule(1), ev), /&lt;img src=x&gt;/);
  });
});

describe("a pair is read side by side", () => {
  const curated = (over) => claim(Object.assign({ role: "curated", tier_reason: "curated_support",
    curated_support: 1, multiple_study_support: 0, endpoints: [], supporting_endpoint_class: null,
    n_measurements: 0, n_studies: 0, n_publications: 0 }, over));
  const v = loadViewer(twoSpecies([
    curated({ id: 1, molecule: 1, target: "TH", action_type: "AGONIST" }),
    claim({ id: 2, molecule: 1, target: "TR", role: "functional", assay_actions: [["AGONIST", 3]] }),
    claim({ id: 3, molecule: 2, target: "TH" }),
    claim({ id: 4, molecule: 2, target: "TR" }),
  ]));
  const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));

  test("each row names what is recorded for each molecule, by source, or that nothing is", () => {
    assert.match(h, /Recorded for ALPHA<[^]*Recorded for BETA</);
    assert.match(h, /<div>Agonist <span class="muted">ChEMBL and 3 functional studies<\/span><\/div><\/span><span><span class="muted">Effect not recorded<\/span><\/span>/);
  });

  test("every claim row under it is under its molecule's name, and SINGLE PROTEIN is not repeated", () => {
    const rows = h.split('class="row-item').slice(1);
    assert.equal(rows.length, 4);
    for (const r of rows) assert.match(r, /ALPHA|BETA/);
    assert.ok(!/SINGLE PROTEIN/.test(h));
    assert.ok(!/on its own<\/a>|Open ALPHA/.test(h));
  });

  test("a family row marked opposite shows both actions, naming where each is", () => {
    // The mark over "effect not recorded" twice would announce a disagreement
    // and show none.
    const fam = [human, { accession: "P9", gene_symbol: "GENEB", description: "B" }];
    const w = loadViewer(buildData({
      molecules: [molecule({ id: 1, name: "ALPHA" }), molecule({ id: 2, chembl_id: "C2", name: "BETA" })],
      targets: [target({ chembl_id: "TH", name: "Protein A", components: [human] }),
                target({ chembl_id: "TF", name: "Family", target_type: "PROTEIN FAMILY", components: fam })],
      claims: [curated({ id: 1, molecule: 1, target: "TH", action_type: "AGONIST" }),
               claim({ id: 2, molecule: 1, target: "TF" }),
               curated({ id: 3, molecule: 2, target: "TF", action_type: "ANTAGONIST" })],
    }));
    const p = w.showPair(w.lookupMolecule(1), w.lookupMolecule(2));
    assert.match(p, /<span class="pill warn">opposite<\/span>/);
    assert.match(p, /<div>Agonist <span class="muted">ChEMBL, for Protein A<\/span><\/div>/);
    assert.match(p, /<div>Antagonist <span class="muted">ChEMBL<\/span><\/div>/);
  });
});

describe("the two buttons do two things", () => {
  test("Reset filters keeps the selection and the search, and is off when there is nothing to reset", () => {
    const v = loadViewer(twoSpecies([claim({ id: 1, molecule: 1, target: "TH" })]));
    v.select("molecule", 1);
    const reset = v.document.getElementById("reset-btn");
    v.renderControls();
    assert.equal(reset.disabled, true);
    for (const [k, value] of [["tier", "supported"], ["mechanism", ["ANTAGONIST"]]]) {
      v.setFilter(k, value);
      v.renderControls();
      assert.equal(reset.disabled, false, k);
      v.resetFilters();
      v.renderControls();
      assert.equal(reset.disabled, true, k);
    }
    assert.equal(v.getSelection().id, 1);
  });

  test("the search box promises only what it finds", () => {
    const v = loadViewer(twoSpecies([]));
    assert.ok(!("claims" in v.searchCatalogue("protein")));
  });
});

describe("the Action control folds the rarer actions", () => {
  const NAMES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
  // A has ten claims, B nine, and so on down to J with one.
  const view = (names = NAMES) => {
    const claims = [], molecules = [];
    names.forEach((a, i) => {
      for (let n = 0; n < names.length - i; n++) {
        const id = claims.length + 1;
        molecules.push(molecule({ id, chembl_id: "CHEMBL" + id, name: "M" + id }));
        claims.push(claim({ id, molecule: id, target: "T", role: "curated", curated_support: 1,
                            multiple_study_support: 0, action_type: a, endpoints: [],
                            supporting_endpoint_class: null }));
      }
    });
    return loadViewer(buildData({ molecules, targets: [target({ chembl_id: "T" })], claims }));
  };
  const shown = (v) => [...v.filtersHTML().matchAll(/data-filter="mechanism" data-value="([A-J])"/g)]
    .map((m) => m[1]).join("");
  const toggle = { target: { closest: (s) => (s === "[data-rare-actions]" ? {} : null) } };

  test("the seven commonest show, the rest behind one button that filters nothing", () => {
    const v = view();
    assert.equal(shown(v), "ABCDEFG");
    assert.match(v.filtersHTML(), /data-rare-actions aria-expanded="false">3 more ▸</);
    const before = JSON.stringify(v.getFilters());
    v.onFilterClick(toggle);
    assert.equal(shown(v), "ABCDEFGHIJ");
    assert.match(v.filtersHTML(), /data-rare-actions aria-expanded="true">Fewer ▴</);
    assert.equal(JSON.stringify(v.getFilters()), before);
    assert.equal(v.getBusy(), "");
    v.onFilterClick(toggle);
    assert.equal(shown(v), "ABCDEFG");
  });

  test("a picked action is never folded away", () => {
    const v = view();
    v.toggleMechanism("J");
    assert.equal(shown(v), "ABCDEFGJ");
    assert.match(v.filtersHTML(), />2 more ▸</);
  });

  test("a single leftover is shown rather than folded", () => {
    const v = view(NAMES.slice(0, 8));
    assert.equal(shown(v), "ABCDEFGH");
    assert.ok(!/data-rare-actions/.test(v.filtersHTML()));
  });
});
