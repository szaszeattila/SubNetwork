// Each key's resolution: the smallest paired nDCG@10 change it can detect.
// Read-only.
//
//   node analysis/answer_keys/resolution.mjs
//   node analysis/answer_keys/resolution.mjs --json    # the shape scripts/cohort/status.py reads
//   node analysis/answer_keys/resolution.mjs --skip-listed
//
// docs/ANSWER-KEYS-REVIEW.md §7, step 1: a key's resolution is stated beside
// its grade, as Status states its coverage. This also covers the ATC benchmarks. For
// each key we measure the spread of per-question changes in
// nDCG@10 under the five small settings of SIMILARITY-HARNESS §15,
// their median, and from it the smallest change detectable at 5% with 80%
// power, 2.8 * sd / sqrt(n). An order of magnitude, not a design; a change
// under it is a sign, never a finding (adoption_rule.json).

import { HarnessError, loadPayload, loadViewer as load, loadKey, grade, patchConstant,
  METRIC, KEYS, skippingListed, memoised, catalogue, describeCatalogue } from "../similarity_harness/harness.mjs";
import { pairedDeltas, ndcgScores, reciprocalRanks, sd, median, detectable, questionsNeeded, SMALL_SETTINGS }
  from "../similarity_harness/paired.mjs";

export const KEY_NAMES = Object.keys(KEYS);

export async function resolution(data, { skipListed = false, keyNames = KEY_NAMES } = {}) {
  const viewerFor = (patch) => memoised(skipListed ? skippingListed(load(data, patch)) : load(data, patch));
  const keys = {};
  for (const k of keyNames) keys[k] = await loadKey(k, data);
  const base = viewerFor();
  // Keep the historical MRR resolution separate for comparisons in Status.
  const grades = {}, sds = {}, rrSds = {};
  for (const k of keyNames) {
    grades[k] = grade(base, keys[k]);
    sds[k] = [];
    rrSds[k] = [];
  }
  for (const [name, value, label] of SMALL_SETTINGS) {
    const viewer = viewerFor(patchConstant(name, value));
    for (const k of keyNames) {
      const before = grades[k], after = grade(viewer, keys[k]);
      const spread = (scores) => sd(pairedDeltas(scores(before), scores(after), `${label} under ${k}`).deltas);
      sds[k].push(spread(ndcgScores));
      rrSds[k].push(spread(reciprocalRanks));
    }
  }
  return Object.fromEntries(keyNames.map((k) => {
    const n = grades[k].scoreable, s = median(sds[k]);
    return [k, { n, ndcg: grades[k].ndcg, class_ndcg: grades[k].classNdcg,
      mrr_detectable: detectable(median(rrSds[k]), n),
      sd: s, detectable: detectable(s, n), needed_for_0_004: questionsNeeded(s, 0.004) }];
  }));
}

async function main() {
  const argv = process.argv.slice(2);
  const skipListed = argv.includes("--skip-listed");
  const data = loadPayload();
  const res = await resolution(data, { skipListed });
  if (argv.includes("--json")) {
    process.stdout.write(JSON.stringify({ metric: METRIC, catalogue: catalogue(data), skip_listed: skipListed, keys: res }) + "\n");
    return;
  }
  console.log(`Smallest paired ${METRIC} change each key can detect (5%, 80% power), from the`);
  console.log("median per-question spread under the five settings other than D15");
  console.log(describeCatalogue(catalogue(data), skipListed));
  console.log("=".repeat(80));
  for (const [k, r] of Object.entries(res)) {
    console.log(`  ${k.padEnd(13)} n ${String(r.n).padStart(4)}   median sd ${r.sd.toFixed(4)}   ` +
      `detectable ${r.detectable.toFixed(4)}   questions for 0.004: ${r.needed_for_0_004}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    if (err instanceof HarnessError) {
      console.error("resolution: " + err.message);
      process.exit(2);
    }
    throw err;
  });
}
