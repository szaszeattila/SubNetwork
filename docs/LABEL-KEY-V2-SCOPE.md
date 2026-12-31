# Scoping the label key v2 (ANSWER-KEYS-REVIEW §7, step 3)

Written 2026-11-15 against the build of 2026-10-16 (3,291 entries). **A scope,
not a change: nothing here is built or adopted.** It says what step 3 would
touch, what the data allows, and which decisions are the user's before any of
it is built. Step 1 (the decision rule, SIMILARITY-HARNESS §19) is done; step 2
(pairwise key v2) is independent of this one and can go in either order.

Step 3 has four bullets
([ANSWER-KEYS-REVIEW.md](ANSWER-KEYS-REVIEW.md) §7): require agreement across
regulators, or report US-only and non-US readings; remove the effects that are
a drug's own indications, through identifiers; consider OFFSIDES; and freeze
each version's answers, not only its rules. Measured against the data, they
are very different in cost and in what they would buy:

| bullet | cost | what the measurement says | needs the user |
| --- | --- | --- | --- |
| freeze the answers | small, no new data | nothing stands in the way | which version is frozen (v1 or only v2) |
| two regulators | small to build | cuts the nervous-system key from 395 profiles to 113, which likely costs it D15, the one change it can see now; and it makes the reliability test circular | which regulator rule, if any, becomes v2 |
| indication removal | blocked on a bridge | the only open identifier bridge, Wikidata, reaches 1,027 of 2,998 molecule–indication pairs and misses epilepsy, depression, psychosis and Parkinson's; removing exact indication terms removes 54 effects | the bridge, and how far beyond the term itself to remove |
| OFFSIDES | a new source and backfill | not measured; the one pinned stand-in (DrugCentral's FAERS table) is not indication-adjusted, so it does not serve the bullet's purpose | whether to do it at all in step 3 |

The recommendation, in §5, is to build step 3 in five changes. Freeze the
answers and carry each effect's regulators first, since both are cheap and
need no decision. Measure the regulator readings before choosing one. Leave
the indication removal until a bridge is chosen, and take OFFSIDES out of
step 3.

---

## 1. What exists

- **`scripts/resolve_cohort_label_effects.py`** writes three tables from the
  pinned OnSIDES v3.1.1 zip. `label_effect_molecules` holds each molecule's
  RxNorm ingredient and its single-ingredient labels by country
  (`JP:2|UK:4|US:120`). `label_effects` holds one row per molecule and effect,
  with **a pooled label count and no per-country count**.
  `label_effect_terms` holds each OnSIDES term's placement in MedDRA through
  ADReCS v3.3.
- **`analysis/similarity_harness/onsides_key.json` v1.0.0** holds the rules:
  two scopes (`onsides`, the nervous-system and psychiatric SOCs;
  `onsides-all`, every effect), `min_labels` 2, `min_effects` 5, five peers and
  half credit to ten.
- **`harness.mjs`, `onsidesKey()`** recomputes the neighbours on every load
  from the database (`labelProfiles`, then `nearestByProfile`). That is why a
  catalogue change moves v1's answers (review §6.1, point 5).
- **The measurements:** `label_halves.py` reads the OnSIDES zip itself to split
  labels into a US and a non-US half. `label_reliability.mjs` is the noise
  ceiling (review §3.4) and `confounding.mjs` the shared-indication test, which
  reads ChEMBL's phase-4 `drug_indication` directly.
- **Consumers of the key names `onsides` / `onsides-all`:** `KEYS` in
  `harness.mjs`, `resolution.mjs` (`KEY_NAMES`), `power.mjs`, `growth.mjs`,
  `chance.mjs`, `neighbours.mjs`, `adoption_rule.json` (as the only keys that
  read no curation), `scripts/cohort/status.py` (the Status block), and
  `tests/similarity_harness.test.mjs`, `tests/adoption_rule.test.mjs` and
  `tests/test_cohort_label_effects.py`.

**The label key carries the adoption rule.** `adoption_rule.json` v1.0.0
requires a detection under a key reading no curation, and the two label
readings are the only such keys. So a v2 that cannot detect D15 would leave
the rule unable to support any change. Whatever v2 becomes, the rule keeps
naming v1 until a separate change, rule v1.1.0, names v2. The rule says it is
never changed together with a constant. A key is not a constant, but the rule
lists its keys by name.

## 2. Two regulators

**Measured** with a scratch script, not committed: OnSIDES v3.1.1 read by the
backfill's own `read_onsides`, ingredients as `label_effect_molecules` has
them, and v1's `min_labels` applied within each regulator. These are
ingredients with five or more effects in scope. They are not questions, so
they differ a little from Status's 413 and 350.

| | nervous system | every effect |
| --- | --- | --- |
| v1 profiles (pooled labels) | 395, median 12 effects | 592, median 38 |
| v2, an effect in ≥ 2 regulators' labels | **113**, median 9 | **325**, median 15 |

Of the 675 ingredients with a label, 221 have labels from one regulator only:
152 are US-only, 47 UK-only and 22 EU-only. Under the two-regulator rule none
of these can have a profile.

Three consequences:

1. **Power.** Detectable change scales as 1/√n. Going from about 350
   nervous-system questions to about 100 would move the label key's
   resolution from 0.012 to roughly 0.022. That is an estimate, not a
   measurement. It is about the size of D15's effect, the one change the
   label key now detects. The every-effect reading would lose less, going
   from 514 questions to about 300.
2. **The reliability test becomes circular.** `label_reliability.mjs`
   compares a profile built from the US labels with one built from the non-US
   labels. Under a rule that keeps only effects both sides list, the two
   halves agree by construction. The review's gate, "a v2 that does not raise
   [reliability] is not better", cannot be applied to this variant as the test
   stands. A within-regulator split doesn't help either: US repackager labels
   are copies of one text, so that split would overstate agreement.
3. **The regulators are not equally independent.** A UK SmPC for a centrally
   authorised product is largely the EMA's text. So "UK and EU agree" is
   weaker evidence than "the US and one other agree". If the rule is adopted,
   the defensible version is US against non-US, which is narrower still.

**So the review's alternative looks better as the first move:** add a US-only
and a non-US reading beside the pooled one, as readings rather than as v2.
Their mutual agreement is already known (14% shared neighbours), so they add
nothing as a reliability measure. What they would show is whether a sweep
change holds up under each regulator's labels separately. Each reading added
to a `decide.mjs` run widens Holm's family, so they should be reported beside
the rule's keys, not inside them.

## 3. Removing a drug's own indications

The remedy the review cites is SIDER's (Kuhn 2016): drop the side effects that
are the drug's own indications. Doing that by identifier needs three things.

- **The indications.** ChEMBL `drug_indication` at phase 4, by MeSH id, forms
  folded onto parents, as `confounding.mjs` already reads them. The backfill
  opens ChEMBL already, so it could write them. `molecule_indications` will
  not do, because it holds in-scope diseases only, and the every-effect
  reading needs a cancer drug's cancer too. 659 of the label key's molecules
  have one, over 680 distinct headings.
- **A MeSH → MedDRA bridge, by identifier.** This is the blocker.
  - *Wikidata* (an item carrying both P486 and P3201; queried live
    2026-11-15, unpinned): 195 of the 680 headings reach a MedDRA code, and
    1,027 of the 2,998 molecule–indication pairs. Its MedDRA coverage was
    already found thin for effects (DATA-QUALITY-LOG, 2026-10-14). For
    indications it misses Epilepsy, Depressive Disorder, Depressive Disorder
    Major, Psychotic Disorders, Parkinson Disease, Multiple Sclerosis,
    Hypertension and Diabetes, which are the CNS indications that matter most
    here. Of the 238 codes it returns, 131 are ADReCS PTs; the rest are LLTs
    or non-current codes.
  - *UMLS* links MeSH and MedDRA through shared CUIs, which makes it the
    complete route. But it needs a UMLS licence, and MedDRA content in it
    carries MedDRA's own restriction. Whether this public repository could
    commit anything derived from it is a licensing question.
  - *A reviewed mapping file*, written by hand like
    `config/cohort1_target_wikidata.json`: each indication MeSH id → the
    MedDRA PT code(s) it is, chosen from ADReCS's PT list, with a reason, and
    null where none fits. That is identifier-to-identifier, so it is
    invariant 15's precedent. It costs review effort. The top 60 headings
    cover most pairs.
  - *Refused:* matching a MeSH heading's name against ADReCS synonyms. ADReCS
    synonyms look MeSH-derived ("Deficiencies, Prothrombin"), which makes the
    match tempting, but it is a name match across vocabularies.
- **How far to remove.** A label lists symptoms, not the disease. Taking out
  the indication's own term barely changes the key. Through the Wikidata
  bridge, widening to the indication PT's MedDRA HLT or HLGT through ADReCS's
  hierarchy (identifier-only) does this:

  | removed | nervous-system profiles losing ≥ 1 effect (of 397) | effects removed | profiles falling below 5 |
  | --- | --- | --- | --- |
  | the indication's own PT | 39 | 54 | — |
  | every PT in its HLT | 55 | 105 | 3 |
  | every PT in its HLGT | 82 | 249 | 8 |

  Under every effect, 221 of 585 profiles lose something at HLGT, 953 effects
  in all. These counts are lower bounds: they cover only the third of pairs the
  bridge reaches, so a complete bridge would remove much more. Two cautions.
  First, HLT and HLGT widening rests on ADReCS's hierarchy for the
  every-effect reading too, and that reading was designed to stand without
  ADReCS (`onsides_key.json`, *why*). Second, the level is a judgement about
  what counts as "the disease's symptoms", the same kind of choice as
  `OPPOSED_ACTIONS`. It should be fixed before the key grades anything.

**The two gates may pull against each other.** The review accepts a v2 if it
raises the key's reliability and if `confounding.mjs`'s "other diseases only"
row rises above its shuffle. Shared indication is a signal both regulators'
labels carry, so removing it will probably *lower* the US/non-US agreement
while it lowers confounding. Which gate wins should be written down before the
measurement, or the result will be read whichever way it comes out.

## 4. Freezing the answers

This is the cheap, decision-light part, and it fixes a real defect: under
v1.0.0 the label key's answers move whenever the catalogue changes (30 of 409
nervous-system questions changed between the two builds).

- **At a version cut**, a script (`analysis/answer_keys/freeze_label_key.mjs`,
  or `evaluate.mjs --freeze`) writes
  `analysis/similarity_harness/onsides_v2_answers.json`. For each scope it
  holds the build it was cut on, the universe of ingredients with a profile,
  and for each question ingredient its peers and half-credit ingredients, as
  RxNorm ids. The file holds about 400 × 10 ids per scope and no OnSIDES or
  ADReCS content beyond which ingredients neighbour which.
- **The loader reads the frozen answers when the key file names one.** A
  molecule is judged only when its ingredient is in the frozen universe, so a
  newly entered labelled molecule is skipped like a listed entry, never
  graded as a miss. Molecules still reach ingredients through the current
  `label_effect_molecules`, so a molecule the catalogue gains for an
  ingredient already frozen is that ingredient's.
- **Drift is reported, never used.** The loader also recomputes the answers
  and prints how many questions' answers differ from the frozen ones. That is
  §6.1's comparison, made repeatable instead of done once by hand.
- **v1 is left as it is.** Its answers on the 2026-10-13 build cannot be
  recovered (review §8), and freezing it now under the same number would be
  the drift the change is meant to stop. One option is to freeze v1's
  current answers as `v1.0.0-answers-2026-10-16` and keep them beside it,
  since some comparison is better than none. That is the user's call.

## 5. Proposed changes, in order

Each is its own change, and none touches the score.

1. **Carry each effect's regulators.** Add a `labels_by_source` column to
   `label_effects` (`UK:3|US:14`) in `db/schema_cohort.sql`, and write it from
   the backfill. The backfill already knows each label's source. The harness
   and `label_halves.py` can then read regulators from the database instead
   of rereading the 400 MB zip. v1's grades must come out identical, and a
   test should hold them to that. Then rerun the backfill (about 15 s). Touches
   the backfill, its schema, `test_cohort_label_effects.py` and the CLAUDE.md
   data model.
2. **Generalise the loader and freeze the answers.** `onsidesKey()` reads
   regulator, removal and answers rules from the key file, with v1's file
   meaning what it means today. The freeze script and drift report come with
   it, plus harness tests on a synthetic key: a new molecule is not judged,
   drift is counted, and v1 is unchanged.
3. **Measure the regulator readings.** Add `onsides-us` and `onsides-nonus`
   (and `-all` forms) as readings, then measure each one's questions,
   resolution and grade, and the two-regulator variant's, with
   `resolution.mjs` and `power.mjs`. This is a measurement, written up as a
   SIMILARITY-HARNESS section. Afterwards the user chooses v2's regulator rule
   from it, or chooses none.
4. **Indication removal**, once the bridge is chosen (§3). Write the
   indications and the bridge into a table the label backfill owns (for
   example `label_effect_indications`: molecule, MeSH id, MedDRA code, via
   which route). Fix the removal level in the key file, and rerun
   `confounding.mjs` and `label_reliability.mjs` against the gates fixed
   beforehand. If the reviewed-file route is chosen, the review of the
   mapping is the bulk of the work.
5. **Cut v2.0.0.** Write `onsides_v2_key.json` with a changelog naming the
   review. Freeze its answers, and add SIMILARITY-HARNESS §20 and the Status
   lines (`status.py`, `test_cohort_status`). Note in the review that step 3
   is done. A **separate** change then moves the rule to v1.1.0 to name v2
   among its no-curation keys, and only if v2 can still detect D15.

**OFFSIDES is left out of step 3.** It is a new source with its own
licence, release and route to RxNorm, none checked here, and it is
indication-adjusted, which no other source here is. That makes it a key of its
own rather than a v2 rule. DrugCentral's `faers` table is already pinned
(MedDRA PT codes with a likelihood-ratio threshold, CC BY-SA 4.0, by struct id
to ChEMBL), and it would be the cheaper FAERS-based judge. But it is not
adjusted for indication, so it answers a different question from the one the
bullet asks.

## 6. Decisions for the user

1. **v2's regulator rule:** none (pooled, as v1), two regulators, or US and
   non-US. Recommended: decide after change 3 measures them, and expect
   "pooled, with US and non-US readings beside it".
2. **The indication bridge:** Wikidata (open, a third of the pairs), UMLS
   (complete, licensed), or a reviewed mapping file (open and complete,
   effort). Recommended: the reviewed file, limited to the headings that
   cover most pairs, with every other heading recorded as not reviewed.
3. **The removal level:** the indication's PT, its HLT, or its HLGT.
4. **Which gate wins** if reliability falls while confounding falls.
5. **Freeze v1's current answers too**, or only freeze from v2.
6. **OFFSIDES:** a later step of its own, or dropped.

## 7. How much to trust this

- Every figure in §2 and §3 comes from a scratch script run once on
  2026-11-15. It was not committed and does not meet the project's rule that
  every measurement has a read-only script in the repository. Changes 3 and 4
  would redo these figures with committed scripts.
- The Wikidata query was live and unpinned. Its counts will move as Wikidata
  is edited.
- The power estimate in §2 scales the measured resolution by √n. It is an
  order of magnitude, as the review's own §8 says of its estimates.
- Profile counts are per ingredient before the payload filter, so they differ
  slightly from the harness's question counts.
