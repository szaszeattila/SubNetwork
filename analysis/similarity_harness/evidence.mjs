// Project only the ranking inputs. The catalogue and keys stay fixed.
// The page decodes the two claim tables with separate string dictionaries.
import { GTOPDB_FILE } from "../../tests/cohort_harness.mjs";
import { HarnessError } from "./harness.mjs";

export const EVIDENCE = ["combined", "measured", "curated"];

function roles(table, allowed) {
  const fields = table.fields.claims;
  const role = fields.indexOf("role"), support = fields.indexOf("curated_support");
  const multi = fields.indexOf("multiple_study_support"), action = fields.indexOf("action_type");
  if ([role, support, multi, action].includes(-1)) throw new HarnessError("Incomplete claim schema");
  return table.claims.map((row) => {
    const value = row[role];
    const name = typeof value === "number" ? table.strings[value] : value;
    if (!allowed.includes(name)) throw new HarnessError(`Unexpected claim role: ${name}`);
    // Fail closed if a future export mixes sources on a single claim.
    const curated = name === "curated" || name === "gtopdb";
    if (!!row[support] !== curated || (curated ? row[multi] : row[action] != null)) {
      throw new HarnessError(`Mixed evidence on ${name} claim`);
    }
    return name;
  });
}

export function evidencePayload(data, mode) {
  if (!EVIDENCE.includes(mode)) throw new HarnessError(`Use --evidence ${EVIDENCE.join("|")}`);
  const g = data[GTOPDB_FILE];
  if (!g || g.generated !== data.generated || !Array.isArray(g.actions)) {
    throw new HarnessError("Evidence comparison requires matching graph and GtoPdb exports");
  }
  const names = roles(data, ["binding", "functional", "curated"]);
  roles(g, ["gtopdb"]);
  if (mode === "combined") return data;
  const claims = data.claims.filter((_, i) => (names[i] === "curated") === (mode === "curated"));
  const subset = { ...data, claims, counts: { ...data.counts, claims_drawable: claims.length } };
  // The sidecar also contains actions on measured edges. Removing only its
  // role claims would leave those directions in the opposition penalty.
  if (mode === "measured") delete subset[GTOPDB_FILE];
  return subset;
}
