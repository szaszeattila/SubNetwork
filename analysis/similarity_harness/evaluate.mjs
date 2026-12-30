// Grade the current similarity ranking. Read-only; changes nothing.
//
//   node analysis/similarity_harness/evaluate.mjs
//   node analysis/similarity_harness/evaluate.mjs --json
//   node analysis/similarity_harness/evaluate.mjs --misses 20
//   node analysis/similarity_harness/evaluate.mjs --key mesh   # MeSH actions as the judge
//   node analysis/similarity_harness/evaluate.mjs --key atc-repaired   # every ATC level, an
//                                         # exclusion list and sibling credit (needs db/cohort1.db)
//   node analysis/similarity_harness/evaluate.mjs --key onsides   # nearest neighbours by the
//                                         # nervous-system effects on the label (also onsides-all)
//   node analysis/similarity_harness/evaluate.mjs --skip-listed  # listed entries out of each list
//
// The catalogue's size and build are printed beside every grade, since the
// grade moves with the catalogue as well as with the score; two builds are
// compared only under --skip-listed (docs/ANSWER-KEYS-REVIEW.md §6, §7). How
// small a change the key can see is analysis/answer_keys/resolution.mjs.
//
// The per-class table below the headline is the part worth reading. A class at
// 0% is either a ranking failure or a label that was never a fair question, and
// the aggregate cannot tell you which -- only the name of the class can.

import { readFileSync } from "node:fs";
import { evidencePayload } from "./evidence.mjs";
import { frozenKey } from "../answer_keys/freeze.mjs";
import { loadPayload, loadViewer, loadKey, KEYS, grade, byClass, pct, METRIC,
  HarnessError, skippingListed, catalogue, describeCatalogue } from "./harness.mjs";

const argv = process.argv.slice(2);
const asJson = argv.includes("--json");
const missArg = argv.indexOf("--misses");
const missLimit = missArg >= 0 ? Number(argv[missArg + 1]) : 12;
const keyArg = argv.indexOf("--key");
const keyName = keyArg >= 0 ? argv[keyArg + 1] : "atc";

async function main() {
  const data = loadPayload();
  const at = argv.indexOf("--frozen");
  if (at >= 0 && !argv[at + 1]) throw new HarnessError("--frozen needs an OnSIDES answer file");
  const frozen = at >= 0 ? JSON.parse(readFileSync(argv[at + 1], "utf8")) : null;
  const key = at >= 0 ? frozenKey(data, keyName, frozen) : await loadKey(keyName, data);
  const skipListed = argv.includes("--skip-listed");
  const source = argv.indexOf("--evidence");
  const evidence = source < 0 ? null : argv[source + 1];
  const ranking = loadViewer(source < 0 ? data : evidencePayload(data, evidence));
  const viewer = skipListed ? skippingListed(ranking) : ranking;
  const started = Date.now();
  const g = grade(viewer, key);
  const elapsed = Date.now() - started;

  if (asJson) {
    // The shape scripts/cohort/status.py reads. Rates are fractions, not
    // percentages, so the caller decides how to round them.
    process.stdout.write(JSON.stringify({
      labelled: key.labelled.length, classes: key.members.size,
      scoreable: g.scoreable, unanswerable: g.unanswerable,
      top1: g.top1, top5: g.top5, top10: g.top10, mrr: g.mrr, ndcg: g.ndcg,
      metric: METRIC, class_ndcg: g.classNdcg, class_mrr: g.classMrr, filtered: g.filtered,
      catalogue: catalogue(data), skip_listed: skipListed,
      ...(evidence ? { evidence } : {}),
      ...(frozen ? { answers_from: frozen.catalogue, rules_sha256: frozen.rules_sha256 } : {}),
      ...(key.version ? { version: key.version } : {}),
    }) + "\n");
    return;
  }

  console.log(`Similarity ranking, graded against ${KEYS[keyName].title}` +
              (key.version ? ` (v${key.version})` : ""));
  if (evidence) console.log(`Ranking evidence: ${evidence}`);
  if (frozen) console.log(`Frozen answers from ${frozen.catalogue.built} (${frozen.source.source})`);
  console.log("=".repeat(62));
  console.log(describeCatalogue(catalogue(data), skipListed));
  console.log(key.members.size
    ? `answer key   ${key.labelled.length} molecules in ${key.members.size} classes`
    : `answer key   ${key.labelled.length} molecules, each judged by its nearest label neighbours`);
  console.log(`scoreable    ${g.scoreable}`);
  console.log(`unanswerable ${g.unanswerable}  (no same-class peer anywhere in the list;`);
  console.log(`                  a fact about ChEMBL's coverage, not about the ranking)`);
  console.log("");
  console.log(`top-1        ${pct(g.top1)}`);
  console.log(`top-5        ${pct(g.top5)}`);
  console.log(`top-10       ${pct(g.top10)}`);
  console.log(`${METRIC}      ${g.ndcg.toFixed(4)}` +
              (g.classNdcg == null ? "" : `   (${g.classNdcg.toFixed(4)} averaged over classes)`) +
              (!key.gain ? "" : keyName.startsWith("onsides")
                ? "  (the sixth to tenth label neighbours earn half)"
                : keyName === "epc" ? "  (a shared mechanism of action earns half)"
                : "  (a sibling class at level 3 earns half)"));
  console.log(`MRR          ${g.mrr.toFixed(4)}` +
              (g.classMrr == null ? "" : `   (${g.classMrr.toFixed(4)} averaged over classes)`));
  console.log("");
  console.log("Filtered: the same lists, past only the molecules the key can judge");
  console.log(`  top-1 ${pct(g.filtered.top1)}   top-5 ${pct(g.filtered.top5)}   ` +
              `top-10 ${pct(g.filtered.top10)}   MRR ${g.filtered.mrr.toFixed(4)}   ` +
              `${METRIC} ${g.filtered.ndcg.toFixed(4)}`);
  console.log(`graded in    ${elapsed} ms`);

  const misses = [...g.ranks.entries()]
    .filter(([, r]) => r.rank > 10)
    .sort((a, b) => b[1].rank - a[1].rank);
  console.log("");
  console.log(`Worst ranked (${misses.length} beyond rank 10)`);
  console.log("-".repeat(62));
  for (const [id, r] of misses.slice(0, missLimit)) {
    const peers = [...key.peersOf(id)].map((p) => key.names.get(p)).slice(0, 3);
    console.log(`  ${String(key.names.get(id)).padEnd(20)} rank ${String(r.rank).padStart(3)}/${String(r.listed).padEnd(4)} ` +
                `top=${String(r.top).slice(0, 18).padEnd(18)} peers=${peers.join(", ")}`);
  }

  console.log("");
  console.log(key.members.size ? "Per class (5 or more members)"
    : "Per class: none, since this key judges by neighbours, not classes");
  console.log("-".repeat(62));
  for (const row of byClass(viewer, key)) {
    const label = key.labelOf ? " " + key.labelOf(row.code).slice(0, 34).padEnd(34) : "";
    console.log(`  ${row.code}${label}  members ${String(row.members).padStart(2)}  ` +
                `scoreable ${String(row.scoreable).padStart(2)}  top-1 ${pct(row.top1)}`);
  }

  console.log("");
  if (keyName === "mesh") {
    console.log("Read with the bias stated: MeSH actions come from the literature,");
    console.log("not from ChEMBL, read from each molecule's own MeSH record. Many are");
    console.log("mechanisms (\"Serotonin Uptake Inhibitors\"), so they reward the");
    console.log("same thing the ranking measures; others are uses (\"Analgesics\").");
    console.log("A second proxy, not ground truth.");
  } else if (keyName === "epc" || keyName === "pe") {
    console.log("Read with the bias stated: FDA's classes come from US labels, so");
    console.log("only US-labelled drugs are judged. EPC and MoA restate mechanism, as");
    console.log("ChEMBL's curated mechanisms do; PE is an effect axis and is coarse");
    console.log("(\"Central Nervous System Stimulation\"). A proxy, not ground truth.");
  } else if (keyName.startsWith("onsides")) {
    console.log("Read with the bias stated: label effects share no input with the");
    console.log("score, which is why this key exists, but labels repeat class");
    console.log("boilerplate, a drug's effects are confounded by what it is for");
    console.log("(memantine is donepezil's label neighbour), and only labelled drugs");
    console.log("are judged. A proxy, not ground truth.");
  } else if (keyName === "atc-repaired") {
    console.log("Read with the bias stated: the exclusions are a judgement, listed with");
    console.log("their reasons in analysis/similarity_harness/atc_repaired.json, and");
    console.log("the classes kept are still mostly chemical-structure groups, which");
    console.log("the sibling credit answers only in part. A proxy, not ground truth.");
  } else {
    console.log("Read with the bias stated: ATC classes are partly defined by");
    console.log("mechanism, and ChEMBL curates mechanism most thoroughly for");
    console.log("well-known drugs, so this metric flatters any weighting term");
    console.log("that rewards curation. It is a proxy, not ground truth.");
  }
}

main().catch((err) => {
  if (err instanceof HarnessError) {
    console.error("similarity harness: " + err.message);
    process.exit(2);
  }
  throw err;
});
