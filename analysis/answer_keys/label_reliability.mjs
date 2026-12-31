// Two disjoint label sources. Differences include reporting and population
// differences, so agreement is a reproducibility diagnostic, not a ceiling.
// node analysis/answer_keys/label_reliability.mjs [--json]
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { ROOT, catalogue, loadPayload, loadViewer, loadKey, memoised, nearestByProfile,
  ndcgAt, NDCG_K, METRIC, ONSIDES_KEY, pct } from "../similarity_harness/harness.mjs";
import { bootstrap, mean, mulberry32 } from "../similarity_harness/paired.mjs";
import { provenance } from "./freeze.mjs";

const spec = JSON.parse(readFileSync(ONSIDES_KEY, "utf8"));

export function overlap(us, rest, n) {
  if (!us.size || !rest.size) return null;
  const shared = [...us].filter((x) => rest.has(x)).length;
  // The expected intersection of independent random sets is a*b/(n-1).
  // Account for ties and lists shorter than five.
  return { overlap: shared / Math.min(us.size, rest.size),
    chance: Math.max(us.size, rest.size) / (n - 1),
    jaccard: shared / (us.size + rest.size - shared) };
}

function firstHit(list, peers) {
  return list.findIndex((x) => peers.has(x)) + 1;
}

// For the new nDCG comparison both predictors must rank the exact same
// ingredients, so their ideal DCG is the same. Also retain the original
// first-hit comparison over each predictor's own reachable list.
export function pairedReading(target, label, { peers, half }) {
  const rt = firstHit(target, peers), rl = firstHit(label, peers);
  if (!rt || !rl) return null;
  const out = { target_rr: 1 / rt, label_rr: 1 / rl, target_top1: +(rt === 1), label_top1: +(rl === 1) };
  const available = new Set(label);
  const a = target.filter((id) => available.has(id));
  if (!firstHit(a, peers)) return out;
  const common = new Set(a);
  const gain = (id) => peers.has(id) ? 1 : half.has(id) ? 0.5 : 0;
  return { ...out, target_ndcg: ndcgAt(a.map(gain), NDCG_K),
    label_ndcg: ndcgAt(label.filter((id) => common.has(id)).map(gain), NDCG_K) };
}

function summarize(rows, fields) {
  return Object.fromEntries(fields.map((k) => [k, rows.length ? mean(rows.map((r) => r[k])) : null]));
}

export function splitAnswers(profiles, ingredientOf) {
  const question = new Map();
  for (const [m, rx] of ingredientOf) {
    if (!question.has(rx) || m < question.get(rx)) question.set(rx, m);
  }
  const eligible = (h) => Object.keys(profiles[h])
    .filter((rx) => question.has(rx) && profiles[h][rx].length >= spec.min_effects);
  const us = eligible("us"), rest = new Set(eligible("rest"));
  const common = us.filter((rx) => rest.has(rx)).sort();
  if (common.length < 2) throw new Error("Too few ingredients with both sources");
  const nearest = {}, rankings = {};
  for (const h of ["us", "rest"]) {
    const subset = new Map(common.map((rx) => [rx, new Set(profiles[h][rx])]));
    rankings[h] = new Map();
    nearest[h] = nearestByProfile(subset, spec.peers, spec.half_credit_to, rankings[h]);
  }
  return { us: us.length, rest: rest.size, question, common, nearest, rankings };
}

export function measure(profiles, ingredientOf, viewer) {
  const { us, rest, question, common, nearest, rankings } = splitAnswers(profiles, ingredientOf);
  const candidates = new Set(common), targets = new Map(), pairs = [];
  for (const rx of common) {
    const match = overlap(nearest.us.get(rx).peers, nearest.rest.get(rx).peers, common.length);
    if (match) pairs.push(match);
    const ids = new Set();
    for (const row of viewer.sharedTargets(question.get(rx))) {
      const id = ingredientOf.get(row.molecule.id);
      if (candidates.has(id) && id !== rx) ids.add(id);
    }
    targets.set(rx, [...ids]);
  }
  const directions = {};
  for (const [judge, pred] of [["us", "rest"], ["rest", "us"]]) {
    const rows = common.map((rx) => pairedReading(targets.get(rx), rankings[pred].get(rx),
      nearest[judge].get(rx))).filter(Boolean);
    const matched = rows.filter((r) => r.label_ndcg != null);
    directions[judge] = { predictor: pred, n: rows.length,
      ...summarize(rows, ["target_rr", "label_rr", "target_top1", "label_top1"]),
      matched_n: matched.length, ...summarize(matched, ["target_ndcg", "label_ndcg"]) };
  }
  return { us, rest, common: common.length, comparable: pairs.length,
    ...summarize(pairs, ["overlap", "chance", "jaccard"]),
    overlap_ci: pairs.length ? bootstrap(pairs.map((r) => [r.overlap]), mulberry32(7), 10000) : null,
    directions };
}

export function labelHalves() {
  return JSON.parse(execFileSync("python3",
    [join(ROOT, "analysis", "answer_keys", "label_halves.py")], { maxBuffer: 1 << 28 }));
}

async function main() {
  const data = loadPayload(), viewer = memoised(loadViewer(data));
  // This validates the database against the graph before reading any source split.
  const { ingredientOf } = await loadKey("onsides", data);
  const halves = labelHalves();
  const report = { catalogue: catalogue(data), source: await provenance(), metric: METRIC,
    version: spec.version, scopes: {} };
  for (const scope of Object.keys(spec.scopes)) {
    report.scopes[scope] = measure(halves.profiles[scope], ingredientOf, viewer);
  }
  if (process.argv.includes("--json")) return console.log(JSON.stringify(report, null, 2));
  const fmt = (x) => x == null ? "n/a" : x.toFixed(4);
  console.log("US vs UK/EU/Japan on common ingredients. nDCG uses matched candidates.");
  for (const [scope, r] of Object.entries(report.scopes)) {
    console.log(`${scope}  US ${r.us}  non-US ${r.rest}  common ${r.common}  comparable ${r.comparable}`);
    if (r.comparable) console.log(`  overlap ${pct(r.overlap)}  chance ${pct(r.chance)}  Jaccard ${pct(r.jaccard)}`);
    for (const [judge, d] of Object.entries(r.directions)) {
      console.log(`  judged by ${judge}   ${METRIC} (n=${d.matched_n}) labels ${fmt(d.label_ndcg)}  targets ${fmt(d.target_ndcg)}` +
        `   MRR (n=${d.n}) labels ${fmt(d.label_rr)}  targets ${fmt(d.target_rr)}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exitCode = 2; });
}
