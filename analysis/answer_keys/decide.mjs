// Apply the adoption rule (adoption_rule.json) to candidate changes of the
// scoring constants. Read-only: it reports a verdict, and changes no constant.
//
//   node analysis/answer_keys/decide.mjs                        # the six settings of §2
//   node analysis/answer_keys/decide.mjs evidence_curated=1.0 target_weight_broad=1.0
//   node analysis/answer_keys/decide.mjs a=1 b=2 --confirm a=1  # then read the pairwise key, once
//   node analysis/answer_keys/decide.mjs ... --json | --b 2000 | --skip-listed
//
// docs/SIMILARITY-HARNESS.md §20. Test the unfiltered nDCG@10 change
// under the five adoption keys. Only positive changes surviving Holm count.
// The two ATC benchmarks never enter this comparison, even as extra tests.
//
// Name every candidate that was considered, not only the winner: the Holm
// family is the cells this run grades, so a candidate run alone after a wider
// search would be judged by a laxer correction than its search earned.
//
// The pairwise key is held out. It is read only under --confirm, for one
// candidate that has already qualified, and only its negatives, opposites and
// ordering are tested, each against no worse. Reading it to choose between
// candidates would make it a sweep target, which is what holding it out
// prevents; reading it more than once per change is the same thing slowly.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, HarnessError, loadPayload, loadViewer as load, loadKey, grade, patchConstant,
  CONSTANTS, KEYS, METRIC, skippingListed, memoised, catalogue, describeCatalogue, pct }
  from "../similarity_harness/harness.mjs";
import { holm, compareGrades, signed, SETTINGS } from "../similarity_harness/paired.mjs";
import { loadPairs, rankerFor, gradePairs } from "./pairs.mjs";

export const RULE = join(ROOT, "analysis", "answer_keys", "adoption_rule.json");

export function loadRule(path = RULE) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/** Problems with the rule file itself, as strings; empty when sound. */
export function validateRule(rule, keyNames) {
  const out = [];
  for (const k of ["version", "frozen", "changelog", "test", "keys", "adopt_when", "comparisons"]) {
    if (!(k in rule)) out.push(`adoption_rule.json has no ${k}`);
  }
  if (out.length) return out;
  if (!rule.changelog.some((c) => c.version === rule.version)) {
    out.push(`no changelog entry for version ${rule.version}`);
  }
  if (rule.test.statistic !== METRIC) out.push(`the harness requires ${METRIC}`);
  if (!Array.isArray(rule.report_only)) return [...out, "report_only must list the benchmark keys"];
  for (const k of rule.report_only) {
    if (!keyNames.includes(k)) out.push(`unknown benchmark ${k}`);
    if (rule.keys[k]) out.push(`${k} cannot be both a benchmark and an adoption key`);
  }
  for (const k of keyNames) {
    if (!rule.keys[k] && !rule.report_only.includes(k)) out.push(`key ${k} has no provenance in the rule`);
  }
  for (const [k, v] of Object.entries(rule.keys)) {
    if (!keyNames.includes(k)) out.push(`the rule names ${k}, which the harness has no key for`);
    if (typeof v.provenance !== "string" || !v.provenance) out.push(`${k}: no provenance`);
    if (typeof v.reads_curation !== "boolean") out.push(`${k}: reads_curation is not a boolean`);
  }
  const a = rule.adopt_when;
  if (!(a.min_provenances_detected >= 1)) out.push("adopt_when.min_provenances_detected is not a count");
  if (typeof a.one_reading_no_curation !== "boolean") out.push("adopt_when.one_reading_no_curation is not a boolean");
  if (!Array.isArray(a.pairwise_key?.no_worse)) out.push("adopt_when.pairwise_key.no_worse is not a list");
  if (!(rule.test.alpha > 0 && rule.test.alpha < 1)) out.push("test.alpha is not a probability");
  return out;
}

/**
 * The rule's verdict on one candidate, from its cells (one per key, each with
 * `key`, `delta` and `holm` set). Pure, so the rule can be tested without a
 * build.
 */
export function verdict(cells, rule) {
  const eligible = cells.filter((c) => Object.hasOwn(rule.keys, c.key));
  const better = eligible.filter((c) => c.holm && c.delta > 0).map((c) => c.key);
  const worse = eligible.filter((c) => c.holm && c.delta < 0).map((c) => c.key);
  const provenances = [...new Set(better.map((k) => rule.keys[k].provenance))];
  const noCuration = better.filter((k) => !rule.keys[k].reads_curation);
  const a = rule.adopt_when;
  const reasons = [];
  if (provenances.length < a.min_provenances_detected) {
    reasons.push(`detected under ${provenances.length} provenance(s), ` +
      `${a.min_provenances_detected} needed`);
  }
  if (a.one_reading_no_curation && !noCuration.length) {
    reasons.push("detected under no key that reads no curation");
  }
  // Diagnostic only. A loss under a third key is not a veto in v1.1.0.
  const conflict = better.length > 0 && worse.length > 0;
  return { better, worse, conflict, provenances, noCuration, qualifies: !reasons.length, reasons };
}

/**
 * The pairwise key's check, once, after a candidate has qualified: each
 * reading in `no_worse` must be no lower under the candidate. Pure.
 */
export function confirmation(before, after, rule) {
  const read = (s, what) => (what === "ordering" ? s.ordering.auc : s[what].rate);
  const rows = rule.adopt_when.pairwise_key.no_worse.map((what) => {
    const b = read(before, what), a = read(after, what);
    return { what, before: b, after: a, ok: a >= b - 1e-12 };
  });
  return { rows, confirmed: rows.every((r) => r.ok) };
}

/** "name=value" to [name, value], checked against the sweepable constants. */
export function parseCandidate(arg) {
  const m = /^([a-z_]+)=([0-9.]+)$/.exec(arg);
  if (!m) throw new HarnessError(`a candidate is constant=value, not ${arg}`);
  const [, name, raw] = m;
  const spec = CONSTANTS[name];
  if (!spec) throw new HarnessError(`no such constant: ${name}; use ${Object.keys(CONSTANTS).join(", ")}`);
  const value = Number(raw);
  if (value === spec.current) throw new HarnessError(`${name} is already ${value}; that is no change`);
  return { name, value, label: `${name} ${spec.current} -> ${value}` };
}

async function main() {
  const argv = process.argv.slice(2);
  const flag = (f) => argv.includes(f);
  const valueOf = (f) => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : null);
  const B = valueOf("--b") ? Number(valueOf("--b")) : null;
  const confirmArg = valueOf("--confirm");
  const skipListed = flag("--skip-listed");
  const asJson = flag("--json");
  const positional = argv.filter((a, i) => !a.startsWith("--") &&
    !["--b", "--confirm"].includes(argv[i - 1]));

  const rule = loadRule();
  const keyNames = Object.keys(rule.keys);
  const problems = validateRule(rule, Object.keys(KEYS));
  if (problems.length) throw new HarnessError("adoption_rule.json does not validate:\n  " + problems.join("\n  "));

  const candidates = positional.length ? positional.map(parseCandidate)
    : SETTINGS.map(([name, value]) => parseCandidate(`${name}=${value}`));
  let confirmIdx = -1;
  if (confirmArg) {
    const c = parseCandidate(confirmArg);
    confirmIdx = candidates.findIndex((x) => x.name === c.name && x.value === c.value);
    if (confirmIdx < 0) throw new HarnessError(`--confirm ${confirmArg} is not one of the candidates graded`);
  }

  const data = loadPayload();
  const viewerFor = (patch) => memoised(skipListed ? skippingListed(load(data, patch)) : load(data, patch));
  const keys = {};
  for (const k of keyNames) keys[k] = await loadKey(k, data);
  const base = viewerFor();
  const baseGrades = {};
  for (const k of keyNames) baseGrades[k] = grade(base, keys[k]);

  const resamples = B ?? rule.test.resamples;
  const cells = [];
  // One candidate's viewer at a time: each is a whole realm with every list it
  // was asked for cached, and six of them held at once exhaust the heap.
  for (const c of candidates) {
    const viewer = viewerFor(patchConstant(c.name, c.value));
    for (const k of keyNames) {
      const g = grade(viewer, keys[k]);
      const cell = compareGrades(baseGrades[k], g, keys[k],
        { B: resamples, label: `${c.label} under ${k}` });
      cells.push({ candidate: c.label, key: k, ...cell });
    }
  }
  holm(cells, rule.test.alpha);
  const verdicts = candidates.map((c) => verdict(cells.filter((x) => x.candidate === c.label), rule));

  let confirmed = null;
  if (confirmIdx >= 0) {
    if (!verdicts[confirmIdx].qualifies) {
      throw new HarnessError(`${candidates[confirmIdx].label} does not qualify under the rule, ` +
        "so the pairwise key is not read for it");
    }
    const { spec } = loadPairs(data);
    const before = gradePairs(spec, rankerFor(data, base)).summary;
    const chosen = candidates[confirmIdx];
    const after = gradePairs(spec,
      rankerFor(data, viewerFor(patchConstant(chosen.name, chosen.value)))).summary;
    confirmed = { candidate: candidates[confirmIdx].label, pairs_version: spec.version,
      ...confirmation(before, after, rule) };
  }

  const cat = catalogue(data);
  if (asJson) {
    process.stdout.write(JSON.stringify({
      rule: rule.version, metric: METRIC, catalogue: cat, skip_listed: skipListed, resamples,
      cells: cells.map(({ ciClass, ...cell }) => ({ ...cell, ci_class: ciClass })),
      verdicts: candidates.map((c, i) => ({ candidate: c.label, ...verdicts[i] })),
      ...(confirmed ? { confirmation: confirmed } : {}),
    }) + "\n");
    return;
  }

  console.log(`Adoption rule v${rule.version}, ${METRIC} (frozen ${rule.frozen}), ${candidates.length} candidate(s) ` +
    `x ${keyNames.length} keys = ${cells.length} cells, Holm at ${rule.test.alpha}, B = ${resamples}`);
  console.log(describeCatalogue(cat, skipListed));
  console.log("=".repeat(162));
  const iv = (r) => (r ? `[${signed(r[0])}, ${signed(r[1])}]` : "-").padEnd(19);
  const formatPair = (x) => (x[0] == null ? "-".padEnd(15) : `${x[0].toFixed(4)}->${x[1].toFixed(4)}`);
  candidates.forEach((c, i) => {
    console.log("");
    console.log(c.label);
    console.log("-".repeat(162));
    console.log("  key              n  nDCG@10           dNDCG   95% (questions)     95% (classes)       nDCG by class     better worse      p  Holm  MRR              MRR by class");
    for (const x of cells.filter((y) => y.candidate === c.label)) {
      console.log(`  ${x.key.padEnd(13)} ${String(x.n).padStart(4)}  ${formatPair(x.ndcg)}  ${signed(x.delta)}  ${iv(x.ci)} ${iv(x.ciClass)} ` +
        `${formatPair(x.class_ndcg)}  ${String(x.up).padStart(6)} ${String(x.down).padStart(5)}  ${x.p.toFixed(4)}  ${x.holm ? "yes" : "no "}   ` +
        `${formatPair(x.mrr)}  ${formatPair(x.class_mrr)}`);
    }
    const v = verdicts[i];
    console.log(`  detected better under: ${v.better.join(", ") || "none"}` +
      (v.worse.length ? `; detected worse under: ${v.worse.join(", ")}` : ""));
    if (v.conflict) console.log("  Review conflicting gains and losses. The current rule has no loss veto.");
    console.log(`  ${v.qualifies ? "QUALIFIES" : "does not qualify"}` +
      (v.reasons.length ? `: ${v.reasons.join("; ")}` : ` (${v.provenances.join(", ")})`));
  });

  if (confirmed) {
    console.log("");
    console.log(`Held-out pairwise key v${confirmed.pairs_version}, read once for ${confirmed.candidate}:`);
    for (const r of confirmed.rows) {
      console.log(`  ${r.what.padEnd(9)} ${pct(r.before)} -> ${pct(r.after)}   ${r.ok ? "no worse" : "WORSE"}`);
    }
    console.log(`  ${confirmed.confirmed ? "CONFIRMED" : "NOT CONFIRMED"}`);
  } else {
    console.log("");
    console.log("The pairwise key was not read. It is read once, with --confirm, for a");
    console.log("candidate that qualifies, after it is chosen.");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    if (err instanceof HarnessError) {
      console.error("adoption rule: " + err.message);
      process.exit(2);
    }
    throw err;
  });
}
