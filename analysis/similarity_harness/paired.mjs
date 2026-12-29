// Paired comparison of two settings of the score over one key's questions.
// Read-only, like the rest of the harness.
//
// The decision rule of docs/ANSWER-KEYS-REVIEW.md §7, step 1. A sweep used to
// print an MRR change and nothing else, and §15 of the harness read signs of
// +0.004 as findings. A sign is a finding only when the change is larger than
// the key's own sampling noise, which is measured the way information
// retrieval compares two systems over one question set (Smucker, Allan &
// Carterette 2007): per question, nDCG@10 before and after, then
//
// - a paired bootstrap over questions for a 95% interval on the nDCG@10 change;
// - for a class key, the same bootstrap resampling whole classes, since a
//   constant moves a class's members together (each question sits in its
//   first class with a classmate, `firstClass`; the label key has no classes);
// - a two-sided sign-flip randomisation test of the mean change;
// - Holm's correction across every cell the run actually grades.
//
// power.mjs, sweep.mjs and decide.mjs all read these, so there is one
// implementation of the test the adoption rule names.

/** A seeded generator, so two runs print the same intervals. */
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function sd(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, d) => a + (d - m) ** 2, 0) / (xs.length - 1));
}

const quantile = (sorted, q) =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];

/** 95% interval of the pooled mean of `groups` (arrays of values), resampling groups. */
export function bootstrap(groups, rand, B) {
  const n = groups.length;
  const sums = groups.map((g) => g.reduce((a, b) => a + b, 0));
  const sizes = groups.map((g) => g.length);
  const out = new Float64Array(B);
  for (let b = 0; b < B; b++) {
    let s = 0, c = 0;
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rand() * n);
      s += sums[j]; c += sizes[j];
    }
    out[b] = s / c;
  }
  const sorted = Array.from(out).sort((a, b) => a - b);
  return [quantile(sorted, 0.025), quantile(sorted, 0.975)];
}

/** Two-sided sign-flip randomisation p-value for the mean of paired deltas. */
export function signFlip(deltas, rand, B) {
  const obs = Math.abs(mean(deltas));
  if (obs === 0) return 1;
  let hit = 0;
  for (let b = 0; b < B; b++) {
    let s = 0;
    for (const d of deltas) s += rand() < 0.5 ? d : -d;
    if (Math.abs(s / deltas.length) >= obs - 1e-15) hit++;
  }
  return (hit + 1) / (B + 1);
}

/**
 * Holm's step-down correction: sets `cell.holm` on every cell. The i-th
 * smallest p is compared with alpha / (m - i), and rejection stops at the
 * first that fails.
 */
export function holm(cells, alpha = 0.05) {
  const m = cells.length;
  const order = [...cells].sort((a, b) => a.p - b.p);
  let rejecting = true;
  order.forEach((c, i) => {
    rejecting = rejecting && c.p <= alpha / (m - i);
    c.holm = rejecting;
  });
  return cells;
}

/** A question's first class (sorted) that has a classmate, or null for the label key. */
export function firstClass(key, id) {
  if (!key.classesOf) return null;
  const cs = [...(key.classesOf.get(id) || [])].filter((c) => key.members.has(c)).sort();
  return cs.length ? cs[0] : null;
}

// Descriptive only. Kept for reporting the original MRR resolution.
export const reciprocalRanks = (g) => new Map([...g.ranks].map(([id, r]) => [id, 1 / r.rank]));

/** Each scoreable question's unfiltered nDCG, from a `grade()` result. */
export const ndcgScores = (g) => new Map([...g.ranks].map(([id, r]) => [id, r.ndcg]));

/**
 * One cell: setting `after` against `base` under one key, both maps of
 * question -> nDCG. `pairedDeltas` throws when the scoreable set
 * moved, since the deltas would then not be paired.
 */
export function pairedDeltas(base, after, label = "") {
  const ids = [...base.keys()];
  if (ids.length !== after.size || ids.some((id) => !after.has(id))) {
    throw new Error(`${label}: the scoreable set moved; the deltas would not be paired`);
  }
  return { ids, deltas: ids.map((id) => after.get(id) - base.get(id)) };
}

export function pairedCell(base, after, key, { B = 10000, seed = 7, label = "" } = {}) {
  const { ids, deltas } = pairedDeltas(base, after, label);
  const rand = mulberry32(seed);
  const ci = bootstrap(deltas.map((d) => [d]), rand, B);
  let ciClass = null;
  if (key.members && key.members.size) {
    const by = new Map();
    ids.forEach((id, i) => {
      const c = firstClass(key, id) ?? `self:${id}`;
      if (!by.has(c)) by.set(c, []);
      by.get(c).push(deltas[i]);
    });
    ciClass = bootstrap([...by.values()], rand, B);
  }
  return {
    n: deltas.length, delta: mean(deltas), ci, ciClass, sd: sd(deltas),
    up: deltas.filter((d) => d > 0).length, down: deltas.filter((d) => d < 0).length,
    p: signFlip(deltas, rand, B),
  };
}

// All paired reports use exactly the nDCG values shown by grade(). MRR is
// descriptive only and never adds a hypothesis to the Holm family.
export function compareGrades(base, after, key, options) {
  return {
    ...pairedCell(ndcgScores(base), ndcgScores(after), key, options),
    ndcg: [base.ndcg, after.ndcg],
    class_ndcg: [base.classNdcg, after.classNdcg],
    mrr: [base.mrr, after.mrr],
    class_mrr: [base.classMrr, after.classMrr],
  };
}

/**
 * The smallest paired change detectable at 5% with 80% power, with the normal
 * approximation: (1.96 + 0.84) * sd / sqrt(n). And the questions needed to
 * detect a change of `delta`, 7.84 * (sd / delta)^2 (Sakai's topic-set-size
 * design). Orders of magnitude, not a design.
 */
export const detectable = (sdev, n) => 2.8 * sdev / Math.sqrt(n);
export const questionsNeeded = (sdev, delta) => Math.round(7.84 * (sdev / delta) ** 2);

/**
 * The six settings of docs/SIMILARITY-HARNESS.md §15, as [constant, value,
 * label]. The five after D15 are the small ones a key's resolution is read
 * from: D15 off moves more questions further, so its spread is not the spread
 * of a small change.
 */
export const SETTINGS = [
  ["opposed_pair_factor", 1.0, "D15 off (OPPOSED_PAIR_FACTOR 1.0)"],
  ["evidence_curated", 1.0, "curated-only 0.75 -> 1.0"],
  ["evidence_multi", 0.75, "replicated-only 0.9 -> 0.75"],
  ["target_weight_broad", 1.0, "family weight 0.5 -> 1.0"],
  ["evidence_preliminary", 0.25, "Preliminary 0.5 -> 0.25"],
  ["species_exponent", 0.75, "SPECIES_EXPONENT 0.5 -> 0.75"],
];
export const SMALL_SETTINGS = SETTINGS.slice(1);

/** The median of a list of numbers. */
export function median(xs) {
  const v = [...xs].sort((a, b) => a - b), h = v.length >> 1;
  return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
}

/** A signed change, to four places. */
export const signed = (x) => (x >= 0 ? "+" : "") + x.toFixed(4);
