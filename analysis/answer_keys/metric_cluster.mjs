// Whether a metric's larger paired statistic survives when whole classes, not
// questions, are the unit. Read-only.
//
//   node analysis/answer_keys/metric_cluster.mjs
//
// A check on metric_power.mjs (docs/ANSWER-KEYS-REDESIGN.md section 4), which found that average
// precision and nDCG@10 give a larger paired t than first-hit reciprocal rank
// on the same questions. Both read every classmate, and one constant moves a
// class's members together, so a question-level statistic counts one class's
// movement many times. For each key and each of the six SETTINGS of paired.mjs
// this prints two statistics under RR, AP and nDCG@10:
//   tq  mean change / sd * sqrt(questions)
//   tc  mean change / its cluster-robust standard error, the clusters being
//       each question's first class with a classmate (`firstClass`, as the
//       class bootstrap of paired.mjs places it)
// The label keys have no classes; each question is its own cluster and tc = tq.
// The closing lines count the cells whose |t| passes Bonferroni across the run
// with the normal approximation, a conservative stand-in for the rule's
// sign-flip test with Holm. Unfiltered, binary gains; adopts nothing.
import { loadPayload, loadViewer, loadKey, patchConstant, memoised, ndcgAt }
  from "../similarity_harness/harness.mjs";
import { SETTINGS, mean, sd, firstClass } from "../similarity_harness/paired.mjs";

const KEYS = ["atc", "atc-repaired", "mesh", "epc", "pe", "onsides", "onsides-all"];
const METRICS = ["rr", "ap", "ndcg10"];
const data = loadPayload();

function perQuestion(viewer, key) {
  const out = new Map();
  for (const id of key.labelled) {
    const peers = key.peersOf(id);
    if (!peers.size) continue;
    const ids = viewer.sharedTargets(id).map((r) => r.molecule.id);
    let first = 0, hits = 0, apSum = 0;
    for (let i = 0; i < ids.length; i++) {
      if (peers.has(ids[i])) { if (!first) first = i + 1; hits++; apSum += hits / (i + 1); }
    }
    if (!first) continue;
    out.set(id, { rr: 1 / first, ap: apSum / peers.size,
      ndcg10: ndcgAt(ids.map((m) => (peers.has(m) ? 1 : 0)), 10) });
  }
  return out;
}

/** The mean change over its cluster-robust standard error, and the cluster count. */
function clusterT(ids, deltas, key) {
  const by = new Map();
  ids.forEach((id, i) => {
    const c = firstClass(key, id) ?? `self:${id}`;
    if (!by.has(c)) by.set(c, { s: 0, n: 0 });
    const g = by.get(c); g.s += deltas[i]; g.n++;
  });
  const N = deltas.length, G = by.size, m = mean(deltas);
  let v = 0;
  for (const g of by.values()) v += (g.s - g.n * m) ** 2;
  const se = Math.sqrt((G / (G - 1)) * v) / N;
  return { t: se > 0 ? m / se : 0, G };
}

const base = memoised(loadViewer(data));
const keys = {}, baseQ = {};
for (const k of KEYS) { keys[k] = await loadKey(k, data); baseQ[k] = perQuestion(base, keys[k]); }
const rows = [];
console.log("setting | key | questions | classes | RR tq tc | AP tq tc | nDCG@10 tq tc");
for (const [name, value, label] of SETTINGS) {
  const v = memoised(loadViewer(data, patchConstant(name, value)));
  for (const k of KEYS) {
    const after = perQuestion(v, keys[k]);
    const ids = [...baseQ[k].keys()].filter((id) => after.has(id));
    const row = { n: ids.length };
    for (const m of METRICS) {
      const d = ids.map((id) => after.get(id)[m] - baseQ[k].get(id)[m]);
      const s = sd(d);
      const c = clusterT(ids, d, keys[k]);
      row[m] = { tq: s > 0 ? mean(d) / s * Math.sqrt(d.length) : 0, tc: c.t };
      row.G = c.G;
    }
    rows.push(row);
    console.log(`${label} | ${k} | ${row.n} | ${row.G === row.n ? "-" : row.G} | ` +
      METRICS.map((m) => `${row[m].tq.toFixed(2)} ${row[m].tc.toFixed(2)}`).join(" | "));
  }
}
// Two-sided 0.05 / 42 under the normal approximation.
const Z = 3.04;
console.log(`\ncells of ${rows.length} with |t| > ${Z}`);
for (const m of METRICS) {
  console.log(`${m}: by question ${rows.filter((r) => Math.abs(r[m].tq) > Z).length}, ` +
    `by class ${rows.filter((r) => Math.abs(r[m].tc) > Z).length}`);
}
