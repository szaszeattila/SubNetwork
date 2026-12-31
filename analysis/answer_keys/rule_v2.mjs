// Executable specification for step 8. No viewer, search defaults or holdout
// loaders. The dated runs and decide.mjs retain their original v1.1.0 rule.
import { readFileSync } from "node:fs";
import { HarnessError } from "../similarity_harness/harness.mjs";
import { holm, mean, ndcgScores, pairedDeltas } from "../similarity_harness/paired.mjs";
import { groupedDeltas, groupsOf } from "./baseline.mjs";

const rule = JSON.parse(readFileSync(new URL("./adoption_rule_v2.json", import.meta.url)));
const { primary, diagnostic, test, confirmation } = rule;
const keys = [...primary, ...diagnostic];
const unit = (x) => Number.isFinite(x) && x >= 0 && x <= 1;

// Use the baseline's grouped calculation (sign seed 17, bootstrap seed 19).
// A cell's p-value is always grouped, never the ordinary question test.
export function groupedCell(candidate, name, key, before, after) {
  const a = ndcgScores(before), b = ndcgScores(after);
  const { ids, deltas } = pairedDeltas(a, b, name);
  if (!ids.length || ids.some((id) => !unit(a.get(id)) || !unit(b.get(id)))) {
    throw new HarnessError(`Missing or invalid nDCG for ${name}`);
  }
  if (before.unanswerable !== after.unanswerable ||
      ids.some((id) => before.ranks.get(id).listed !== after.ranks.get(id).listed)) {
    throw new HarnessError(`Reachable list size changed for ${name}`);
  }
  if (!keys.includes(name) || name.startsWith("onsides") !== Boolean(key.ingredientOf)) {
    throw new HarnessError(`Wrong grouping for ${name}`);
  }
  return { candidate, key: name, n: ids.length, unanswerable: before.unanswerable,
    ndcg: [mean([...a.values()]), mean([...b.values()])], delta: mean(deltas),
    up: deltas.filter((d) => d > 0).length, down: deltas.filter((d) => d < 0).length,
    grouped: { groups: groupsOf(ids, deltas, key).size, resamples: test.resamples,
      ...groupedDeltas(ids, deltas, key, test.resamples, 0, test) } };
}

// Require a complete rectangular family in the registered candidate order.
// Copy the grouped p-values so neither prior Holm decisions nor ordinary
// p-values can leak in. Diagnostics never enter the primary correction.
export function screen(candidates, cells) {
  if (!candidates.length || candidates.some((c) => typeof c !== "string" || !c.trim()) ||
      new Set(candidates).size !== candidates.length || cells.length !== candidates.length * keys.length) {
    throw new HarnessError("Expected distinct registered candidates and a complete family");
  }
  const sizes = new Map();
  const rows = candidates.map((candidate) => {
    const tests = keys.map((key) => {
      const matches = cells.filter((c) => c.candidate === candidate && c.key === key);
      const { n, delta, grouped } = matches[0] ?? {};
      if (matches.length !== 1 || !Number.isFinite(delta) || Math.abs(delta) > 1 ||
          grouped?.resamples !== test.resamples || !unit(grouped.p) ||
          !Number.isInteger(n) || n < 1 || (sizes.has(key) && sizes.get(key) !== n)) {
        throw new HarnessError(`Missing, duplicate or invalid test for ${candidate} under ${key}`);
      }
      sizes.set(key, n);
      return { key, n, delta, p: grouped.p };
    });
    return { candidate, tests };
  });
  for (const family of [primary, diagnostic]) {
    holm(rows.flatMap((r) => r.tests.filter((x) => family.includes(x.key))), test.alpha);
  }
  let selected = null, best = -Infinity;
  const verdicts = rows.map(({ candidate, tests }) => {
    const required = tests.filter((x) => primary.includes(x.key));
    const failed = required.filter((x) => !x.holm || x.delta < rule.screen.min_delta_inclusive);
    const minimum = Math.min(...required.map((x) => x.delta));
    const losses = tests.filter((x) => x.holm && x.delta < 0).map((x) => x.key);
    const conflict = losses.length > 0 && tests.some((x) => x.holm && x.delta > 0);
    if (!failed.length && minimum > best) {
      selected = candidate;
      best = minimum;
    }
    return { candidate, tests, losses, conflict, failed: failed.map((x) => x.key),
      qualifies: !failed.length, minimum };
  });
  return { rule: rule.version, verdicts, selected };
}

// read is lazy. Only the selected candidate can trigger it. The public
// repository cannot enforce one-time use across processes (see protocol).
export function confirm(result, candidate, read) {
  if (result.rule !== rule.version || !candidate || candidate !== result.selected ||
      !result.verdicts.some((v) => v.candidate === candidate && v.qualifies)) {
    throw new HarnessError("Confirmation requires the single selected candidate");
  }
  const { pairs, triplets } = read(candidate);
  const { before, after } = pairs;
  const t = triplets.overall, spec = confirmation.triplets;
  if (pairs.version !== confirmation.pairs.version || triplets.version !== spec.version ||
      t.n !== spec.questions || t.anchors !== spec.anchors) {
    throw new HarnessError("Wrong confirmation keys or coverage");
  }
  for (const [kind, count] of Object.entries(confirmation.pairs.directions)) {
    if (before[kind].asked !== count || after[kind].asked !== count ||
        !Number.isInteger(before[kind].reachable) || before[kind].reachable < 0 ||
        before[kind].reachable > count || before[kind].reachable !== after[kind].reachable ||
        !unit(before[kind].rate) || !unit(after[kind].rate)) {
      throw new HarnessError(`Invalid pairwise ${kind} coverage or rate`);
    }
  }
  if (!Number.isInteger(before.ordering.lists) || before.ordering.lists < 1 ||
      before.ordering.lists !== after.ordering.lists ||
      !unit(before.ordering.auc) || !unit(after.ordering.auc)) {
    throw new HarnessError("Invalid ordering coverage or AUC");
  }
  for (const s of [t.before, t.after]) {
    if (!Number.isInteger(s.correct) || s.correct < 0 || s.correct > t.n || !unit(s.anchor_mean)) {
      throw new HarnessError("Invalid triplet result");
    }
  }
  const eps = confirmation.rate_tolerance;
  const checks = confirmation.pairs.no_worse.map((what) => {
    const value = (s) => what === "ordering" ? s.ordering.auc : s[what].rate;
    return { what, ok: value(after) >= value(before) - eps };
  });
  for (const what of spec.strict_gain) {
    checks.push({ what, ok: t.after[what] > t.before[what] + eps });
  }
  return { candidate, pairs, triplets, checks, confirmed: checks.every((c) => c.ok) };
}
