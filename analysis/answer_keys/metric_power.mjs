// Which per-question metric lets a key see a change: first-hit reciprocal
// rank, average precision, binary nDCG@10 or AUC. Read-only.
//
//   node analysis/answer_keys/metric_power.mjs
//   node analysis/answer_keys/metric_power.mjs --skip-listed
//
// docs/ANSWER-KEYS-REDESIGN.md section 4. For each key and each of the six
// SETTINGS of paired.mjs, the paired t statistic (mean change / sd * sqrt(n))
// over the same questions under four metrics:
//   RR   the first classmate's reciprocal rank (used by adoption rule v1.0.0)
//   AP   average precision over every classmate (one not in the list adds 0)
//   nDCG@10  binary gains, the top ten only, as the harness's nDCG@10 without half credit
//   AUC  the share of the catalogue's other molecules each classmate outranks,
//        averaged over classmates; molecules not in the list tie at the bottom
// The questions are those RR can score. The statistic is scale-free, so |t|
// compares across metrics (Sakai 2006's discriminative power, in its simplest
// paired form). Unfiltered, and the label key's half credit is not read: a
// classmate is a peer. No bootstrap or Holm here; decide.mjs does that.
import { loadPayload, loadViewer, loadKey, patchConstant, memoised, skippingListed, ndcgAt }
  from "../similarity_harness/harness.mjs";
import { SETTINGS, mean, sd } from "../similarity_harness/paired.mjs";

const KEYS = ["atc", "atc-repaired", "mesh", "epc", "pe", "onsides", "onsides-all"];
const skip = process.argv.includes("--skip-listed");
const data = loadPayload();

function perQuestion(viewer, key, universe) {
  const out = new Map();
  for (const id of key.labelled) {
    const peers = key.peersOf(id);
    if (!peers.size) continue;
    const rows = viewer.sharedTargets(id);
    const L = rows.length;
    const ids = rows.map((r) => r.molecule.id);
    let first = 0, hits = 0, apSum = 0;
    const peerRanks = [];
    for (let i = 0; i < ids.length; i++) {
      if (peers.has(ids[i])) {
        if (!first) first = i + 1;
        hits++; apSum += hits / (i + 1); peerRanks.push(i + 1);
      }
    }
    if (!first) continue;
    // AUC over the whole catalogue: each classmate against every non-classmate;
    // molecules absent from the list tie with each other at the bottom.
    const nonPeers = universe - 1 - peers.size;
    const nonPeersListed = L - peerRanks.length;
    const pos = new Map(ids.map((m, i) => [m, i]));
    let auc = 0;
    for (const p of peers) {
      const i = pos.get(p);
      if (i === undefined) auc += 0.5 * (nonPeers - nonPeersListed) / nonPeers;
      else {
        const peersAbove = peerRanks.filter((r) => r - 1 < i).length;
        const nonPeersAbove = i - peersAbove;
        auc += (nonPeers - nonPeersAbove) / nonPeers;
      }
    }
    auc /= peers.size;
    const ndcg10 = ndcgAt(ids.map((m) => (peers.has(m) ? 1 : 0)), 10);
    out.set(id, { rr: 1 / first, ap: apSum / peers.size, auc, ndcg10 });
  }
  return out;
}

const viewerFor = (patch) => { const v = memoised(loadViewer(data, patch)); return skip ? skippingListed(v) : v; };
const base = viewerFor();
const universe = data.molecules.length - (skip ? data.molecules.filter((m) => m.admission_reason === 'listed_only').length : 0);
const keys = {};
for (const k of KEYS) keys[k] = await loadKey(k, data);
const baseQ = {};
for (const k of KEYS) baseQ[k] = perQuestion(base, keys[k], universe);
console.log(`universe ${universe}${skip ? " (listed skipped)" : ""}`);
console.log("setting | key | n | t(RR) | t(AP) | t(AUC) | t(nDCG@10)");
for (const [name, value, label] of SETTINGS) {
  const v = viewerFor(patchConstant(name, value));
  for (const k of KEYS) {
    const after = perQuestion(v, keys[k], universe);
    const t = {};
    for (const m of ["rr", "ap", "auc", "ndcg10"]) {
      const d = [];
      for (const [id, b] of baseQ[k]) { const a = after.get(id); if (a) d.push(a[m] - b[m]); }
      const s = sd(d);
      t[m] = s > 0 ? mean(d) / s * Math.sqrt(d.length) : 0;
      t.n = d.length;
    }
    console.log(`${label} | ${k} | ${t.n} | ${t.rr.toFixed(2)} | ${t.ap.toFixed(2)} | ${t.auc.toFixed(2)} | ${t.ndcg10.toFixed(2)}`);
  }
}
