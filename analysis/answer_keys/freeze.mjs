// Save only identifiers, never label text, terms, SOCs or effect profiles.
// node analysis/answer_keys/freeze.mjs --write answers.json
// node analysis/answer_keys/freeze.mjs --check answers.json
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { catalogue, HarnessError, ingredientKey, loadPayload, loadKey, ONSIDES_KEY,
  KEY_DATABASE } from "../similarity_harness/harness.mjs";

const scopes = ["onsides", "onsides-all"];
const digest = () => createHash("sha256").update(readFileSync(ONSIDES_KEY)).digest("hex");

export async function provenance() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(KEY_DATABASE, { readOnly: true });
  try {
    const read = (k) => JSON.parse(db.prepare("SELECT value FROM build_manifest WHERE key=?").get(k)?.value || "null");
    const rebuilt = read("answer_key_inputs");
    if (rebuilt) return { source: "rebuilt", ...rebuilt };
    const labels = read("label_effects"), fda = read("fda_pharmacologic_classes");
    if (!labels || !fda || fda.lookups_failed?.length) throw new HarnessError("Incomplete backfill manifest");
    return { source: "cohort", rxnav: fda.rxnav_version, rxnav_cache_sha256: fda.rxnav_cache_sha256,
      onsides: labels.onsides, onsides_sha256: labels.onsides_sha256, adrecs: labels.adrecs,
      adrecs_sha256: labels.adrecs_sha256, unii_archive_sha256: labels.unii_archive_sha256 };
  } finally { db.close(); }
}

export function answers(key) {
  return Object.fromEntries([...key.nearest].map(([id, n]) =>
    [id, { peers: [...n.peers].sort(), half: [...n.half].sort() }]));
}

export function snapshot(data, keys, source) {
  const f = data.fields.molecules;
  const molecules = {};
  for (const m of data.molecules) {
    const id = m[f.indexOf("id")], rx = keys.onsides.ingredientOf.get(id);
    if (rx !== keys["onsides-all"].ingredientOf.get(id)) throw new HarnessError("Scope mapping mismatch");
    if (rx) molecules[m[f.indexOf("chembl_id")]] = rx;
  }
  return { format: 1, version: keys.onsides.version, rules_sha256: digest(),
    catalogue: catalogue(data), source, molecules,
    scopes: Object.fromEntries(scopes.map((s) => [s, answers(keys[s])])) };
}

export function frozenKey(data, which, frozen) {
  if (frozen?.format !== 1 || !scopes.includes(which) || !frozen.scopes?.[which] ||
      !frozen.molecules || !frozen.version || !frozen.catalogue?.release || frozen.catalogue.release !== catalogue(data).release) {
    throw new HarnessError("Incompatible OnSIDES answer file, scope or ChEMBL release");
  }
  const nearest = new Map(), rows = frozen.scopes[which];
  const mapped = new Set(Object.values(frozen.molecules));
  for (const [rx, { peers, half }] of Object.entries(rows)) {
    if (!/^\d+$/.test(rx) || !mapped.has(rx) || !Array.isArray(peers) || !Array.isArray(half)) {
      throw new HarnessError(`Invalid frozen neighbours for ${rx}`);
    }
    const both = [...peers, ...half];
    if (new Set(both).size !== both.length ||
        both.some((id) => typeof id !== "string" || id === rx || !Object.hasOwn(rows, id))) {
      throw new HarnessError(`Invalid frozen neighbours for ${rx}`);
    }
    nearest.set(rx, { peers: new Set(peers), half: new Set(half) });
  }
  const f = data.fields.molecules;
  const ingredientOf = new Map(), names = new Map();
  for (const row of data.molecules) {
    const id = row[f.indexOf("id")], name = row[f.indexOf("name")];
    const rx = frozen.molecules[row[f.indexOf("chembl_id")]];
    if (rx) ingredientOf.set(id, rx);
    names.set(id, typeof name === "number" ? data.strings[name] : name);
  }
  const key = ingredientKey(which, frozen.version, names, ingredientOf, nearest);
  if (!key.labelled.length) throw new HarnessError("No reachable ingredients in frozen key");
  return key;
}

export function drift(before, after) {
  const changes = (a, b) => {
    const ids = Object.keys(a), shared = ids.filter((id) => Object.hasOwn(b, id));
    return { shared: shared.length, removed: ids.length - shared.length,
      added: Object.keys(b).length - shared.length,
      changed: shared.filter((id) => JSON.stringify(a[id]) !== JSON.stringify(b[id])).length };
  };
  return { rules_changed: before.rules_sha256 !== after.rules_sha256,
    molecules: changes(before.molecules, after.molecules),
    ...Object.fromEntries(scopes.map((s) => [s, changes(before.scopes[s], after.scopes[s])])) };
}

async function main() {
  const [mode, path, ...extra] = process.argv.slice(2);
  if (extra.length || !path || !["--check", "--write"].includes(mode)) throw new HarnessError("Use --check FILE or --write FILE");
  const data = loadPayload(), keys = {};
  for (const s of scopes) keys[s] = await loadKey(s, data);
  const live = snapshot(data, keys, await provenance());
  for (const s of scopes) frozenKey(data, s, live);
  if (mode === "--check") {
    const saved = JSON.parse(readFileSync(path, "utf8"));
    for (const s of scopes) frozenKey(data, s, saved);
    console.log(JSON.stringify(drift(saved, live), null, 2));
    return;
  }
  // One answer per line keeps changes reviewable. Refuse to overwrite a reference set.
  const text = JSON.stringify(live, null, 2).replace(
    /\{\s+"peers": \[[^\]]*\],\s+"half": \[[^\]]*\]\s+\}/g,
    (s) => JSON.stringify(JSON.parse(s)));
  writeFileSync(path, text + "\n", { flag: "wx" });
  console.log(`Wrote ${path} for ${live.catalogue.built} (${live.source.source}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exitCode = 2; });
}
