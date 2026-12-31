# The similarity harness

Grades `viz/index.html`'s own similarity ranking against an answer key nobody
here wrote. Read-only: it changes no file and adopts no constant. The headline
key reads only the payload; the repaired ATC, FDA and label keys also open
`db/cohort1.db` read-only, and refuse one built at a different time from the
payload.

```bash
node analysis/similarity_harness/evaluate.mjs            # the grade
node analysis/similarity_harness/evaluate.mjs --json     # what ## Status reads
node analysis/similarity_harness/evaluate.mjs --key mesh          # MeSH actions
node analysis/similarity_harness/evaluate.mjs --key atc-repaired  # every ATC level
node analysis/similarity_harness/evaluate.mjs --key epc           # FDA's classes (also pe)
node analysis/similarity_harness/evaluate.mjs --key onsides       # label neighbours (also onsides-all)
node analysis/similarity_harness/sweep.mjs               # every constant, MeSH by default
node analysis/similarity_harness/sweep.mjs evidence_curated --movers
```

For an individual key, `--evidence combined` uses the usual ranking.
`--evidence measured` keeps binding and functional claims and removes
the separate GtoPdb file, including its directions. `--evidence curated`
keeps ChEMBL and GtoPdb curated claims. A direction by itself never adds
a claim. For matched questions and candidates across these three runs,
see [step 4](../answer_keys/README.md#step-4-separate-evidence-sources).

```bash
node analysis/similarity_harness/evaluate.mjs --key mesh --evidence measured
node analysis/similarity_harness/evaluate.mjs --key mesh --evidence curated
```

With a [frozen OnSIDES reference](../answer_keys/README.md), either
label scope can also be evaluated without a database. The ranking may
change, but the reference keeps its original ingredient neighbours.
Only molecules in the reference mapping can earn credit. The ChEMBL
release must match.

```bash
ref=analysis/answer_keys/runs/2026-12-30/onsides.json
node analysis/similarity_harness/evaluate.mjs --key onsides --frozen "$ref"
node analysis/similarity_harness/evaluate.mjs --key onsides-all --frozen "$ref"
```

Both need `viz/graph.data.js` and `viz/gtopdb.data.js`, which are generated and
gitignored. Without them they report a missing payload and exit 2, rather than
grading nothing and printing a number.

| file | what it is |
| --- | --- |
| `harness.mjs` | answer keys, grading, and the constant patching. The reasoning lives at the top of it. |
| `atc_repaired.json` | the repaired ATC key's exclusion list, versioned, every entry with its reason |
| `fda_keys.json` | the FDA keys' no-credit mechanism classes, versioned |
| `onsides_key.json` | the label key's every setting, versioned and fixed before it first graded |
| `evaluate.mjs` | the grade, the worst-ranked molecules, and the per-class breakdown |
| `sweep.mjs` | one constant at a time over a grid, each point paired against the current setting with both intervals, nDCG@10 over classes and Holm across the run (§20); `--movers`, `--key a,b`, `--skip-listed` |
| `paired.mjs` | the paired statistics `sweep.mjs`, `power.mjs` and `decide.mjs` share |

The method, why the answer key is generated rather than written, and what the
first sweep found are in [../../docs/SIMILARITY-HARNESS.md](../../docs/SIMILARITY-HARNESS.md).

Three things about it are load-bearing and easy to undo by accident:

- **It calls `sharedTargets` in the page**, through the same vm sandbox the
  viewer tests use. Reimplementing the score here would mean grading a copy.
- **Adoption uses graded nDCG@10.** The paired sweep defaults to MeSH.
  A custom sweep tests the keys named in `--key` together. Only
  `../answer_keys/decide.mjs` applies the five-key rule. The two ATC
  benchmarks are available for diagnostics and excluded from that rule.
  For new comparisons use the [v2 protocol](../../docs/ANSWER-KEYS-RULE-V2.md).
  MRR remains available for comparison.
- **The historical benchmark is ATC level 4**, read from `molecules.atc_level5`. The
  `X` classes are dropped: `N06AX` is "other antidepressants", a group defined
  by *not* sharing a mechanism, so grading against it awards a point for a
  wrong answer.
- **A new key or reading reports beside the headline, never in its place.**
  Every key prints the headline walk, the same walk *filtered* to molecules
  the key can judge, and nDCG@10; `--key atc` stays the figure in Status, so
  that it is comparable across builds. A change to `atc_repaired.json` is a
  change of instrument: bump its version and say why in
  docs/SIMILARITY-HARNESS.md, never in the same change as a constant it judges.
  The same holds for `fda_keys.json` and `onsides_key.json`.
- **The label key judges by neighbours, not classes.** `--key onsides` makes
  each molecule's five nearest label neighbours (IDF-weighted cosine over the
  nervous-system and psychiatric effects its labels list) its classmates. It
  is the one key sharing no input with the score, and the noisiest; read it
  beside a shuffle of the same lists (`analysis/answer_keys/chance.mjs`).
- **The pairwise key is not here on purpose.** `analysis/answer_keys/pairs.mjs`
  grades hand-written, sourced pairs that were frozen before they graded
  anything, and `KEYS` does not carry them, so no sweep can tune to them.
- **Molecules with no reachable class peer are counted apart**, never as
  failures. Several constants change what is eligible, so folding coverage into
  the denominator would let a constant raise the grade without improving one
  ranking.

The grade is a proxy. ATC groups mostly by chemical structure, partly by
mechanism, and ChEMBL curates mechanism most thoroughly for well-known drugs,
so it flatters any weighting term that rewards curation — which is exactly the kind of term the open
proposals would add. Quote it with that caveat attached.
