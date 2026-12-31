# Answer key roadmap

December 31, 2026 · [Prospective rule v2.0.0](ANSWER-KEYS-RULE-V2.md) · [Baseline rule v1.1.0](SIMILARITY-HARNESS.md#20-graded-ndcg10-and-five-adoption-keys-2026-12-29)

The ranking is intended to find shared pharmacological action. A better
score against a drug class or a label can also come from shared use, chemical
structure or the same curated information appearing on both sides. We need
to measure those possibilities before changing ranking weights.

**Steps 1–6 completed on December 30.** The [first three steps](ANSWER-KEYS-BASELINE.md)
cover the five-key baseline, frozen OnSIDES answers, regulator comparison
and grouped sensitivity checks. The [step 4 evidence comparison](ANSWER-KEYS-EVIDENCE.md)
shows how much the scores and coverage depend on curation. The
[step 5 controls](ANSWER-KEYS-CONTROLS.md) flagged shared use on all
six OnSIDES comparisons. The [step 6 triplet benchmark](ANSWER-KEYS-TRIPLETS.md)
is frozen with 141 independently reviewed questions across 64 anchors.
It remains unscored.

**[Step 7 completed on December 31](ANSWER-KEYS-REASSESSMENT.md).**
Removing PE or making OnSIDES optional left all six screening decisions
unchanged. No label gain passed the corrected tests on both regulator
groups. On the matched questions, even the pooled labels showed no
significant gain after correction.

**[Step 8 completed on December 31](ANSWER-KEYS-RULE-V2.md).**
Rule v2.0.0 requires a grouped, Holm-corrected gain of at least 0.010
nDCG@10 on both MeSH and EPC. PE and the two label scopes are diagnostic.
Shared use and structure raise review flags. Only one selected setting
can proceed to pairwise and triplet confirmation. We froze the rule
without testing settings or scoring either holdout. The ranking is
unchanged.

**[Step 9 completed on December 31](ANSWER-KEYS-BEHAVIOUR.md).**
We deferred a behavioural pilot. Full InChIKeys linked 58 catalogue
parents to the randomized DeepFish screen. The two splits left 22 and
18 parents with a behavioural neighbour that both halves selected and
the graph could reach. The [form matching follow-up](ANSWER-KEYS-BEHAVIOUR.md#matching-tested-forms-to-parents)
expanded the comparison to 152 parents and raised those counts to
72 and 60. Rule v2.0.0 and the holdouts remain unchanged.

## Order of work

| Step | Work | What would make it useful |
| --- | --- | --- |
| 1 | Establish the five-key baseline | Report graded nDCG@10 and uncertainty on the same build for MeSH, EPC, PE and both OnSIDES scopes. Preserve MRR and coverage for comparison. |
| 2 | Freeze the OnSIDES answers and measure regulator agreement | Record full and half-credit ingredient neighbours in both scopes. Separate changes in the answer set from changes in the ranking. Compare US with non-US labels on a common set of ingredients. |
| 3 | Investigate dependence and conflicting verdicts | Compare question and cluster tests on the same 30 comparisons. Identify gains that depend on one group and candidates with significant losses elsewhere. |
| 4 | Separate measured and curated evidence | Compare the combined ranking with measurements alone and curation alone. Remove the separate GtoPdb directions as well as curated claims in the measurements-only run. Rebuild prevalence, breadth and direction indexes. Report who is still reachable. |
| 5 | Control for shared use and chemical structure | Compare within indication groups and match on structural similarity. Include the hard cases in both directions, such as different scaffolds with a common mechanism. Treat controls as diagnostic flags initially. |
| 6 | Build an independent triplet benchmark | Source, independently review and adjudicate comparisons where both candidates share a target with the anchor. Cover opposites, selectivity, incidental hits, families and species. Keep the final set unseen until confirmation. |
| 7 | Reassess PE and mandatory OnSIDES support | Quantify which decisions each changes and how repeatable the label evidence is. Retain independent confirmation if the current requirement changes. |
| 8 | Specify adoption rule v2 | Decide the test unit, treatment of conflicting gains and losses, a smallest worthwhile change, and how to read the controls. Freeze the rule before evaluating new settings. |
| 9 | Assess behavioural datasets | Check availability, identity, licence, replicate reliability and overlap before piloting an independent behavioural key. |

## Analysis plan for steps 1–3

Use the exported ranking without filtering unlabelled entries, as in
v1.1.0. Count questions with no reachable full match separately. Compare
the six settings already listed in `paired.mjs` on the same questions and
use 10,000 seeded resamples. Leave the held-out pairwise key closed. The
six settings have been explored before, so these are diagnostic reruns.

For labels, freeze a dated copy of v1's pooled answers beside the live key.
Keep the two scopes separate and include ties at both boundaries. Compare
regulators on the intersection of eligible ingredients with IDF recomputed
in that intersection. Measure neighbour overlap and ranking agreement.
Regulator differences include reporting practices, population and coverage.
We use agreement to assess reproducibility. It cannot establish a ceiling.

For class keys, group each question by its first eligible class in sorted
order, following the existing class bootstrap. For labels, group by RxNorm
ingredient. Flip the signs of all changes in each group together, keeping
each question's original weight. Compare this sensitivity analysis with the
ordinary paired test. Apply Holm separately to each complete family of 30
tests at 5%. Report changes in qualification and significant gains alongside
significant losses. A candidate with both merits review. These diagnostics
do not alter the decision rule.

Single-class assignment misses dependencies across overlapping classes.
Ingredient grouping handles duplicate forms but leaves dependence through
shared neighbours. Neither test proves that all remaining groups are
independent. Avoid choosing whichever test gives the preferred answer.

## Step 5 analysis plan

Keep the same five keys, frozen labels and combined ranking. Compare the
current weights with the three previously qualifying changes, one at a
time. These are diagnostics on a reused catalogue. Do not count either
control toward adoption, change a weight or open the held-out pairs.

1. Build two descriptive controls. Use exact MeSH overlap among ChEMBL 37
   phase-4 indications across all forms and diseases, as in
   `confounding.mjs`. For structure use the five nearest parent molecules
   by Morgan fingerprint Tanimoto similarity (radius 2, 2,048 bits,
   ties included). Use full-credit binary nDCG@10 on the displayed
   lists. Flag a positive control gain at least as large as a positive
   key gain on the same queries. A flag warrants inspection.
2. Inside each key, compare reachable full-credit answers with judged
   zero-credit alternatives by their numerical similarity scores. Give
   ties half a win. Exclude unjudged and half-credit candidates from
   these binary comparisons. Average comparisons within a query first.
3. Separate shared and disjoint known indications. Unknown status never
   counts as disjoint. Match candidates whose Tanimoto similarities to
   the query differ by at most 0.05, separately and together with the
   indication requirement. Repeat the joint comparison at 0.025. Compare
   the joint result with an unrestricted comparison on the same queries
   with both controls observed. Report coverage and paired 95% bootstrap
   intervals by class or ingredient.
4. Stress-test disagreements. Can a full-credit answer with a different
   nonempty Murcko scaffold and Tanimoto at most 0.30 outrank a zero-credit
   alternative with the same scaffold and Tanimoto at least 0.40? Also
   compare a disjoint-use answer against a shared-use alternative. Show
   the reverse arrangements for context. Class membership and label
   similarity are proxies. A zero-credit candidate is not an established
   pharmacological negative.

## Step 7 analysis plan

Use the six previously explored settings and the December 30 inputs.
These are sensitivity checks. Leave v1.1.0, the weights and both held-out
benchmarks unchanged.

1. Replay the step 3 question and grouped tests. Remove PE from the
   decision, make label support optional while still requiring two
   provenances, and combine the two changes. Also check class keys alone,
   each label scope alone with the class keys, and requiring both scopes.
   Count FDA once and labels once. First keep the original 30-test Holm
   decisions fixed. Then redo Holm across all six settings and only the
   retained keys to distinguish changes in the correction from changes in
   the evidence required. Count the questions PE adds beyond EPC and MeSH.
2. Rebuild the step 2 US and non-US answers on common eligible ingredients.
   Within each scope, keep the same molecule questions with a reachable
   full-credit answer under both sources and the frozen pooled key. Grade
   the unfiltered lists under each of the three keys. Repeat the pooled
   comparison on these questions to expose the effect of restricting
   coverage. Report changes in graded nDCG@10 and paired US minus non-US
   differences with 95% intervals resampling whole ingredients.
3. Substitute each matched label reading for both label keys in turn.
   Keep the three original class keys. Use a separate 30-test Holm family
   for each source and test unit, as in step 3. Distinguish agreement in
   direction from repeated detection in the same scope and from repeated
   qualification. These comparisons reuse data and cannot confirm a change.
