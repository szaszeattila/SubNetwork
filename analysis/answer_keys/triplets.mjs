// Held out of KEYS, sweeps and adoption rule v1.1.0. See docs/ANSWER-KEYS-TRIPLETS.md.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { HarnessError, loadPayload, loadViewer, patchConstant, catalogue }
  from "../similarity_harness/harness.mjs";
import { parseCandidate } from "./decide.mjs";

const digest = "15baa1eccf80d27a952098b8e728a7ca31a06bb3f567d84aeb221472b8127bfa";

export function loadTriplets() {
  const bytes = readFileSync(new URL("./triplets.json", import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new HarnessError("Frozen triplet key changed");
  }
  const key = JSON.parse(bytes);
  validate(key);
  return key;
}

function property(parent, axis) {
  if (axis === "kd") {
    const [sert, net] = parent.kd_nM || [];
    if (![sert, net].every((x) => Number.isFinite(x) && x > 0)) return;
    if (sert >= 3 * net) return "NET";
    if (net >= 3 * sert) return "SERT";
    return;
  }
  if (/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(parent.spl) &&
      ["mechanism_of_action", "clinical_pharmacology"].includes(parent.section)) {
    return parent.actions?.[axis];
  }
}

export function validate({ items, parents, axes }) {
  const seen = new Set(), ids = new Set();
  for (const p of Object.values(parents)) {
    if (!/^CHEMBL\d+$/.test(p.chembl) || ids.has(p.chembl)) throw new HarnessError("Invalid parent");
    ids.add(p.chembl);
  }
  if (!items.length) throw new HarnessError("Empty triplet key");
  items.forEach(({ id, axis, anchor, left, right, votes, choice, tags }, index) => {
    const names = [anchor, left, right], question = [anchor, ...[left, right].sort()].join("/");
    if (id !== index + 1 || new Set(names).size !== 3 || seen.has(question) ||
        !Object.hasOwn(axes, axis) || !names.every((n) => Object.hasOwn(parents, n))) {
      throw new HarnessError(`Invalid or duplicate triplet ${id}`);
    }
    seen.add(question);
    const [a, l, r] = names.map((n) => property(parents[n], axis));
    if (!a || !l || !r || l === r || !["L", "R"].includes(choice) ||
        a !== (choice === "L" ? l : r)) throw new HarnessError(`Unsupported choice ${id}`);
    // v1 contains only unanimous items, with reviewer two normalized to the first order.
    if (votes.length !== 2 || !votes.every((v) => v === choice)) {
      throw new HarnessError(`Unresolved review ${id}`);
    }
    if (!Array.isArray(tags) || new Set(tags).size !== tags.length) throw new HarnessError(`Invalid tags ${id}`);
  });
}

export function identify(key, data, viewer) {
  const fields = data.fields.molecules;
  const ids = new Map(data.molecules.map((m) => [m[fields.indexOf("chembl_id")], m[fields.indexOf("id")]]));
  return new Map(Object.entries(key.parents).map(([name, p]) => {
    const id = ids.get(p.chembl);
    if (id == null || viewer.lookupMolecule(id)?.name.toLowerCase() !== name) {
      throw new HarnessError(`Missing or renamed triplet parent ${p.chembl}`);
    }
    return [name, id];
  }));
}

// Two-sided exact McNemar, doubling the shorter binomial tail.
export function exact(gained, lost) {
  const n = gained + lost;
  let term = 2 ** -n, sum = term;
  for (let i = 1; i <= Math.min(gained, lost); i++) {
    term *= (n - i + 1) / i;
    sum += term;
  }
  return Math.min(1, 2 * sum);
}

function summarize(rows) {
  const n = rows.length;
  const anchors = Map.groupBy(rows, (r) => r.anchor);
  function setting(k) {
    const correct = (rs) => rs.filter((r) => r[k] > 0).length;
    let total = 0;
    for (const group of anchors.values()) total += correct(group) / group.length;
    return { correct: correct(rows), fraction: correct(rows) / n, ties: rows.filter((r) => r[k] === 0).length,
      anchor_mean: total / anchors.size };
  }
  const gained = rows.filter((r) => r.before <= 0 && r.after > 0).length;
  const lost = rows.filter((r) => r.before > 0 && r.after <= 0).length;
  return { n, anchors: anchors.size, before: setting("before"), after: setting("after"),
    gained, lost, delta: (gained - lost) / n, descriptive_p: exact(gained, lost) };
}

export function compare(items, before, after) {
  const groups = new Map();
  const rows = items.map(({ id, axis, anchor, left, right, choice, tags }) => {
    function order(score) {
      const l = score(anchor, left), r = score(anchor, right);
      if (![l, r].every(Number.isFinite)) throw new HarnessError(`Missing or invalid score at triplet ${id}`);
      return choice === "L" ? l - r : r - l;
    }
    const row = { anchor, before: order(before), after: order(after) };
    for (const group of [axis, ...tags]) {
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(row);
    }
    return row;
  });
  return { overall: summarize(rows),
    challenges: Object.fromEntries(Array.from(groups, ([k, rs]) => [k, summarize(rs)])) };
}

export function scores(viewer, ids) {
  const cache = new Map();
  return (anchor, candidate) => {
    if (!cache.has(anchor)) {
      const rows = viewer.sharedTargets(ids.get(anchor));
      cache.set(anchor, new Map(rows.map((r) => [r.molecule.id, r.score])));
    }
    return cache.get(anchor).get(ids.get(candidate));
  };
}

export function confirmationArgument(args) {
  if (args.length !== 2 || args[0] !== "--confirm") {
    throw new HarnessError("Use --check or --confirm constant=value for one independently chosen change");
  }
  const change = parseCandidate(args[1]);
  if (!Number.isFinite(change.value) || change.value < 0 || change.value > 1) {
    throw new HarnessError("Expected a finite weight in [0,1]");
  }
  return change;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--check") {
    const key = loadTriplets();
    console.log(`Validated v${key.version}, ${key.items.length} triplets. No scoring.`);
  } else {
    const { name, value, label } = confirmationArgument(args);
    const key = loadTriplets(), data = loadPayload(), viewer = loadViewer(data);
    const ids = identify(key, data, viewer);
    const changed = loadViewer(data, patchConstant(name, value));
    const result = compare(key.items, scores(viewer, ids), scores(changed, ids));
    console.log(JSON.stringify({ version: key.version, catalogue: catalogue(data), change: label,
      ...result }, null, 2));
  }
}
