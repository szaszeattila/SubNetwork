# Answer key analysis

## Five-key baseline and regulator agreement

See the [roadmap](../../docs/ANSWER-KEYS-ROADMAP.md) for the questions and
the prespecified comparison. The [results](../../docs/ANSWER-KEYS-BASELINE.md)
include the source dates and limits of the rebuild.

These commands use the graph and GtoPdb payloads
from an export. By default they read the matching cohort database, including
its FDA and label backfills. The split by regulator also needs the pinned
OnSIDES archive in the backfill cache.

If only the export is available, use the ChEMBL 37 SQLite file described in
[Reproducing](../../docs/REPRODUCING.md) and the project's Python environment.
Set `CHEMBL_SQLITE_PATH` to that extracted database, then run:

```bash
python3 analysis/answer_keys/rebuild_inputs.py
export SUBNETWORK_KEY_DB="$PWD/db/cache/answer_keys/inputs.sqlite"
```

This optional rebuild checks every parent against ChEMBL, looks up the
other forms and reuses the FDA and label backfills. It downloads missing
sources, caches RxNav responses and atomically replaces only the analysis
database on success. The harness verifies the export date, release and
all parent identifiers on read. RxNav and the UNII download can change
over time. Compare the source versions and hashes before attributing a
difference to the ranking. Unset `SUBNETWORK_KEY_DB` to use the cohort again.

```bash
ref=analysis/answer_keys/runs/2026-12-30/onsides.json
node analysis/answer_keys/freeze.mjs --check "$ref"
node analysis/answer_keys/baseline.mjs --frozen "$ref" > baseline.json
node analysis/answer_keys/label_reliability.mjs --json > reliability.json
```

To create a new reference, run `freeze.mjs --write NEW_FILE`. It refuses
to overwrite an existing file. Each scope records full and half-credit
RxNorm neighbours with ties. The molecule mapping uses ChEMBL identifiers.
The snapshot excludes label text, effect profiles and the ADReCS hierarchy.
`--check` reports changes to the specification, mapping and answers. The
[standalone evaluator](../similarity_harness/README.md) can grade a frozen
scope with just the two viewer payloads.

`baseline.mjs` reports both live and frozen OnSIDES scores. All paired
comparisons use the frozen answers. Each cell includes the current rule's
test, a second test that flips whole classes or ingredients together,
and the range of mean changes after removing one group at a time.
`omitted_groups` names a group for each endpoint in that order.
`verdicts` flags significant gains alongside losses.
The separate `grouped.repeat` check repeats all 30 grouped tests with
100,000 draws and a second seed. The grouped tests and
conflict flag have no effect on adoption. No command above reads the
held-out pairs or changes a ranking constant.

## Step 4. Separate evidence sources

Use the same inputs as above, including `SUBNETWORK_KEY_DB` if needed.

```bash
ref=analysis/answer_keys/runs/2026-12-30/onsides.json
node analysis/answer_keys/evidence_split.mjs --frozen "$ref" > evidence.json
```

The [step 4 report](../../docs/ANSWER-KEYS-EVIDENCE.md) compares three
fresh viewer instances. Each uses the full catalogue and the same answers.
`indexes` counts visible claims and the molecules, targets and directions
the viewer actually indexes. Under each of the five keys, `reach` lists
ChEMBL identifiers by whether a full-credit answer survives in both
individual sources, only one, only their combination, or none.
`same_questions` uses the intersection of scoreable queries with each
ranking’s own candidates. `same_candidates` also intersects each query’s
candidate lists before grading. It omits lists with no full-credit peer
or with nothing else. Scores retain unjudged candidates and half credit.

`changes` reruns the three settings that passed the December screening
where they can alter relative scores. For each setting, `change_vs_combined`
compares the setting’s effect in the combined graph (before) and in the
single-source graph (after) on exactly the same questions. The reported
intervals resample whole classes or ingredients. They describe sensitivity
and do not change the screening rule.

## Step 5. Shared use and structure

See [the report](../../docs/ANSWER-KEYS-CONTROLS.md) and the
[analysis plan](../../docs/ANSWER-KEYS-ROADMAP.md#step-5-analysis-plan).
Use the graph, GtoPdb export and FDA inputs from the baseline section
above. The two JSON inputs in the dated run directory are frozen. RDKit
is an analysis-only dependency. One way to run the comparison in a
separate environment is

```bash
uv venv db/cache/step5-env --python 3.12
uv pip install --python db/cache/step5-env/bin/python rdkit==2026.9.3
out=analysis/answer_keys/runs/2026-12-30
PATH="$PWD/db/cache/step5-env/bin:$PATH" \
  node analysis/answer_keys/controls.mjs "$out" > controls.json
```

This runs the viewer at its current settings and once for each of the
three changes that qualified in step 3. It uses the viewer’s full order
for nDCG@10 and unrounded scores for pairwise comparisons. The results
include the source versions and input hashes. Under each key,
`original` repeats its baseline, `controls` compares gains on common
queries, and `auc` reports the matched comparisons. Each AUC row gives
the number of eligible queries, the number of candidate comparisons,
the present score and paired changes. Means give each query equal
weight. `observed_on_joint_queries` holds the joint query set fixed
without matching the candidates. `joint_exact` and the two EPC
`moa_*` rows are additional sensitivity checks.

The indication file contains exact phase-4 MeSH IDs folded under each
ChEMBL parent. To regenerate it, use the project Python environment and
the pinned ChEMBL 37 database at `CHEMBL_SQLITE_PATH`. Alternatively,
`--api` queries the public ChEMBL service for all phase-4 records and
refuses a different release. The API was used for the December snapshot.
The export alone is insufficient because it contains only scoped indications.

```bash
python3 analysis/answer_keys/control_inputs.py > indications.json
cmp indications.json "$out/indications.json"
```

## Step 6. Held-out triplets

[Protocol, review and coverage](../../docs/ANSWER-KEYS-TRIPLETS.md).
The first check validates the frozen digest, identities, sources, reviews
and adjudicated choices offline. The second reconstructs eligibility on
the step 5 export, with its FDA rebuild, frozen answers and RDKit version.
Neither computes scores.

```bash
node analysis/answer_keys/triplets.mjs --check
SUBNETWORK_KEY_DB="$PWD/db/cache/answer_keys/inputs.sqlite" \
  PATH="$PWD/db/cache/step5-env/bin:$PATH" node analysis/answer_keys/triplet_audit.mjs
```

The audit checks the original input hashes against the dated step 5
report. It uses the viewer’s visible target IDs and the same full-versus-zero
classification as the controls, including unjudged and half-credit exclusions.

Only after selecting one setting independently, use
`node analysis/answer_keys/triplets.mjs --confirm constant=value` once.
Use the same build for both settings. Inspect the overall and overlapping
challenge summaries. Ties count separately and fail strict ordering.
`descriptive_p` treats the discordant items as independent and is
descriptive only. Neither the sweep nor `decide.mjs` uses this key.

## Step 7. PE and label support

The [reassessment](../../docs/ANSWER-KEYS-REASSESSMENT.md) replays the
six December settings with the original baseline and frozen answers.
Use the same export, rebuilt inputs, Python environment and pinned
OnSIDES archive as in the baseline section.

```bash
export SUBNETWORK_KEY_DB="$PWD/db/cache/answer_keys/inputs.sqlite"
node analysis/answer_keys/reassess.mjs > reassessment.json
cmp reassessment.json analysis/answer_keys/runs/2026-12-31/reassessment.json
```

The script checks the original hashes, manifest, ingredient mapping, five
baseline grades and twelve full-sample label changes. It reads the class
tests from the December 30 baseline. In `replay`, `fixed` keeps the 30
original Holm decisions and `refit` corrects only retained tests.
`changed_holm` lists retained cells whose significance changed.
`ordinary` tests questions, `grouped` tests classes or ingredients and
`repeat` uses the second seed with 100,000 grouped draws.

In `comparisons`, `pooled`, `us` and `rest` (UK, EU and Japan) grade the
same questions per scope. The US minus non-US interval resamples paired
ingredient groups. In `substitution` each reading replaces both label
columns in a fresh 30-test family. Neither confirmation key is graded.

## Step 8. Prospective adoption rule v2.0.0

Read the [frozen protocol](../../docs/ANSWER-KEYS-RULE-V2.md) before
registering settings. [adoption_rule_v2.json](adoption_rule_v2.json)
and [rule_v2.mjs](rule_v2.mjs) specify the decision. Run the synthetic
checks without any ranking data or held-out answers.

```bash
node --test tests/adoption_rule_v2.test.mjs
```

The module exposes three functions. It has no default sweep or command
that opens a holdout.

1. After checking build and reachable candidate identities, call
   `groupedCell(candidate, name, key, before, after)` on paired harness
   grades for each registered change and each of the five keys. Archive
   the cells with the step 4 and 5 diagnostics.
2. `screen(candidates, cells)` takes the registered names in order and
   all cells. It returns two separately corrected families, flags,
   verdicts and one selection or null. Archive that decision before
   confirmation.
3. `confirm(result, candidate, read)` accepts the recorded selection.
   Only then does it call `read(candidate)` for both summaries. Return
   `pairs` with its version and the before and after `gradePairs` summaries,
   and `triplets` with its version and the output of `compare`. Use the
   original viewers with numerical scores for triplets. The harness's
   slim memoised rows omit scores. Archive the result even on failure.
   One-time use depends on this record across runs.

The v1.1.0 rule file, `decide.mjs` and the dated runs retain
their original meaning. Do not use v1.1.0 to select or confirm a v2
candidate.

## Step 9. Behavioural datasets

The [assessment](../../docs/ANSWER-KEYS-BEHAVIOUR.md) compares replicate
halves of the randomized NT-650 screen. It never computes the viewer's
ranking. Use the step 5 export and December 30 FDA inputs, including
`SUBNETWORK_KEY_DB` for the separate rebuild. The two OnSIDES question
sets come from the frozen file. Download only the library supplement and
the two aligned [DeepFish files](https://zenodo.org/records/10652682)
into the ignored cache (about 489 MB).

```bash
cache=db/cache/step9
mkdir -p "$cache"
uv venv "$cache/env" --python 3.12
uv pip install --python "$cache/env/bin/python" rdkit==2026.9.3 numpy==2.6.0
base=https://pmc-oa-opendata.s3.amazonaws.com/PMC11570628.1
file=41467_2024_54375_MOESM3_ESM.zip
curl -fL --retry 4 "$base/$file" -o "$cache/$file"
for file in NT650_info.csv NT650_MI_data.npy.zip; do
  curl -fL --retry 4 -C - "https://zenodo.org/records/10652682/files/$file?download=1" -o "$cache/$file"
done
"$cache/env/bin/python" -m unittest discover -s tests -p test_answer_key_behaviour.py
"$cache/env/bin/python" analysis/answer_keys/behaviour.py > "$cache/behaviour.json"
diff -u analysis/answer_keys/runs/2026-12-31/behaviour.json "$cache/behaviour.json"
```

The same Zenodo files are available at
`https://zenodo.org/api/records/10652682/files/<filename>/content`.
Keep the ZIPs intact. The motion archive stores the uncompressed size
modulo 2³². After verifying the pinned SHA-256, the reader restores
the size in memory and checks the NPY shape and ZIP CRC while streaming.
The names in the CSV play no part in matching.

`behaviour_catalogue.mjs` reads the five keys' eligible queries and
the visible targets of each molecule. `behaviour.py` counts shared
neighbours per query within the full screen and within the exact
parent matches. `self_first` gives the number of queries whose own
profile in the other half was a closest match, first forward and then
in reverse. `reachable.common` requires one neighbour shared by both
halves that also shares a target with the query.

## Behavioural follow-up with ChEMBL forms

Use the [step 9](#step-9-behavioural-datasets) environment, data and
`SUBNETWORK_KEY_DB` setting above. The [follow-up](../../docs/ANSWER-KEYS-BEHAVIOUR.md#matching-tested-forms-to-parents)
uses the ChEMBL 37 hierarchy recorded by `rebuild_inputs.py` and the
release's chemical representations file. Only the latter is an additional
download (about 279 MiB).

```bash
cache=db/cache/step9
mkdir -p db/cache/chembl37
base=https://ftp.ebi.ac.uk/pub/databases/chembl/ChEMBLdb/releases/chembl_37
file=chembl_37_chemreps.txt.gz
curl -fL --retry 4 -C - "$base/$file" -o "db/cache/chembl37/$file"
"$cache/env/bin/python" -m unittest discover -s tests -p 'test_*behaviour*.py'
"$cache/env/bin/python" analysis/answer_keys/behaviour.py --forms > "$cache/behaviour_forms.json"
diff -u analysis/answer_keys/runs/2026-12-31/behaviour_forms.json "$cache/behaviour_forms.json"
```

`behaviour_forms.py` checks the archive SHA-256 against the published
[checksums](https://ftp.ebi.ac.uk/pub/databases/chembl/ChEMBLdb/releases/chembl_37/checksums.txt).
It also checks the December 30 hierarchy digest over tab-separated
form and parent ChEMBL IDs, sorted by form ID with LF line endings.
Each exported parent key must agree with the release, including absences.

`--forms` writes a local audit to `db/cache/step9/form_matches.json`.
Each full tested InChIKey records the source plate codes, well count,
status, the tested ChEMBL ID when unique and its catalogue parent if
known. `outside_catalogue` means an exact release hit with no catalogue
link. `unmatched` means no exact release hit.
Only `direct` and `form` enter the expanded catalogue comparison.
`by_route` groups queries after computing neighbours in the full
expanded pool. `chloride_check` audits the earlier estimate after
matching and has no effect on eligibility. Omit `--forms` to reproduce
the original direct-only results.

## Behavioural fingerprints

See the [comparison and decision](../../docs/BEHAVIOURAL-FINGERPRINTS.md).
Use the environment, pinned files and `SUBNETWORK_KEY_DB` setting from
[form matching](#behavioural-follow-up-with-chembl-forms). The main run
trains three small networks from scratch on other compounds. It does
not need the published weights or pair files.

```bash
py=db/cache/step9/env/bin/python
out=analysis/answer_keys/runs/2026-12-31
cache=db/cache/fingerprints
mkdir -p "$cache"
uv pip install --python "$py" torch==2.10.0
"$py" -m unittest discover -s tests -p 'test_answer_key_fingerprints.py'
"$py" analysis/answer_keys/fingerprints.py > "$cache/fingerprints.json"
diff -u "$out/fingerprints.json" "$cache/fingerprints.json"
```

`original` contains both run partitions and their shuffled comparisons.
`percentiles` and `shuffle` arrays are the 5th, 50th and 95th percentiles.
`partial` identifies groups in the first half of each incomplete split.
`log_vehicle` denotes Pearson correlation after log transformation and
control subtraction. `majority` counts queries retaining at least three
neighbours. `none` counts those retaining zero. `reachable_common` requires
a repeated neighbour sharing a visible target. Each query draws from the
same eligible structures in both halves. Training and shuffles are seeded
on CPU. The committed run used Python 3.12 on Apple silicon. Floating-point
differences between platforms may change learned models and their results.

For the separate checkpoint diagnostic, download the following files from
[the same DeepFish release](https://zenodo.org/records/10652682), about
306 MB total. Keep the model ZIP intact. The command checks the five file
hashes, audits the deposited pair indices against the CSV and reads only
the saved weights. These are experimental well pairs, unrelated to the
SubNetwork pairwise holdout.

```bash
for file in pairs_train.npy labels_train.npy pairs_test.npy labels_test.npy twin-nn-saved-model-state-dict.pt.zip; do
  curl -fL --retry 4 -C - "https://zenodo.org/records/10652682/files/$file" -o "$cache/$file"
done
"$py" analysis/answer_keys/fingerprints.py --published > "$cache/deepfish.json"
diff -u "$out/deepfish.json" "$cache/deepfish.json"
```

## Historical ATC audit

Read-only. Asks what the ATC answer key in
[../similarity_harness/](../similarity_harness/README.md) calls a top-1 miss,
and whether each one is a miss. It calls the page's own `sharedTargets` through
the harness, changes no file and adopts nothing. The findings, and what they
mean for choosing better keys, are in
[../../docs/SIMILARITY-LITERATURE.md](../../docs/SIMILARITY-LITERATURE.md),
Part 3.

```bash
node analysis/answer_keys/audit.mjs            # the summary
node analysis/answer_keys/audit.mjs --misses   # every top-1 miss, classified
node analysis/answer_keys/audit.mjs --classes  # every class, with its name
```

It needs `viz/graph.data.js` and `viz/gtopdb.data.js`, which are generated and
gitignored, and exits 2 without them. It opens `db/cohort1.db` read-only for
the ATC class names alone, since the payload no longer carries them, and prints
codes without names when there is no database.

Each miss goes in the first bucket that holds: the top answer shares the
query's ATC level 3 (**sibling**), shares a MeSH action (**mesh**), carries no
N code with a classmate (**unlabelled**, which the key cannot judge), or none of
these (**other**). The **filtered** grade walks the same list past only the
molecules the key can judge. It is the filtered setting of link-prediction
evaluation, and it changes no ranking.

Its filtered grade counts a molecule as judged only when it carries an N code
with a classmate. The harness's own filtered reading (`grade(...).filtered`,
docs/SIMILARITY-HARNESS.md §13) counts any molecule the key places, a class of
one included, so the two figures differ; the harness's is the one Status
quotes.

```bash
node analysis/answer_keys/agreement.mjs                  # every pair of keys
node analysis/answer_keys/agreement.mjs atc epc          # just these two
```

`agreement.mjs` asks how far the answer keys agree with each other before
either judges the ranking: over the molecules both keys judge, the share of
one key's classmate pairs the other also calls classmates. Its keys come from
the harness's `KEYS`, so the repaired ATC and FDA keys need `db/cohort1.db`.

```bash
node analysis/answer_keys/neighbours.mjs SERTRALINE MORPHINE   # what the label key says
node analysis/answer_keys/chance.mjs                           # each key against a shuffle
node analysis/answer_keys/pairs.mjs                            # the pre-registered pairs
node analysis/answer_keys/pairs.mjs --check                    # validate them, grade nothing
```

`neighbours.mjs` prints a molecule's nearest label neighbours under the label
key (`--key onsides`, or `--key onsides-all`) without asking the ranking
anything, which is how the key was checked before it first graded.

`chance.mjs` puts each key's grade beside the same lists in random order: for
a list of L molecules holding K classmates, top-1 is K / L, and the expected
reciprocal rank has a closed form. Keys differ in how many classmates they
give a molecule, so a grade means something only as its distance from that.
It also splits the label key's grade by the size of a molecule's profile.

`pairs.json` is step 4 of docs/SIMILARITY-LITERATURE.md §4.3: 243 drug pairs
(positives, known-unlike negatives, opposites), each citing a DOI or a
DailyMed label with what it says, written and committed before they graded
the ranking. `pairs.mjs` grades them under the rules in the same file, and
the key is **held out**: no `--key` loads it, so no sweep chooses a constant
by it. Editing a pair or a rule is a new version, recorded in
docs/SIMILARITY-HARNESS.md, never in the same change as a constant.

```bash
node analysis/answer_keys/power.mjs              # can each key see the sweep's changes? (~2.5 min)
node analysis/answer_keys/power.mjs --skip-listed  # ...with the listed entries (D25-D27) out of each list
node analysis/answer_keys/label_reliability.mjs  # the label key against itself, US against non-US labels
node analysis/answer_keys/confounding.mjs        # how much of the label key is shared indication
node analysis/answer_keys/difficulty.mjs         # pairwise negatives that can fail, class skew, hubness
node analysis/answer_keys/growth.mjs             # what the listed entries did to each key
```

These five are the measurements behind
[../../docs/ANSWER-KEYS-REVIEW.md](../../docs/ANSWER-KEYS-REVIEW.md), which
checks the keys against the literature on reference standards.

`power.mjs` grades the six settings of docs/SIMILARITY-HARNESS.md §15 under
the five adoption keys and compares each question's graded nDCG@10 before
and after. It reports paired bootstrap intervals over questions and over
whole classes, a sign-flip test with Holm correction across all 30 cells,
and the smallest change each key could detect. The bootstraps are seeded.
For the original seven-key MRR analysis, use the version at `5eb6b13`.

`label_reliability.mjs` runs `label_halves.py`, which rebuilds every label
profile under the key's own rules twice, from the US labels and from the UK,
EU and Japanese ones, out of the cached OnSIDES zip. It reports agreement above chance
on common ingredients in both scopes. For nDCG@10 it compares each
half’s ranking with the target ranking on the same reachable candidates,
using the other half as judge. The two sources can differ systematically.

`confounding.mjs` reads approved indications (phase 4, by MeSH id) from ChEMBL
37 at `$CHEMBL_SQLITE_PATH`, read-only. It reports how often each key's
classmate pairs share one, then rebuilds the label key so a neighbour must be
approved for another disease and grades the ranking against that.

`difficulty.mjs` counts how many of the pairwise key's negative and opposite
directions share no target and so are clean by construction, and how many
positives are already class-key classmates; it sets each class key's MRR over
questions beside its MRR over classes, and measures hubness in the top-10
lists.

`growth.mjs` reads one build twice, as built and with the molecules D25-D27
entered because a public list names them taken out of every list. It reports
how many of each key's questions are listed entries and what the old questions
grade without them, the pairwise key's rates and the lists' length both ways,
and hubness both ways with whose lists the hubs sit in. The difference is what
entering molecules the keys cannot label does to the keys.

```bash
node analysis/answer_keys/resolution.mjs                     # each key's smallest detectable change (~1 min)
node analysis/answer_keys/decide.mjs                         # the rule on the six settings above (~1.5 min)
node analysis/answer_keys/decide.mjs evidence_curated=1.0 target_weight_broad=1.0
node analysis/answer_keys/decide.mjs a=1 b=2 --confirm a=1   # then the pairwise key, once, for the chosen one
```

```bash
node analysis/answer_keys/metric_power.mjs                   # RR, AP, nDCG@10 and AUC: which metric sees a change (~1 min)
node analysis/answer_keys/metric_power.mjs --skip-listed
node analysis/answer_keys/metric_cluster.mjs                 # the same statistic with whole classes as the unit (~1 min)
node analysis/answer_keys/degree_baseline.mjs                # each key's grade for a ranker that knows only how connected a candidate is
```

`metric_power.mjs` is docs/ANSWER-KEYS-REDESIGN.md §4: for each key and
setting, the paired t statistic under four per-question metrics over the same
questions, to show how much of a key's bluntness is first-hit reciprocal
rank's. That exploratory comparison uses binary gains. The adopted rule
uses the harness's graded nDCG@10, including half credit where defined.

Rule v1.1.0 (docs/SIMILARITY-HARNESS.md §20) keeps both ATC keys for
reporting and excludes them from the adoption count and Holm correction.
`resolution.mjs` estimates detectable nDCG@10 changes for all seven keys.
Its JSON also includes the earlier MRR measure as `mrr_detectable`.

`adoption_rule.json` requires a positive mean nDCG@10 change surviving
Holm correction under an OnSIDES key and at least one of MeSH, EPC or PE.
The held-out pairwise key then checks negatives, opposites and ordering
once. All three must be no worse. `decide.mjs` applies it to each `constant=value`
candidate named, and reads `pairs.json` only under `--confirm`, for one
candidate that has already qualified. Name every candidate considered in one
run: the Holm family is the cells that run grades. The statistics are shared
with `power.mjs` and `sweep.mjs` in `../similarity_harness/paired.mjs`.
