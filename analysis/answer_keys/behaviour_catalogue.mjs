// Step 9 needs identities, question coverage and reach, never ranked lists.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { catalogue, loadKey, loadPayload, loadViewer } from "../similarity_harness/harness.mjs";
import { frozenKey, provenance } from "./freeze.mjs";

const data = loadPayload(), viewer = loadViewer(data);
const frozen = JSON.parse(readFileSync(new URL("./runs/2026-12-30/onsides.json", import.meta.url)));
const source = await provenance();
if (!isDeepStrictEqual(source.rxnav_cache_sha256, frozen.source.rxnav_cache_sha256) ||
    source.unii_archive_sha256 !== frozen.source.unii_archive_sha256) {
  throw Error("Use the December 30 FDA inputs");
}
const questions = {};
for (const name of ["mesh", "epc", "pe", "onsides", "onsides-all"]) {
  const key = name.startsWith("onsides") ? frozenKey(data, name, frozen) : await loadKey(name, data);
  questions[name] = new Set(key.labelled);
}
const columns = ["id", "chembl_id", "inchikey"].map(c => data.fields.molecules.indexOf(c));
if (columns.includes(-1)) throw Error("Missing identity column");
const parents = data.molecules.map(row => {
  const [id, chembl_id, inchikey] = columns.map(i => row[i]);
  return { chembl_id, inchikey, targets: [...viewer.targetsOf(id).keys()],
    keys: Object.keys(questions).filter(k => questions[k].has(id)) };
});
console.log(JSON.stringify({ catalogue: catalogue(data), parents }));
