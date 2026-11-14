// Sweep the scoring constants, one at a time, and report what each is worth.
//
//   node analysis/similarity_harness/sweep.mjs
//   node analysis/similarity_harness/sweep.mjs evidence_curated
//   node analysis/similarity_harness/sweep.mjs evidence_curated --movers
//   node analysis/similarity_harness/sweep.mjs --key mesh    # MeSH actions as the judge
//   node analysis/similarity_harness/sweep.mjs --key atc-repaired
//
// One at a time is deliberate. A joint optimisation over six constants against
// a 217-molecule proxy would fit the proxy, and the answer would be six numbers
// nobody could defend for any reason except that the search found them -- which
// is the position this harness exists to get out of, reached from the other
// side.
//
// `--movers` is the part that carries the argument. An aggregate hides whether
// a gain is broad or is three molecules moving a long way, and a change that
// helps 42 and hurts 24 is a different proposition from one that helps 42 and
// hurts nobody, however the means compare.
//
// Every grid point is reported as a paired comparison with the current
// setting (docs/ANSWER-KEYS-REVIEW.md §7, step 1): a 95% bootstrap interval on
// the MRR change over questions and, for a class key, over whole classes; MRR
// averaged over classes beside MRR over questions; and a sign-flip test with
// Holm's correction across every cell this run grades, so that the more
// points a sweep tries, the more it takes for one to count. "Holm yes" means
// the key can see the change. It does not mean the change is adopted; that is
// analysis/answer_keys/decide.mjs, under adoption_rule.json. A change under a
// key's resolution (analysis/answer_keys/resolution.mjs) is a sign, not a
// finding.
//
//   node analysis/similarity_harness/sweep.mjs --key atc,mesh,onsides   # several keys, one Holm family
//   node analysis/similarity_harness/sweep.mjs --skip-listed            # listed entries out of each list
//   node analysis/similarity_harness/sweep.mjs --b 2000                 # fewer resamples, faster

import { loadPayload, loadViewer as load, loadKey, KEYS, grade, patchConstant,
         CONSTANTS, pct, HarnessError, skippingListed, memoised, catalogue,
         describeCatalogue } from "./harness.mjs";
import { holm, pairedCell, reciprocalRanks, signed } from "./paired.mjs";

const argv = process.argv.slice(2);
const showMovers = argv.includes("--movers");
const skipListed = argv.includes("--skip-listed");
const valued = ["--key", "--b"];
const valueOf = (f) => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : null);
const keyNames = (valueOf("--key") || "atc").split(",");
const B = valueOf("--b") ? Number(valueOf("--b")) : 10000;
const only = argv.filter((a, i) => !a.startsWith("--") && !valued.includes(argv[i - 1]));

const viewerFor = (data, patch) =>
  memoised(skipListed ? skippingListed(load(data, patch)) : load(data, patch));

function movers(key, base, g) {
  let up = 0, down = 0;
  const moved = [];
  for (const [id, before] of base.ranks) {
    const after = g.ranks.get(id);
    if (!after || after.rank === before.rank) continue;
    if (after.rank < before.rank) up++; else down++;
    moved.push({ name: key.names.get(id), from: before.rank, to: after.rank });
  }
  moved.sort((a, b) => (a.to - a.from) - (b.to - b.from));
  const out = [`         improved ${up}, worsened ${down}, unchanged ${base.ranks.size - up - down}`];
  for (const m of moved.slice(0, 4)) out.push(`           ${m.name}: ${m.from} -> ${m.to}`);
  if (moved.length > 8) out.push("           ...");
  for (const m of moved.slice(-4)) out.push(`           ${m.name}: ${m.from} -> ${m.to}`);
  return out;
}

async function main() {
  const data = loadPayload();
  const keys = {};
  for (const k of keyNames) keys[k] = await loadKey(k, data);
  const names = only.length ? only : Object.keys(CONSTANTS);
  for (const name of names) if (!CONSTANTS[name]) throw new HarnessError(`no such constant: ${name}`);

  const baseViewer = viewerFor(data);
  const base = {}, baseRR = {};
  for (const k of keyNames) { base[k] = grade(baseViewer, keys[k]); baseRR[k] = reciprocalRanks(base[k]); }

  // Grade every point first: Holm needs every cell's p before any is read.
  const rows = [];
  for (const name of names) {
    const spec = CONSTANTS[name];
    for (const value of spec.grid) {
      const viewer = value === spec.current ? baseViewer : viewerFor(data, patchConstant(name, value));
      for (const k of keyNames) {
        const g = value === spec.current ? base[k] : grade(viewer, keys[k]);
        // Scoreable should not move: these weights reorder a list rather than
        // decide what is on it. If one ever does, the grade is no longer
        // comparing like with like, the change cannot be paired, and saying so
        // is more useful than the rate it would otherwise print.
        const paired = value !== spec.current && g.scoreable === base[k].scoreable;
        const cell = paired
          ? pairedCell(baseRR[k], reciprocalRanks(g), keys[k], { B, label: `${name}=${value} under ${k}` })
          : null;
        rows.push({ name, value, key: k, g, cell, current: value === spec.current });
      }
    }
  }
  const cells = rows.filter((r) => r.cell).map((r) => r.cell);
  holm(cells);

  console.log("Sweeping against the current build, judged by " +
              keyNames.map((k) => KEYS[k].title).join("; "));
  console.log(describeCatalogue(catalogue(data), skipListed));
  console.log(`${cells.length} cells against the current setting, Holm at 0.05 across all of them, B = ${B}`);
  console.log("=".repeat(118));
  for (const k of keyNames) {
    const g = base[k];
    console.log(`baseline ${k.padEnd(13)} scoreable ${g.scoreable}   top-1 ${pct(g.top1)}   ` +
                `top-5 ${pct(g.top5)}   MRR ${g.mrr.toFixed(4)}` +
                (g.classMrr == null ? "" : `   by class ${g.classMrr.toFixed(4)}`));
  }
  console.log("");

  const iv = (r) => (r ? `[${signed(r[0])}, ${signed(r[1])}]` : "-").padEnd(19);
  for (const name of names) {
    const spec = CONSTANTS[name];
    console.log(spec.label + `  (currently ${spec.current})`);
    console.log("-".repeat(118));
    console.log("  value  key            top-1   top-5     MRR     dMRR  95% (questions)     " +
                "95% (classes)       by class    better worse      p  Holm");
    let flat = true;
    for (const r of rows.filter((x) => x.name === name)) {
      const { g, cell } = r;
      const d = g.mrr - base[r.key].mrr;
      if (Math.abs(d) > 0.002) flat = false;
      const head = `  ${String(r.value).padEnd(6)} ${r.key.padEnd(13)} ${pct(g.top1).padStart(6)}  ` +
                   `${pct(g.top5).padStart(6)}  ${g.mrr.toFixed(4)}  `;
      const byClass = (g.classMrr == null ? "-" : g.classMrr.toFixed(4)).padEnd(10);
      if (r.current) {
        console.log(head + `${"".padEnd(7)}  <- current${"".padEnd(29)}${byClass}`);
      } else if (!cell) {
        console.log(head + `${signed(d)}  [scoreable ${g.scoreable}, not ${base[r.key].scoreable}: not paired]`);
      } else {
        console.log(head + `${signed(cell.delta)}  ${iv(cell.ci)} ${iv(cell.ciClass)} ${byClass}` +
          `${String(cell.up).padStart(6)} ${String(cell.down).padStart(5)}  ${cell.p.toFixed(4)}  ` +
          `${cell.holm ? "yes" : "no"}`);
        if (showMovers) for (const line of movers(keys[r.key], base[r.key], g)) console.log(line);
      }
    }
    if (flat) {
      console.log("  (flat: no value on this grid moves MRR by more than 0.002,");
      console.log("   so the ranking cannot tell these settings apart)");
    }
    console.log("");
  }

  console.log("A gain here is a gain against a proxy that is partly defined by");
  console.log("mechanism. \"Holm yes\" says a key can see a change, not that it is");
  console.log("adopted: that is analysis/answer_keys/decide.mjs under the versioned");
  console.log("adoption rule, with the pairwise key read once, after the choice.");
}

main().catch((err) => {
  if (err instanceof HarnessError) {
    console.error("similarity harness: " + err.message);
    process.exit(2);
  }
  throw err;
});
