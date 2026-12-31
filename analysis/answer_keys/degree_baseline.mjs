// What a ranker that knows only how connected each candidate is would grade
// under each key. Read-only.
//
//   node analysis/answer_keys/degree_baseline.mjs
//
// In gene-function prediction a
// ranking by node degree alone scored far above chance (Gillis & Pavlidis
// 2011), and most of the performance of network link prediction was
// attributable to degree (Zietz et al. 2024); both ask for a degree-only
// baseline beside any grade. Here each question keeps the list the page ranks
// (the molecules sharing a target with it), and the baseline orders that list
// by the length of each candidate's own list, ignoring the question: longest
// first, and shortest first as a second reading. Beside both: the real
// ranking and the same lists shuffled, in closed form as chance.mjs has it.
// A key under which the degree-only ranker beats the shuffle rewards being
// well studied; one under which it does not, does not.
import { loadPayload, loadViewer, loadKey, memoised, grade } from "../similarity_harness/harness.mjs";

const KEYS = ["atc", "atc-repaired", "mesh", "epc", "pe", "onsides", "onsides-all"];
const data = loadPayload();
const real = memoised(loadViewer(data));
const degree = (id) => real.sharedTargets(id).length;

const reordered = (sign) => new Proxy(real, {
  get: (t, prop) => prop !== "sharedTargets" ? t[prop] : (id) =>
    [...real.sharedTargets(id)].sort((a, b) =>
      sign * (degree(b.molecule.id) - degree(a.molecule.id)) || a.molecule.id - b.molecule.id),
});

/** The expected MRR of the same lists in random order (chance.mjs). */
function shuffled(viewer, key) {
  let n = 0, mrr = 0;
  for (const id of key.labelled) {
    const peers = key.peersOf(id);
    const ids = viewer.sharedTargets(id).map((r) => r.molecule.id);
    const L = ids.length, K = ids.filter((m) => peers.has(m)).length;
    if (!K) continue;
    n++;
    let p = K / L, s = p;
    for (let r = 2; r <= L - K + 1; r++) { p *= (L - r - K + 2) / (L - r + 1); s += p / r; }
    mrr += s;
  }
  return mrr / n;
}

console.log("key | questions | MRR | shuffled | degree only, longest list first | shortest first");
for (const k of KEYS) {
  const key = await loadKey(k, data);
  const g = grade(real, key), hi = grade(reordered(1), key), lo = grade(reordered(-1), key);
  console.log(`${k} | ${g.scoreable} | ${g.mrr.toFixed(4)} | ${shuffled(real, key).toFixed(4)} | ` +
    `${hi.mrr.toFixed(4)} | ${lo.mrr.toFixed(4)}`);
}
