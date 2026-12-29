// Whether an answer key can tell two settings of the score apart at all.
// Read-only, like the harness.
//
//   node analysis/answer_keys/power.mjs
//   node analysis/answer_keys/power.mjs --b 2000      # fewer resamples, faster
//   node analysis/answer_keys/power.mjs --skip-listed # listed entries (D25-D27) out of each list
//
// SIMILARITY-HARNESS §15 sorts the scoring constants by the sign of an MRR
// change under five judges, and the changes are small: +0.0042, -0.0044,
// +0.0003. A sign is a finding only if the change is larger than the key's own
// sampling noise, and nothing measured that. This does, for the six settings
// in that table, the way information retrieval compares two systems over one
// set of questions (Smucker, Allan & Carterette 2007): per question, the
// graded nDCG@10 before and after; then
//
// - a paired bootstrap over questions, for a 95% interval on the nDCG@10 change;
// - for the class keys, the same bootstrap resampling whole classes, since a
//   constant moves a class's members together and a question-level bootstrap
//   treats them as independent (each question is put in its first class with
//   a classmate; the label key has no classes and gets the question level
//   only);
// - a sign-flip randomisation test of the mean change, and Holm's correction
//   across all candidate and adoption-key combinations;
// - how many questions moved each way, which the aggregate hides.
//
// Nothing here is adopted and no constant is changed. It reports how large a
// change each key can see.

import { loadPayload, loadViewer as load, loadKey, grade, patchConstant, skippingListed,
  METRIC, memoised, catalogue, describeCatalogue } from "../similarity_harness/harness.mjs";
import { mulberry32, mean, bootstrap, holm, compareGrades, ndcgScores,
  detectable, questionsNeeded, median, signed as f, SETTINGS, SMALL_SETTINGS }
  from "../similarity_harness/paired.mjs";
import { loadRule } from "./decide.mjs";

const rule = loadRule();
const argv = process.argv.slice(2);
const bAt = argv.indexOf("--b");
const B = bAt >= 0 ? Number(argv[bAt + 1]) : rule.test.resamples;
// With --skip-listed every list is read with the entries D25-D27 listed taken
// out, as the floor test grades: no class key can label them, so as built
// each one ranked above a classmate is a miss however apt.
const skipListed = argv.includes("--skip-listed");
const loadViewer = (data, patch) =>
  memoised(skipListed ? skippingListed(load(data, patch)) : load(data, patch));

export const KEY_NAMES = Object.keys(rule.keys);

/**
 * Each key's resolution: the median spread of per-question changes under the
 * five small settings, and the smallest paired change that spread lets the
 * key detect at 5% with 80% power. `cells` are pairedCell results carrying
 * `key` and `label`.
 */
export function resolutionOf(cells, keyName) {
  const small = new Set(SMALL_SETTINGS.map((s) => s[2]));
  const mine = cells.filter((c) => c.key === keyName && small.has(c.label));
  const sdev = median(mine.map((c) => c.sd));
  const n = mine[0].n;
  return { key: keyName, n, sd: sdev, detectable: detectable(sdev, n),
           needed_for_0_004: questionsNeeded(sdev, 0.004) };
}

async function main() {
  const data = loadPayload();
  const keys = {};
  for (const k of KEY_NAMES) keys[k] = await loadKey(k, data);
  const base = loadViewer(data);
  const grades = {};
  for (const k of KEY_NAMES) grades[k] = grade(base, keys[k]);

  console.log(`Can each key see the sweep's changes? Paired over questions, B = ${B}` +
    (skipListed ? ", listed entries skipped" : ""));
  console.log(describeCatalogue(catalogue(data), skipListed));
  console.log("=".repeat(100));
  console.log(`Baseline ${METRIC} with a 95% bootstrap interval over questions:`);
  const rand0 = mulberry32(1);
  for (const k of KEY_NAMES) {
    const v = [...ndcgScores(grades[k]).values()];
    const [lo, hi] = bootstrap(v.map((x) => [x]), rand0, B);
    console.log(`  ${k.padEnd(13)} n ${String(v.length).padStart(4)}   ${METRIC} ${mean(v).toFixed(4)}` +
      `   [${lo.toFixed(4)}, ${hi.toFixed(4)}]   half-width ${((hi - lo) / 2).toFixed(4)}   MRR ${grades[k].mrr.toFixed(4)}`);
  }

  const cells = [];
  for (const [name, value, label] of SETTINGS) {
    const viewer = loadViewer(data, patchConstant(name, value));
    for (const k of KEY_NAMES) {
      const cell = compareGrades(grades[k], grade(viewer, keys[k]), keys[k],
        { B, label: `${label} under ${k}` });
      cells.push({ label, key: k, ...cell });
    }
  }
  holm(cells, rule.test.alpha);
  const m = cells.length;

  for (const [, , label] of SETTINGS) {
    console.log("");
    console.log(label);
    console.log("-".repeat(100));
    console.log("  key              n   dNDCG   95% (questions)      95% (classes)      better worse      p  Holm    dMRR");
    for (const c of cells.filter((x) => x.label === label)) {
      const iv = (r) => (r ? `[${f(r[0])}, ${f(r[1])}]` : "-").padEnd(19);
      console.log(`  ${c.key.padEnd(13)} ${String(c.n).padStart(4)}  ${f(c.delta)}  ${iv(c.ci)} ${iv(c.ciClass)}` +
        `${String(c.up).padStart(6)} ${String(c.down).padStart(5)}  ${c.p.toFixed(4)}  ${c.holm ? "yes" : "no "}   ${f(c.mrr[1] - c.mrr[0])}`);
    }
  }

  // The smallest paired change each key could detect at 5% with 80% power,
  // from the spread of per-question changes under the five small settings
  // (D15 off moves more questions further, so it is left out). With the
  // normal approximation this is (1.96 + 0.84) * sd / sqrt(n); and the
  // questions needed to detect a change of 0.004 are 7.84 * (sd / 0.004)^2
  // (Sakai's topic-set-size design).
  console.log("");
  console.log("Smallest change each key can detect (5%, 80% power), from the per-question");
  console.log("spread under the five settings other than D15:");
  for (const k of KEY_NAMES) {
    const r = resolutionOf(cells, k);
    console.log(`  ${k.padEnd(13)} median sd ${r.sd.toFixed(4)}   detectable ${r.detectable.toFixed(4)}` +
      `   questions needed for 0.004: ${r.needed_for_0_004}`);
  }

  console.log("");
  const sig = cells.filter((c) => c.holm);
  console.log(`${sig.length} of ${m} cells survive Holm's correction at 5%.`);
  const excl = cells.filter((c) => c.ci[0] > 0 || c.ci[1] < 0);
  console.log(`${excl.length} of ${m} have a question-level interval that excludes zero;`);
  console.log(`${cells.filter((c) => c.ciClass && (c.ciClass[0] > 0 || c.ciClass[1] < 0)).length} of ` +
    `${cells.filter((c) => c.ciClass).length} class-key cells still do when whole classes are resampled.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
