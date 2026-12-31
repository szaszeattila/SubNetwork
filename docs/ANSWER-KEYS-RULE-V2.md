# When a ranking change earns adoption

December 31, 2026 · [Roadmap step 8](ANSWER-KEYS-ROADMAP.md) · [Rule v2.0.0](../analysis/answer_keys/adoption_rule_v2.json)

**Require a gain of at least 0.010 in mean graded nDCG@10 on each of
MeSH and FDA Established Pharmacologic Class (EPC).** Both gains must
pass a grouped test after correction. Pick at most one candidate. To
adopt it, require no deterioration on any of the three pairwise checks
and a strict ordering gain on the independently reviewed triplets.

This is the frozen protocol for the next prospective comparison of
scoring constants. We froze the rule before testing any setting
under it. Neither holdout was scored. The six settings examined in steps 1–7 informed
the design. They cannot validate it. The [v1.1.0 file](../analysis/answer_keys/adoption_rule.json)
and its five-key command remain available to reproduce that work.

## Before looking at grades

Commit the full ordered list of distinct changes, the rationale for
each, the current values and the single build to compare them on. Each
change sets one existing constant. Record the code revision, catalogue
size, input hashes, class definitions and source versions, including
the frozen OnSIDES answers and indication snapshot. Use the step 6
catalogue and the audited inputs for its holdout. A changed catalogue
needs a new eligibility and overlap audit before screening.

Keep every candidate in the family, including unsuccessful ones. No
adding settings after inspecting results, rerunning a shortlist, picking
a seed or switching to another rule. If a setting has already been
explored, disclose that and the search that produced it. A repeat on
the same data remains exploratory.

## Screen on two class keys

1. Use the combined evidence and the viewer's full displayed order on
   one build. Use [§20's graded nDCG@10](SIMILARITY-HARNESS.md#20-graded-ndcg10-and-five-adoption-keys-2026-12-29),
   including half credit and unjudged positions. Normalize against the
   reachable ideal. Require a reachable full answer somewhere. Keep the
   same reachable candidates and questions within each key. Stop for
   changed sets, missing cells, empty keys or invalid scores.
2. Subtract current from candidate per question. Average with one vote
   per molecule question. Assign each question to its first eligible
   class in sorted order, as in `firstClass`. For label diagnostics
   group forms by RxNorm ingredient. Flip the signs of **whole group sums**
   independently within each key. Use a two-sided test against zero
   with 100,000 draws, resetting Mulberry32 to seed 17 per cell.
   Count ties as extreme, as in `paired.mjs`. Add one to both the
   extreme count and the draw count.
3. Apply Holm at 5% once across **2 × the number of candidates**. Each
   of MeSH and EPC must pass and its unrounded mean change must be at
   least +0.010. A gain on one cannot offset a loss or a shortfall on
   the other. A detected gain and a detected loss always warrant a
   conflict flag. A primary loss rules out the candidate.
4. Among those passing, maximize the **smaller** of the two gains. Use
   registration order for exact ties. If none passes, keep the current
   ranking and both holdouts closed. Archive the full screen and commit
   the selected change and rationale before any confirmation.

**Why group?** [Step 3](ANSWER-KEYS-BASELINE.md#3-how-much-the-decision-depends-on-grouping)
found 16 detections with grouping versus 19 by question. Related queries
can move together. Grouping keeps the question-weighted target while
allowing this dependence. Overlapping classes and shared neighbours
still link groups. More draws reduce Monte Carlo variation near a cutoff.

**Why one point?** Changing a default requires a mean gain of
one point on a 0–100 scale on each key. For example, with one full answer
and no partial credit, moving that answer from eleventh to first on one
query in a hundred, with no other movement, gives exactly 0.010.
This is a policy judgement. The [baseline](ANSWER-KEYS-BASELINE.md)
estimated detectable changes around 0.0044 and 0.0087 respectively
under an ungrouped approximation before correction. Those figures
describe precision. They cannot tell us what readers value. Testing
against zero and checking the point estimate does not establish that
the true effect exceeds 0.010.

## Read the other evidence separately

| Reading | What to do with it |
| --- | --- |
| FDA Physiologic Effect (PE) and frozen OnSIDES CNS and all effects | Report all three separately. Use one additional descriptive Holm family of 3 × candidates at 5% with the same grouped test. Highlight corrected losses even if both primary keys pass. No votes, vetoes or tie breaks. |
| Both ATC benchmarks, MRR, class means, ordinary question tests | Retain for comparison only, outside both families. Preserve the existing ATC regression test. |
| Measurements alone and curation alone | Report the [step 4](ANSWER-KEYS-EVIDENCE.md) reach and matched comparisons. Mark a change inapplicable where its evidence is absent. A gain confined to the combined graph cannot be attributed to measurements alone. |
| Shared indication and chemical structure | Apply the [step 5](ANSWER-KEYS-CONTROLS.md) flags below. Neither changes eligibility or selection. |

[Step 7](ANSWER-KEYS-REASSESSMENT.md) found PE added coverage but no
unique FDA support. Label gains depended on scope and coverage. Neither
label scope showed a corrected gain on both regulator groups. A diagnostic
loss limits what we can claim about that outcome. Record it with the
selection even when it does not block confirmation.

For each key and control, compute both nDCG changes on their common
scoreable questions. **Flag when the key gains and the control gains at
least as much**, including equality. Keep unknown indications separate
from disjoint uses. Report no overlap as unavailable. Show counts and
the paired ordering changes after matching on indication and structure
at 0.05 and 0.025 Tanimoto tolerances, alongside the unrestricted
comparison on the same queries and the step 5 hard cases. A flag can
reflect genuine correlation with mechanism. A matched AUC measures a
different outcome and cannot be subtracted from an nDCG gain.

For all five keys archive counts (including unreachable questions),
group counts, before and after means, unrounded changes, movement counts,
raw grouped p-values and Holm decisions. Include 95% paired percentile
intervals resampling whole groups (100,000 draws, seed 19) and the
range after omitting each group in turn. Report reversals. Neither
the intervals nor omission checks change the decision.

## One confirmation for the selected change

MeSH and EPC have different curators but can both reward curated target
claims. Screening alone is insufficient. Compare the locked candidate
to the unchanged baseline on the same build, once on **both** benchmarks.
Use the full frozen keys. Require all five checks below.

| Benchmark | Pass condition |
| --- | --- |
| Pairwise v1.0.0, negatives | Fraction outside the top ten or absent does not fall. |
| Pairwise v1.0.0, opposites | Same condition, evaluated separately. |
| Pairwise v1.0.0, ordering | Mean per-list ordering AUC does not fall. Positive recall is reported separately. |
| Triplets v1.0.0, questions | More wrong-to-right than right-to-wrong changes across all 141 questions. |
| Triplets v1.0.0, anchors | The unweighted mean of the 64 within-anchor correct fractions increases. |

Use the [pairwise scoring rules](../analysis/answer_keys/pairs.mjs)
and [step 6 protocol](ANSWER-KEYS-TRIPLETS.md#confirmation-only).
A tied triplet score fails strict ordering in either setting. Use
unrounded rates, treating differences within 1e−12 as equality for
floating-point comparisons. Refuse missing or nonfinite readings,
changed denominators or incomplete keys. Archive both summaries,
including ties, discordant counts, challenge breakdowns and descriptive
McNemar results. Subgroups and p-values cannot override these checks.

The triplets must provide positive evidence because neither class key
is independent of curation. Requiring both gains prevents anchors with
many questions from masking a decline in the mean across anchors. Even
a single net improvement can meet this directional requirement. It
cannot establish population superiority. The questions are held out,
but molecules and underlying publications can overlap with the screen.

**An unchanged triplet result is inconclusive and blocks adoption.**
Any failed or invalid confirmation leaves the ranking unchanged. Record
the outcome even on failure. Never try the runner-up or tune against
these results. Once disclosed, these questions cannot supply fresh
independent confirmation for a revised search. A pass supports a
separate reviewed change to the constant. Amend the rule only in a new
version before another search.
