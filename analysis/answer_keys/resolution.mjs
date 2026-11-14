// Each key's resolution: the smallest paired MRR change it can detect.
// Read-only.
//
//   node analysis/answer_keys/resolution.mjs
//   node analysis/answer_keys/resolution.mjs --json    # the shape scripts/cohort/status.py reads
//   node analysis/answer_keys/resolution.mjs --skip-listed
//
// docs/ANSWER-KEYS-REVIEW.md §7, step 1: a key's resolution is stated beside
// its grade, as Status states its coverage. It is power.mjs's last table
// without the bootstraps: per key, the spread of per-question changes in
// reciprocal rank under the five small settings of SIMILARITY-HARNESS §15,
// their median, and from it the smallest change detectable at 5% with 80%
// power, 2.8 * sd / sqrt(n). An order of magnitude, not a design; a change
// under it is a sign, never a finding (adoption_rule.json).

import { HarnessError, loadPayload, loadViewer as load, loadKey, grade, patchConstant,
  skippingListed, memoised, catalogue, describeCatalogue } from "../similarity_harness/harness.mjs";
import { pairedDeltas, reciprocalRanks, sd, median, detectable, questionsNeeded, SMALL_SETTINGS }
  from "../similarity_harness/paired.mjs";

export const KEY_NAMES = ["atc", "atc-repaired", "mesh", "epc", "pe", "onsides", "onsides-all"];

export async function resolution(data, { skipListed = false, keyNames = KEY_NAMES } = {}) {
  const viewerFor = (patch) => memoised(skipListed ? skippingListed(load(data, patch)) : load(data, patch));
  const keys = {};
  for (const k of keyNames) keys[k] = await loadKey(k, data);
  const base = viewerFor();
  const baseRR = {}, sds = {};
  for (const k of keyNames) { baseRR[k] = reciprocalRanks(grade(base, keys[k])); sds[k] = []; }
  for (const [name, value, label] of SMALL_SETTINGS) {
    const viewer = viewerFor(patchConstant(name, value));
    for (const k of keyNames) {
      const { deltas } = pairedDeltas(baseRR[k], reciprocalRanks(grade(viewer, keys[k])), `${label} under ${k}`);
      sds[k].push(sd(deltas));
    }
  }
  return Object.fromEntries(keyNames.map((k) => {
    const n = baseRR[k].size, s = median(sds[k]);
    return [k, { n, sd: s, detectable: detectable(s, n), needed_for_0_004: questionsNeeded(s, 0.004) }];
  }));
}

async function main() {
  const argv = process.argv.slice(2);
  const skipListed = argv.includes("--skip-listed");
  const data = loadPayload();
  const res = await resolution(data, { skipListed });
  if (argv.includes("--json")) {
    process.stdout.write(JSON.stringify({ catalogue: catalogue(data), skip_listed: skipListed, keys: res }) + "\n");
    return;
  }
  console.log("Smallest paired MRR change each key can detect (5%, 80% power), from the");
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
