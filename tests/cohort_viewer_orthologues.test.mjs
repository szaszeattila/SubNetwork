// Tests for D20: one protein recorded once per species. ChEMBL files a
// SINGLE PROTEIN target once per organism it was assayed in, so a receptor
// studied in human and rat is two target records of one protein. A backfill
// (scripts/resolve_cohort_orthologues.py, not part of this test) matches each
// non-human SINGLE PROTEIN record to the human protein it is, by sequence,
// and exports that accession on the target as `human_orthologue`. This file
// characterises what the viewer (viz/index.html) does with that field:
// `proteinOf`/`proteinKey` fold matched records into one shared target,
// weighted by species_factor = n^0.5; prevalence stays per record; direction
// and subsumption are read at the protein rather than at the record; and the
// pair panel says so. See docs/COHORT-2.md, D20, and viz/index.html around
// `proteinOfAccession`/`proteinKey`/`SPECIES_EXPONENT`.
//
// Following the pattern in tests/cohort_viewer.test.mjs (see especially
// "an opposite is not a likeness" and "the pair panel shows the arithmetic
// behind the score"): small hand-built catalogues, read through the vm
// harness in tests/cohort_harness.mjs, nothing mocked beyond that.

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { loadViewer, buildData, buildShard, buildGtopdb, withGtopdbFile, molecule, target, claim,
         plain } from "./cohort_harness.mjs";

// The shape at the centre of D20: a mu-opioid-type receptor with a human
// record (TH, accession P1) and a rat record (TR, accession P2), the rat one
// carrying `human_orthologue: "P1"` when a match was found. Both molecules
// are curated/measured at both records, so the un-orthologued run reproduces
// the "12 shared targets that were three receptors in four species" problem
// D20 exists to fix.
function orthologueCatalogue({ withOrthologue = true, claims = null } = {}) {
  const human = { accession: "P1", gene_symbol: "OPRM1", description: "Mu-type opioid receptor" };
  const rat = { accession: "P2", gene_symbol: "Oprm1", description: "Mu-type opioid receptor" };
  return buildData({
    molecules: [
      molecule({ id: 1, name: "ALPHA" }),
      molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
    ],
    targets: [
      target({ chembl_id: "TH", name: "Mu-type opioid receptor", components: [human] }),
      target(Object.assign(
        { chembl_id: "TR", name: "Mu-type opioid receptor", organism: "Rattus norvegicus",
          tax_id: 10116, components: [rat] },
        withOrthologue ? { human_orthologue: "P1" } : {})),
    ],
    claims: claims || [
      claim({ id: 1, molecule: 1, target: "TH" }),
      claim({ id: 2, molecule: 1, target: "TR" }),
      claim({ id: 3, molecule: 2, target: "TH" }),
      claim({ id: 4, molecule: 2, target: "TR" }),
    ],
  });
}

// Two genuinely different human proteins, set up so every per-record factor
// (kind weight, evidence, prevalence) matches orthologueCatalogue()'s exactly:
// same two molecules, each target shared by both, same claim defaults. Only
// the identity of what is shared differs - one protein twice a species
// (above) versus two proteins once each (here).
function twoProteinCatalogue() {
  const px = { accession: "PX", gene_symbol: "GENEX", description: "Protein X" };
  const py = { accession: "PY", gene_symbol: "GENEY", description: "Protein Y" };
  return buildData({
    molecules: [
      molecule({ id: 1, name: "ALPHA" }),
      molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
    ],
    targets: [
      target({ chembl_id: "TX", name: "Protein X", components: [px] }),
      target({ chembl_id: "TY", name: "Protein Y", components: [py] }),
    ],
    claims: [
      claim({ id: 1, molecule: 1, target: "TX" }),
      claim({ id: 2, molecule: 1, target: "TY" }),
      claim({ id: 3, molecule: 2, target: "TX" }),
      claim({ id: 4, molecule: 2, target: "TY" }),
    ],
  });
}

describe("D20: one protein in several species folds into one shared target", () => {
  // The canvas's count is in nodes, and a protein is one node: two records of
  // one protein are one target there, and the tooltip names the records.
  test("the canvas counts a protein once, and names its records apart", () => {
    const folded = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    assert.match(folded.graphCountsHTML(), /<b>1<\/b> of 1 targets$/);
    assert.match(folded.graphCountsTitle(), /2 ChEMBL target records are 1 targets here/);
    const apart = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    assert.match(apart.graphCountsHTML(), /<b>2<\/b> of 2 targets$/);
  });

  test("a matched orthologue folds the rat record into the human one, at √2", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_shared, 1);
    assert.equal(row.n_same_protein, 1);
    assert.equal(row.n_exact, 1);

    const counted = row.shared.filter((s) => s.contribution > 0);
    assert.equal(counted.length, 1, "only the kept record scores");
    const kept = counted[0];
    assert.equal(kept.species, 2);
    assert.ok(Math.abs(kept.species_factor - Math.SQRT2) < 1e-9,
      `species_factor should be sqrt(2), got ${kept.species_factor}`);

    const folded = row.shared.find((s) => s.same_protein_as);
    assert.ok(folded, "the other species' record is kept on the pair, not dropped");
    assert.equal(folded.contribution, 0);
    assert.equal(folded.same_protein_as.chembl_id, kept.target.chembl_id);

    // raw_score is the single-record contribution (kind x evidence x
    // prevalence, read off the kept row before the species multiplier) times
    // species_factor - not the sum of both records' contributions, which
    // would be the old, unfolded behaviour.
    const singleRecordContribution = kept.kind_weight * kept.evidence * kept.prevalence;
    assert.ok(Math.abs(row.raw_score - singleRecordContribution * kept.species_factor) < 1e-9);
    assert.ok(
      Math.abs(row.raw_score - singleRecordContribution * 2) > 1e-6,
      "not double-counted as if both records scored in full");
  });

  test("without a matched orthologue, the old behaviour: two shared targets", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_shared, 2);
    assert.equal(row.n_same_protein, 0);
    assert.ok(row.shared.every((s) => !s.same_protein_as));
    assert.equal(row.shared.filter((s) => s.contribution > 0).length, 2);
  });

  test("two different proteins outscore one protein shared in two species", () => {
    // The ordering the rule exists for: two proteins is a broader overlap than
    // one protein doubly recorded, so it must score higher even though the
    // species-repeat case gets a boost of its own. Built so every per-record
    // factor (kind, evidence, prevalence) is identical between the two
    // catalogues - same two molecules, same claim defaults, same df (2 of 2
    // molecules at every target) - so the only variable is what SPECIES_EXPONENT
    // and n_shared actually differ on: sqrt(2) =~ 1.414 of one thing versus
    // 2 of two things.
    const speciesRow = loadViewer(orthologueCatalogue({ withOrthologue: true }))
      .sharedTargets(1).find((r) => r.molecule.id === 2);
    const twoProteinRow = loadViewer(twoProteinCatalogue())
      .sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(twoProteinRow.n_shared, 2);
    assert.equal(speciesRow.n_shared, 1);
    assert.ok(twoProteinRow.raw_score > speciesRow.raw_score,
      `expected two distinct proteins (${twoProteinRow.raw_score}) to outscore ` +
      `one protein in two species (${speciesRow.raw_score})`);
  });

  test("degree counts proteins, not records: two species is one thing a molecule does", () => {
    // Read off prevalenceIndex through n_mine_targets/n_their_targets, the
    // divisor's inputs (score /= sqrt(mineDeg * theirDeg)). A molecule with
    // claims at TH and TR reaches one protein, not two records.
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_mine_targets, 1);
    assert.equal(row.n_their_targets, 1);
  });
});

describe("D20: direction and subsumption are read at the protein, across species", () => {
  test("an agonist at the rat record opposes an antagonist at the matched human one", () => {
    const human = { accession: "P1", gene_symbol: "OPRM1", description: "Mu-type opioid receptor" };
    const rat = { accession: "P2", gene_symbol: "Oprm1", description: "Mu-type opioid receptor" };
    const v = loadViewer(buildData({
      molecules: [
        molecule({ id: 1, name: "ALPHA" }),
        molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
      ],
      targets: [
        target({ chembl_id: "TH", name: "Mu-type opioid receptor", components: [human] }),
        target({ chembl_id: "TR", name: "Mu-type opioid receptor", organism: "Rattus norvegicus",
                 tax_id: 10116, components: [rat], human_orthologue: "P1" }),
      ],
      claims: [
        // Both molecules need a claim at both records for TH/TR to both be
        // "shared", which is what makes their proteins comparable at all.
        claim({ id: 1, molecule: 1, target: "TH" }),
        claim({ id: 2, molecule: 1, target: "TR", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0, action_type: "AGONIST",
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
        claim({ id: 3, molecule: 2, target: "TH", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0, action_type: "ANTAGONIST",
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
        claim({ id: 4, molecule: 2, target: "TR" }),
      ],
    }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_comparable, 1,
      "one protein, curated on both sides, however far apart the two records are");
    assert.equal(row.n_opposed, 1);
    assert.equal(row.all_opposed, true);
  });

  test("the same claims with no orthologue match are not comparable at all", () => {
    // Same shape, but TR carries no human_orthologue: the rat accession is
    // its own protein by the fallback rule, so ALPHA's AGONIST at P2 and
    // BETA's ANTAGONIST at P1 never meet.
    const human = { accession: "P1", gene_symbol: "OPRM1", description: "Mu-type opioid receptor" };
    const rat = { accession: "P2", gene_symbol: "Oprm1", description: "Mu-type opioid receptor" };
    const v = loadViewer(buildData({
      molecules: [
        molecule({ id: 1, name: "ALPHA" }),
        molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
      ],
      targets: [
        target({ chembl_id: "TH", name: "Mu-type opioid receptor", components: [human] }),
        target({ chembl_id: "TR", name: "Mu-type opioid receptor", organism: "Rattus norvegicus",
                 tax_id: 10116, components: [rat] }),
      ],
      claims: [
        claim({ id: 1, molecule: 1, target: "TH" }),
        claim({ id: 2, molecule: 1, target: "TR", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0, action_type: "AGONIST",
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
        claim({ id: 3, molecule: 2, target: "TH", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0, action_type: "ANTAGONIST",
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
        claim({ id: 4, molecule: 2, target: "TR" }),
      ],
    }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    assert.equal(row.n_comparable, 0);
    assert.equal(row.n_opposed, 0);
    assert.equal(row.all_opposed, false);
  });

  test("a family listing a non-human accession is subsumed by the matched human record", () => {
    // FAM's own components are [P2 (rat), P3 (human)]. The pair shares that
    // protein individually as TH (human, P1) and TY (human, P3). Without D20,
    // proteinOf(P2) is just P2, which nothing in `covered` contains, so FAM
    // would NOT be subsumed - it would read as a second, broader overlap of a
    // protein the pair already shares under a different accession.
    const human1 = { accession: "P1", gene_symbol: "OPRM1", description: "Mu-type opioid receptor" };
    const rat1 = { accession: "P2", gene_symbol: "Oprm1", description: "Mu-type opioid receptor" };
    const human2 = { accession: "P3", gene_symbol: "OPRK1", description: "Kappa-type opioid receptor" };
    const v = loadViewer(buildData({
      molecules: [
        molecule({ id: 1, name: "ALPHA" }),
        molecule({ id: 2, chembl_id: "C2", name: "BETA" }),
      ],
      targets: [
        target({ chembl_id: "TH", name: "Mu-type opioid receptor", components: [human1] }),
        target({ chembl_id: "TR", name: "Mu-type opioid receptor", organism: "Rattus norvegicus",
                 tax_id: 10116, components: [rat1], human_orthologue: "P1" }),
        target({ chembl_id: "TY", name: "Kappa-type opioid receptor", components: [human2] }),
        target({ chembl_id: "FAM", name: "Opioid receptor", target_type: "PROTEIN FAMILY",
                 n_components: 2, components: [rat1, human2] }),
      ],
      claims: [
        claim({ id: 1, molecule: 1, target: "TH" }),
        claim({ id: 2, molecule: 2, target: "TH" }),
        claim({ id: 3, molecule: 1, target: "TY" }),
        claim({ id: 4, molecule: 2, target: "TY" }),
        claim({ id: 5, molecule: 1, target: "FAM", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0,
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
        claim({ id: 6, molecule: 2, target: "FAM", role: "curated", tier_reason: "curated_support",
                curated_support: 1, multiple_study_support: 0,
                n_measurements: 0, n_studies: 0, n_publications: 0,
                supporting_endpoint_class: null, endpoints: [] }),
      ],
    }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    const fam = row.shared.find((s) => s.target.chembl_id === "FAM");
    assert.ok(fam, "the family claim is on the pair");
    assert.equal(fam.subsumed, true,
      "TR's accession maps to the same protein as TH, so FAM's non-human " +
      "listing does not escape subsumption");
  });
});

describe("D20: a PROTEIN COMPLEX is never folded by species", () => {
  test("proteinKey returns the complex's own chembl_id, never a protein key", () => {
    const v = loadViewer();
    const complex = target({
      chembl_id: "CPLX1", target_type: "PROTEIN COMPLEX",
      components: [{ accession: "P1", gene_symbol: "G1", description: "one subunit" }],
    });
    assert.equal(v.proteinKey(complex), "CPLX1");
  });

  test("even a human_orthologue on the record (were one ever exported) changes nothing", () => {
    const v = loadViewer();
    const complex = target({
      chembl_id: "CPLX1", target_type: "PROTEIN COMPLEX", human_orthologue: "P9",
      components: [{ accession: "P1", gene_symbol: "G1", description: "one subunit" }],
    });
    assert.equal(v.proteinKey(complex), "CPLX1");
  });

  test("a single-component SINGLE PROTEIN target still keys by protein", () => {
    const v = loadViewer();
    const single = target({
      chembl_id: "T1", target_type: "SINGLE PROTEIN",
      components: [{ accession: "P1", gene_symbol: "G1", description: "protein" }],
    });
    assert.equal(v.proteinKey(single), "protein:P1");
  });
});

describe("D20: the pair panel names the fold and shows the Species column", () => {
  test("the pair-level note, the folded block, the counted block and ×1.41", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));

    // The one-line summary before the reader meets two "Mu-type opioid
    // receptor" blocks and counts two targets.
    assert.ok(h.includes(
      "1 more record is the same protein in another species, listed with it " +
      "and counted once."),
      "expected the pair-level fold note");

    // The folded block points back at the counted one.
    assert.ok(h.includes(
      "the same protein as Mu-type opioid receptor (human) above, in another " +
      "species, counted there once"),
      "expected the folded block's own note");

    // The counted block states how many species and the multiplier.
    assert.ok(h.includes("recorded in 2 species"), "expected the species count");
    assert.ok(h.includes("here, counted once, at the human record, where it is strongest, ×1.41"),
      "expected the species factor and the record that counts");

    // The score table carries a Species column, with the same ×1.41.
    assert.match(h, /<th><span class="help" tabindex="0">Species<span class="help-text">/);
    const table = h.slice(h.indexOf("score-table"), h.indexOf("</table>"));
    assert.ok(table.includes("×1.41"), "expected the Species column's factor");
  });

  test("without a match, no fold language and no Species multiplier appear", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));
    assert.ok(!h.includes("the same protein in another species"));
    assert.ok(!h.includes("counted once, ×"));
  });

  test("sorting keeps a folded row directly after its counted row", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const row = v.sharedTargets(1).find((r) => r.molecule.id === 2);
    const keptIndex = row.shared.findIndex((s) => s.species > 1 && !s.same_protein_as);
    const foldedIndex = row.shared.findIndex((s) => !!s.same_protein_as);
    assert.ok(keptIndex >= 0 && foldedIndex >= 0, "both rows are present");
    assert.equal(foldedIndex, keptIndex + 1,
      "the same protein's other species' record sits right after the one that counts");
  });
});

// 2026-09-28, at the user's request: caffeine and theophylline's Why this score
// named ADORA1 at the cow record alone, though the pair meets at four species'
// ADORA1, and the blocks below were one per record with nothing but a full
// name to match against the symbol in the table.
describe("D20: a protein in several species is one block, one row, one link", () => {
  test("one header for the protein, each species' record folded under it", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));
    assert.ok(h.includes('<details class="section" id="blk-pair_p_P1"'),
      "the group is one section, anchored by the protein");
    assert.ok(h.includes(
      'data-fold="pair_p_P1">OPRM1 · Mu-type opioid receptor · 2 species: human, rat</summary>'),
      "the header names the human symbol and every species under it");
    // Both records sit inside the group, as folded subsections of their own.
    const group = h.slice(h.indexOf('id="blk-pair_p_P1"'));
    assert.ok(group.includes('<details class="subsection"><summary class="subsection-toggle" ' +
      'data-fold="pair_t_TH">OPRM1 · Mu-type opioid receptor (human) ' +
      '<span class="muted">· the one counted</span></summary>'));
    assert.ok(group.includes('<details class="subsection"><summary class="subsection-toggle" ' +
      'data-fold="pair_t_TR">Oprm1 · Mu-type opioid receptor (rat)</summary>'));
    assert.ok(!h.includes('id="blk-pair_t_TH"') && !h.includes('id="blk-pair_t_TR"'),
      "neither record is a top-level block of its own any more");
    // Each record keeps its own claims: two per record, four in all.
    assert.equal((group.match(/class="claim-row/g) || []).length,
                 (h.match(/class="claim-row/g) || []).length);
  });

  test("the score row says how many species rather than one record's", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));
    const table = h.slice(h.indexOf("score-table"), h.indexOf("</table>"));
    assert.ok(table.includes('<a href="#" data-jump="pair_p_P1">OPRM1</a> ' +
      '<span class="muted" title="human, rat">2 species</span>'));
  });

  test("the symbol is the human protein's even when a rat record counts", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    assert.equal(v.proteinSymbol(v.lookupTarget("TR")), "OPRM1");
    assert.equal(v.targetLabel(v.lookupTarget("TR")), "Oprm1", "the record keeps its own label");
  });

  test("without a match, each record is its own block and row, named by its species", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    const h = v.showPair(v.lookupMolecule(1), v.lookupMolecule(2));
    assert.ok(h.includes('id="blk-pair_t_TH"') && h.includes('id="blk-pair_t_TR"'));
    assert.ok(!h.includes("pair_p_"));
    const table = h.slice(h.indexOf("score-table"), h.indexOf("</table>"));
    assert.ok(table.includes('>Oprm1</a> <span class="muted">rat</span>'));
  });

  test("a jump opens the block, remembers it open, and scrolls to it", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const el = v.document.getElementById("blk-pair_p_P1");
    let scrolled = null;
    el.open = false;
    el.scrollIntoView = (opts) => { scrolled = opts; };
    assert.equal(v.jumpToBlock("pair_p_P1"), true);
    assert.equal(el.open, true);
    assert.equal(v.sectionOpen("pair_p_P1", false), true);
    assert.equal(scrolled.block, "start");
  });
});

// A protein recorded in several species is drawn as one node, and its panels
// are the protein's, with one section per species' record (2026-10-10, at the
// user's request: two nodes that share a name read as two different things).
// Each record keeps its own claims; nothing here is added across species.
describe("D20 on the canvas: one protein in several species is one node", () => {
  test("one node keyed by the human record, one line per molecule, both records' claims", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const g = v.catalogueGraph();
    const targets = plain(g.nodes).filter((n) => n.kind === "target");
    assert.deepEqual(targets.map((n) => n.key), ["tTH"]);
    assert.deepEqual(targets[0].records.map((t) => t.chembl_id), ["TH", "TR"]);
    assert.equal(v.nodeLabel(g.byKey.get("tTH")), "OPRM1");
    assert.deepEqual(plain(g.edges).map((e) => e.from + ">" + e.to + ":" +
                                         e.claims.map((c) => c.id).join(",")),
                     ["m1>tTH:1,2", "m2>tTH:3,4"]);
  });

  test("without a match the two records are two nodes, as before", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    const keys = plain(v.catalogueGraph().nodes).filter((n) => n.kind === "target")
      .map((n) => n.key).sort();
    assert.deepEqual(keys, ["tTH", "tTR"]);
  });

  test("a lone non-human record is its own node, under its own key", () => {
    const v = loadViewer(buildData({
      molecules: [molecule({ id: 1 })],
      targets: [target({ chembl_id: "TR", name: "Mu-type opioid receptor",
                         organism: "Rattus norvegicus", human_orthologue: "P1",
                         components: [{ accession: "P2", gene_symbol: "Oprm1" }] })],
      claims: [claim({ id: 1, molecule: 1, target: "TR" })],
    }));
    const g = v.catalogueGraph();
    assert.ok(g.byKey.has("tTR"));
    // Named by the human protein it was matched to, which the catalogue lacks.
    assert.equal(v.nodeLabel(g.byKey.get("tTR")), "OPRM1");
  });

  test("selecting either record, or a line opened at either, lights the one node", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const viaRat = v.highlightFor("target", "TR");
    assert.equal(viaRat.nodes.get("tTH"), 0);
    assert.equal(viaRat.nodes.get("m1"), 1);
    const edge = v.highlightFor("edge", 1, "TR");
    assert.equal(edge.nodes.get("tTH"), 0);
    assert.equal(edge.nodes.get("m1"), 0);
  });

  test("a pair meeting at the protein in two species lights it as shared", () => {
    const v = loadViewer(orthologueCatalogue({ claims: [
      claim({ id: 1, molecule: 1, target: "TH" }),
      claim({ id: 2, molecule: 2, target: "TR" }),
    ] }));
    const h = v.highlightFor("pair", 1, 2);
    assert.equal(h.nodes.get("tTH"), 1);
    assert.equal(h.edges.size, 2);
  });

  test("a click on the node opens the protein, and on a line opens its strongest record", () => {
    const v = loadViewer(orthologueCatalogue({ claims: [
      claim({ id: 1, molecule: 1, target: "TH", tier: "preliminary", multiple_study_support: 0 }),
      claim({ id: 2, molecule: 1, target: "TR" }),
    ] }));
    v.onGraphClick({ nodes: ["tTH"], edges: [] });
    assert.equal(v.getSelection().kind + ":" + v.getSelection().id, "target:TH");
    const e = plain(v.catalogueGraph().edges)[0];
    v.onGraphClick({ nodes: [], edges: [e.id] });
    assert.equal(v.getSelection().kind + ":" + v.getSelection().extra, "edge:TR",
                 "the rat record carries the Supported claim");
  });

  test("search lists the protein once, at the record that matched", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const byName = v.searchCatalogue("mu-type").targets;
    assert.equal(byName.length, 1);
    assert.equal(byName[0].target.chembl_id, "TH");
    const byId = plain(v.searchCatalogue("TR").targets.map((r) => r.target.chembl_id));
    assert.deepEqual(byId, ["TR"]);
    assert.match(v.searchResultsHTML(v.searchCatalogue("mu-type")), /2 species: human, rat/);
  });
});

describe("D20 in the panels: one panel per protein, its species kept apart", () => {
  test("the target panel names no species and opens with the record it was opened at", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const h = v.showTarget(v.lookupTarget("TR"));
    assert.ok(h.startsWith("<h3>OPRM1 · Mu-type opioid receptor</h3>"), h.slice(0, 80));
    assert.ok(h.includes("<td>rat, human</td>"));
    // Molecules once however many species' records each is at; claims apart.
    assert.match(h, />2 molecules<.*· 4 claims/s);
    // The Species section keeps each record's own links.
    const species = h.slice(h.indexOf('data-fold="target_species"'));
    assert.ok(species.indexOf("target_report_card/TR/") > 0);
    assert.ok(species.indexOf("target_report_card/TH/") > species.indexOf("target_report_card/TR/"));
  });

  // 2026-12-23: the action (or the tier) is the outer heading, species inside.
  function antagonistInTwoSpecies() {
    const curated = { role: "curated", tier_reason: "curated_support", curated_support: 1,
                      multiple_study_support: 0, action_type: "ANTAGONIST", n_measurements: 0,
                      n_studies: 0, n_publications: 0, supporting_endpoint_class: null,
                      endpoints: [] };
    return orthologueCatalogue({ claims: [
      claim(Object.assign({ id: 1, molecule: 1, target: "TH" }, curated)),
      claim(Object.assign({ id: 2, molecule: 1, target: "TR" }, curated)),
      claim(Object.assign({ id: 3, molecule: 2, target: "TR" }, curated)),
      claim({ id: 4, molecule: 2, target: "TH" }),
    ] });
  }

  test("the target panel groups by action, then species, then molecule", () => {
    const v = loadViewer(antagonistInTwoSpecies());
    v.setClaimGrouping("mechanism");
    const h = v.showTarget(v.lookupTarget("TH"));
    const at = (key) => h.indexOf('data-fold="target_claims_' + key + '"');
    const action = at("mech_ANTAGONIST"), human = at("mech_ANTAGONIST_Homo_sapiens"),
          rat = at("mech_ANTAGONIST_Rattus_norvegicus"), none = at("no_direction");
    assert.ok(action > 0 && human > action && rat > human && none > rat);
    assert.match(h.slice(action, human), /<span class="muted">· 2 molecules · 3 claims<\/span>/);
    assert.match(h.slice(human, rat), />Human <span class="muted">· 1 molecule<\/span><\/summary>/);
    assert.match(h.slice(rat, none), />Rat <span class="muted">· 2 molecules<\/span><\/summary>/);
    // Each species' rows open the line at that species' record, and no other's.
    assert.ok(h.slice(human, rat).includes('data-other="TH"'));
    assert.ok(!h.slice(human, rat).includes('data-other="TR"'));
    assert.ok(!h.slice(rat, none).includes('data-other="TH"'));
    // Each claim still names its kind on its molecule's row (D06).
    assert.match(h.slice(rat, none), /class="claim-kind"[^\n]*?Curated · ChEMBL/);
    // A species with nothing under a heading is not listed there.
    assert.ok(at("no_direction_Homo_sapiens") > none);
    assert.equal(at("no_direction_Rattus_norvegicus"), -1);
  });

  test("the same under evidence tier, and every row is listed once", () => {
    const v = loadViewer(antagonistInTwoSpecies());
    v.setClaimGrouping("tier");
    const h = v.showTarget(v.lookupTarget("TR"));
    const at = (key) => h.indexOf('data-fold="target_claims_' + key + '"');
    assert.ok(at("supported") > 0);
    assert.ok(at("supported_Rattus_norvegicus") > at("supported"), "opened at the rat record");
    assert.ok(at("supported_Homo_sapiens") > at("supported_Rattus_norvegicus"));
    assert.equal((h.match(/data-select="edge"/g) || []).length, 4);
  });

  test("a species with nothing drawn is still named, with its links", () => {
    const v = loadViewer(orthologueCatalogue({ claims: [claim({ id: 1, molecule: 1, target: "TH" })] }));
    const h = v.showTarget(v.lookupTarget("TH"));
    assert.match(h, /Rat <span class="muted">· no claim under the current filters<\/span>.*target_report_card\/TR\//);
  });

  test("the molecule panel names a protein once, with a row per species inside", () => {
    const v = loadViewer(orthologueCatalogue({ claims: [
      claim({ id: 1, molecule: 1, target: "TH" }),
      claim({ id: 2, molecule: 1, target: "TH", role: "functional" }),
      claim({ id: 3, molecule: 1, target: "TR" }),
    ] }));
    v.setClaimGrouping("tier");
    const all = v.showMolecule(v.lookupMolecule(1));
    const h = all.slice(all.indexOf('data-fold="claims_supported"'), all.indexOf('data-fold="similar"'));
    // Counted as the canvas draws it: one target.
    assert.match(h, /· 1 target · 3 claims<\/span><\/summary>/);
    assert.equal((h.match(/Mu-type opioid receptor/g) || []).length, 1);
    assert.match(h, /<details class="subsection target-entry" open>[^]*?· human, rat<\/span><\/summary>/);
    // Each species' row opens the line at its own record.
    const rows = h.split('class="row-item"').slice(1);
    assert.equal(rows.length, 2);
    assert.match(rows[0], /data-other="TH"[^>]*>Human</);
    assert.equal((rows[0].match(/class="claim-kind"/g) || []).length, 2);
    assert.match(rows[1], /data-other="TR"[^>]*>Rat</);
  });

  test("two records in one species are told apart by their ChEMBL ids", () => {
    const rat = (id, acc) => target({ chembl_id: id, name: "AT1", organism: "Rattus norvegicus",
      tax_id: 10116, human_orthologue: "P1", components: [{ accession: acc, gene_symbol: "Agtr1" }] });
    const v = loadViewer(buildData({
      molecules: [molecule({ id: 1 })],
      targets: [rat("TA", "P2"), rat("TB", "P3")],
      claims: [claim({ id: 1, molecule: 1, target: "TA" }), claim({ id: 2, molecule: 1, target: "TB" })],
    }));
    v.setClaimGrouping("tier");
    const h = v.showTarget(v.lookupTarget("TA"));
    assert.match(h, /data-fold="target_claims_supported_Rattus_norvegicus_TA">Rat · TA <span/);
    assert.match(h, /data-fold="target_claims_supported_Rattus_norvegicus_TB">Rat · TB <span/);
  });

  test("the interaction panel puts the species inside the action or tier, the clicked one first", () => {
    // The order of the panels that open it (2026-12-24, at the user's request).
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    for (const [mode, key] of [["mechanism", "no_direction"], ["tier", "supported"]]) {
      v.setClaimGrouping(mode);
      const at = (h, k) => h.indexOf('data-fold="edge_group_' + key + k + '"');
      const h = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TH"), null);
      assert.ok(h.startsWith("<h3>ALPHA → OPRM1 · Mu-type opioid receptor</h3>"), h.slice(0, 80));
      assert.ok(h.includes("2 claims drawn as this line and counted as <b>one</b> shared target"));
      const human = at(h, "_Homo_sapiens"), rat = at(h, "_Rattus_norvegicus");
      assert.ok(at(h, "") > 0 && human > at(h, ""), "the species is inside the heading");
      assert.ok(rat > human, "the record it was opened at first");
      assert.match(h.slice(human, rat), /^[^>]*>Human <span class="muted">· 1 claim<\/span>/);
      assert.match(h.slice(rat), /^[^>]*>Rat <span class="muted">· 1 claim<\/span>/);
      // Two species to choose between, so neither's one kind of claim is thrown open.
      assert.ok(!/claim-kind-group" open/.test(h));
      // Opened at the rat record, the rat claims lead.
      const r = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TR"), null);
      assert.ok(at(r, "_Rattus_norvegicus") > 0 && at(r, "_Homo_sapiens") > at(r, "_Rattus_norvegicus"));
    }
  });

  test("a Species section holds each record's links and counts on the interaction panel", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    const h = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TH"), null);
    const from = h.indexOf('data-fold="edge_species"');
    const species = h.slice(from, h.indexOf("</details>", from));
    assert.ok(from > 0 && from < h.indexOf("data-claim-group"));
    assert.match(species, /Human <span class="muted">· 1 claim<[^]*target_report_card\/TH\//);
    assert.match(species, /Rat <span class="muted">· 1 claim<[^]*target_report_card\/TR\//);
  });

  test("a retained claim in the evidence shard is counted in its own record's section", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: true }));
    v.registerEvidence(buildShard({
      molecule: 1,
      claims: [claim({ id: 99, molecule: 1, target: "TR", tier: "limited_or_unresolved",
                       tier_reason: "censored_only", multiple_study_support: 0,
                       n_measurements: 0, supporting_endpoint_class: null, endpoints: [] })],
    }));
    const h = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TH"), v.evidenceFor(1));
    assert.ok(h.includes("2 claims drawn as this line and counted as <b>one</b> shared target · " +
                         "1 retained, backing no line"));
    assert.match(h, /data-fold="edge_group_no_direction_Rattus_norvegicus">Rat <span class="muted">· 2 claims · 1 drawn · 1 retained<\/span>/);
    assert.match(h, /data-fold="edge_group_no_direction_Homo_sapiens">Human <span class="muted">· 1 claim<\/span>/);
  });

  test("where the molecule meets the protein in one species, there is no species level", () => {
    const v = loadViewer(orthologueCatalogue({ withOrthologue: false }));
    const h = v.showEdge(v.lookupMolecule(1), v.lookupTarget("TH"), null);
    assert.ok(h.includes('data-fold="edge_group_no_direction"'));
    assert.ok(!h.includes('data-fold="edge_species"') && !h.includes("_Homo_sapiens"));
    assert.match(h, /claim-kind-group" open/);
    assert.ok(h.startsWith("<h3>ALPHA → OPRM1 · Mu-type opioid receptor</h3>"));
  });
});

describe("D20: a non-human record links its human protein's article, and says so", () => {
  const rat = { accession: "P2", gene_symbol: "Oprm1", description: "Mu-type opioid receptor" };
  function ratOnly(over = {}) {
    return loadViewer(buildData({
      molecules: [molecule({ id: 1, name: "ALPHA" })],
      targets: [target(Object.assign(
        { chembl_id: "TR", name: "Mu-type opioid receptor", organism: "Rattus norvegicus",
          tax_id: 10116, components: [rat], human_orthologue: "P1",
          human_wikipedia_url: "https://en.wikipedia.org/wiki/Mu-opioid_receptor" }, over))],
      claims: [claim({ id: 1, molecule: 1, target: "TR" })],
    }));
  }

  test("a rat record with no article of its own names the human protein's as the human one's", () => {
    const v = ratOnly();
    const links = v.externalLinks("target", v.lookupTarget("TR")).join(" ");
    assert.match(links, /href="https:\/\/en\.wikipedia\.org\/wiki\/Mu-opioid_receptor"[^>]*>Wikipedia: human OPRM1<\/a>/);
    assert.match(plain(links), /no article for the rat protein itself/);
    assert.ok(v.showTarget(v.lookupTarget("TR")).includes("Wikipedia: human OPRM1"));
  });

  test("the record's own article comes first, and the human one is not offered beside it", () => {
    const v = ratOnly({ wikipedia_url: "https://en.wikipedia.org/wiki/Rat_receptor" });
    const links = v.externalLinks("target", v.lookupTarget("TR")).join(" ");
    assert.match(links, />Wikipedia<\/a>/);
    assert.doesNotMatch(links, /human OPRM1|Mu-opioid_receptor/);
  });

  test("with neither, there is no Wikipedia link at all", () => {
    const v = ratOnly({ human_wikipedia_url: null });
    assert.doesNotMatch(v.externalLinks("target", v.lookupTarget("TR")).join(" "), /Wikipedia/);
  });
});

describe("a claim row opens the pair at the section it came from (2026-12-23)", () => {
  const curated = { role: "curated", tier_reason: "curated_support", curated_support: 1,
                    multiple_study_support: 0, action_type: "ANTAGONIST", n_measurements: 0,
                    n_studies: 0, n_publications: 0, supporting_endpoint_class: null,
                    endpoints: [] };
  function viewer(mode) {
    const v = loadViewer(orthologueCatalogue({ claims: [
      claim(Object.assign({ id: 1, molecule: 1, target: "TR" }, curated)),
      claim({ id: 2, molecule: 1, target: "TR" }),
      claim({ id: 3, molecule: 1, target: "TH", role: "functional",
              assay_actions: [["ANTAGONIST", 1]] }),
    ] }));
    v.setClaimGrouping(mode);
    return v;
  }
  // The data-open of the row, or of the line of one kind, at a record.
  const opens = (html, record, kind) => {
    const row = html.split('class="row-item" data-select="edge"').slice(1)
      .find((r) => r.includes('data-other="' + record + '"'));
    const from = kind ? row.slice(0, row.indexOf(">" + kind + "<")).lastIndexOf("data-open") : 0;
    return row.slice(from).match(/data-open="([^"]+)"/)[1];
  };
  // The sections a reader sees open: one inside a folded section is not.
  const openFolds = (html) => {
    const out = [], stack = [];
    for (const m of html.matchAll(/<details([^>]*)>(?:<summary[^>]*data-fold="([^"]+)")?|<\/details>/g)) {
      if (m[0] === "</details>") { stack.pop(); continue; }
      stack.push(/ open$/.test(m[1]));
      // The species level is open unless folded, so it is left to its own test.
      if (m[2] && stack.every(Boolean) && !/_(Homo_sapiens|Rattus_norvegicus)$/.test(m[2])) out.push(m[2]);
    }
    return out;
  };
  const pair = (v) => v.showEdge(v.lookupMolecule(1), v.lookupTarget(v.getSelection().extra), null);

  test("under an action, that action opens with the row's kinds of claim, on both panels", () => {
    for (const panel of ["target", "molecule"]) {
      const v = viewer("mechanism");
      const html = panel === "target" ? v.showTarget(v.lookupTarget("TR"))
                                      : v.showMolecule(v.lookupMolecule(1));
      v.openRow("edge", "1", "TR", opens(html, "TR"));
      assert.deepEqual(plain(openFolds(pair(v))), ["edge_group_mech_ANTAGONIST",
        "edge_group_mech_ANTAGONIST_curated", "edge_group_mech_ANTAGONIST_binding"]);
    }
  });

  test("a measurement with a direction is under that action on the pair panel too", () => {
    const v = viewer("mechanism");
    v.openRow("edge", "1", "TH", opens(v.showTarget(v.lookupTarget("TH")), "TH"));
    assert.deepEqual(plain(openFolds(pair(v))), ["edge_group_mech_ANTAGONIST",
      "edge_group_mech_ANTAGONIST_functional"]);
  });

  test("a click on one claim's line opens that claim's section", () => {
    const v = viewer("tier");
    const html = v.showTarget(v.lookupTarget("TR"));
    const line = { getAttribute: () => opens(html, "TR", "Binding") };
    const attrs = { "data-select": "edge", "data-id": "1", "data-other": "TR" };
    const row = { getAttribute: (k) => attrs[k] };
    v.onAppClick({ preventDefault() {}, target: { closest: (sel) =>
      sel === "[data-select]" ? row : sel === "[data-open]" ? line : null } });
    assert.deepEqual(plain(openFolds(pair(v))), ["edge_group_supported",
      "edge_group_supported_binding"], "Binding, and not Curated beside it");
    // Switched to the other grouping, the same claim is still the open one.
    v.setClaimGrouping("mechanism");
    assert.deepEqual(plain(openFolds(pair(v))), ["edge_group_mech_ANTAGONIST",
      "edge_group_mech_ANTAGONIST_binding"]);
  });

  test("a species the reader folded is opened by a click on one of its claims", () => {
    const v = viewer("mechanism");
    const rat = "edge_group_mech_ANTAGONIST_Rattus_norvegicus";
    v.setSectionOpen(rat, false);
    const row = opens(v.showMolecule(v.lookupMolecule(1)), "TR", "Binding");
    assert.ok(row.split("|").includes(rat), row);
    v.openRow("edge", "1", "TR", row);
    assert.match(pair(v), new RegExp('" open><summary class="subsection-toggle" data-fold="' + rat + '"'));
  });

  test("the pair panel files every claim where the molecule panel does, GtoPdb's direction included", () => {
    // Caffeine's functional claim at rat ADORA1 was under Antagonist on the
    // molecule panel and under Functional alone on the panel it opened.
    const v = loadViewer(withGtopdbFile(orthologueCatalogue({ claims: [
      claim({ id: 1, molecule: 1, target: "TR" }),
      claim({ id: 2, molecule: 1, target: "TR", role: "functional" }),
    ] }), buildGtopdb({ actions: [
      { molecule: 1, target: "TR", action_type: "ANTAGONIST", gtp_type: "Antagonist",
        gtp_action: "Antagonist", primary_target: 0, endogenous: 0, gtp_ligand_id: 1,
        gtp_target_id: 18 },
    ], claims: [], status: {}, release: "2026.3" })));
    v.setClaimGrouping("mechanism");
    const html = v.showMolecule(v.lookupMolecule(1));
    const line = opens(html, "TR", "Functional");
    v.openRow("edge", "1", "TR", line);
    const edge = pair(v);
    assert.deepEqual(plain(openFolds(edge)), ["edge_group_mech_ANTAGONIST",
      "edge_group_mech_ANTAGONIST_functional"], "Functional, and not Binding beside it");
    assert.ok(!edge.includes("edge_group_no_direction"));
    assert.match(edge.slice(edge.indexOf('data-fold="edge_group_mech_ANTAGONIST_functional"')),
                 /direction<[^\n]*? from GtoPdb/);
  });

  test("a target's name opens the pair with nothing unfolded, and does not fold its entry", () => {
    // 2026-12-24, at the user's request.
    const v = viewer("mechanism");
    const html = v.showMolecule(v.lookupMolecule(1));
    const links = [...html.matchAll(/<a href="#" class="pair-link" data-select="edge" data-id="1" data-other="([^"]+)" data-open="">([^<]+)</g)];
    assert.deepEqual(plain(links.map((m) => [m[1], m[2]])), [["TH", "Mu-type opioid receptor"]]);
    // It sits in the heading of an entry with two species, so the click has to
    // reach the link and leave the fold alone.
    const fold = "claims_mech_ANTAGONIST_tTH";
    assert.match(html, new RegExp('data-fold="' + fold + '"><a href="#" class="pair-link"'));
    const attrs = { "data-select": "edge", "data-id": "1", "data-other": "TH", "data-open": "" };
    const link = { getAttribute: (k) => attrs[k] };
    const summary = { getAttribute: () => fold, parentNode: { open: true } };
    v.onAppClick({ preventDefault() {}, target: { closest: (sel) =>
      sel === "summary[data-fold]" ? summary
        : ["a[data-select]", "[data-select]", "[data-open]"].includes(sel) ? link : null } });
    assert.equal(v.sectionOpen(fold, true), true, "the entry is not folded by it");
    assert.equal(v.getSelection().kind + ":" + v.getSelection().extra, "edge:TH");
    assert.deepEqual(plain(openFolds(pair(v))), []);
  });

  test("it is this visit's alone, Back restores it, and a fold the reader closes stays closed", () => {
    const v = viewer("mechanism");
    const key = "edge_group_mech_ANTAGONIST", kind = key + "_curated";
    v.openRow("edge", "1", "TR", key + "|" + kind);
    v.select("edge", 1, "TH");
    assert.deepEqual(plain(openFolds(pair(v))), [], "the next pair opens folded");
    v.goBack();
    assert.deepEqual(plain(openFolds(pair(v))), [key, kind]);
    v.setSectionOpen(key, false);
    assert.deepEqual(plain(openFolds(pair(v))), []);
  });
});
