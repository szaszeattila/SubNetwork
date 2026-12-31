// Reconstruct eligibility on the step 5 build. Never call sharedTargets or grade.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { HarnessError, loadKey, loadPayload, loadViewer, ROOT } from "../similarity_harness/harness.mjs";
import { inputHashes } from "./baseline.mjs";
import { binaryJudgements, inputs, tanimoto } from "./controls.mjs";
import { frozenKey, provenance } from "./freeze.mjs";
import { identify, loadTriplets } from "./triplets.mjs";

export function previouslyCompared(key, anchor, left, right) {
  if (!key.labelled.includes(anchor)) return false;
  const { answers, others } = binaryJudgements(key, anchor, [{ id: left }, { id: right }]);
  return answers.length === 1 && others.length === 1;
}

export function overlap(viewer, a, b) {
  const targets = viewer.targetsOf(b);
  const shared = [...viewer.targetsOf(a).keys()].filter((tid) => targets.has(tid))
    .map((tid) => viewer.lookupTarget(tid));
  if (!shared.length) throw new HarnessError("No visible shared target");
  const species = new Map();
  for (const t of shared) {
    const key = viewer.proteinKey(t);
    if (!key.startsWith("protein:") || !t.tax_id) continue;
    if (!species.has(key)) species.set(key, new Set());
    species.get(key).add(t.tax_id);
  }
  return {
    species: [...species.values()].some((taxa) => taxa.size > 1),
    family: shared.some((t) => ["PROTEIN FAMILY", "PROTEIN COMPLEX GROUP"].includes(t.target_type)),
    incidental: shared.every((t) => t.chembl_id === "CHEMBL240" || /^Cytochrome P450 /i.test(t.name)),
  };
}

export function structureTags(a, preferred, alternative) {
  const u = tanimoto(a.fp, preferred.fp), v = tanimoto(a.fp, alternative.fp);
  if (u == null || v == null) throw new HarnessError("Missing structure");
  const tags = [];
  if (v - u >= 0.1 - 1e-12) tags.push("closer_alternative");
  if (a.scaffold && preferred.scaffold && a.scaffold !== preferred.scaffold &&
      a.scaffold === alternative.scaffold && u <= 0.30 && v >= 0.40) tags.push("strict_conflict");
  return tags;
}

export function audit(key, ids, viewer, profiles, keys) {
  const counts = {}, anchors = new Set();
  for (const { id, anchor, left, right, choice, tags, axis } of key.items) {
    const [a, b, c] = [anchor, ...(choice === "L" ? [left, right] : [right, left])].map((n) => ids.get(n));
    anchors.add(a);
    if (keys.some((k) => previouslyCompared(k, a, b, c))) throw new HarnessError(`Step 5 overlap at ${id}`);
    const preferred = overlap(viewer, a, b), other = overlap(viewer, a, c);
    if (axis === "inc" && (!other.incidental || preferred.incidental)) {
      throw new HarnessError(`Invalid incidental overlap at ${id}`);
    }
    const observed = ["family", "species"].filter((k) => preferred[k] || other[k]);
    observed.push(...structureTags(profiles.get(a), profiles.get(b), profiles.get(c)));
    if (!isDeepStrictEqual(tags, observed)) throw new HarnessError(`Challenge tags differ at ${id}`);
    for (const k of [axis, ...tags]) counts[k] = (counts[k] || 0) + 1;
  }
  return { reviewed: key.items.length, anchors: anchors.size, parents: ids.size, counts };
}

async function run() {
  const dir = join(ROOT, "analysis/answer_keys/runs/2026-12-30");
  const ref = JSON.parse(readFileSync(join(dir, "controls.json")));
  const bytes = readFileSync(join(dir, "onsides.json"));
  const source = await provenance();
  if (!isDeepStrictEqual(ref.sha256, inputHashes()) ||
      !isDeepStrictEqual(source.rxnav_cache_sha256, ref.source.rxnav_cache_sha256) ||
      source.unii_archive_sha256 !== ref.source.unii_archive_sha256 ||
      createHash("sha256").update(bytes).digest("hex") !== ref.frozen_sha256) {
    throw new HarnessError("Use the original step 5 inputs");
  }
  const data = loadPayload(), viewer = loadViewer(data), key = loadTriplets();
  const { profiles, info } = inputs(data, join(dir, "indications.json"));
  if (!isDeepStrictEqual(info, ref.inputs)) throw new HarnessError("Step 5 structure inputs changed");
  const frozen = JSON.parse(bytes);
  const keys = await Promise.all(["mesh", "epc", "pe", "onsides", "onsides-all"].map((name) =>
    name.startsWith("onsides") ? frozenKey(data, name, frozen) : loadKey(name, data)));
  return audit(key, identify(key, data, viewer), viewer, profiles, keys);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await run(), null, 2));
}
