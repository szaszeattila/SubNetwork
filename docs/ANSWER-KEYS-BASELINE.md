# Five answer keys on the October export

December 30, 2026 · [Roadmap, steps 1–3](ANSWER-KEYS-ROADMAP.md) · [Reproduce the analysis](../analysis/answer_keys/README.md)

**Three of six settings qualified for further testing under both methods.**
Grouping related questions reduced the number of significant comparisons
from 19 to 16. No candidate showed both a significant gain and a significant
loss. The ranking constants and adoption rule v1.1.0 are unchanged, and
we did not run held-out confirmation.

## Which data these numbers describe

This is a fresh measurement of the ranking exported on October 16, 2026.
The original cohort database was unavailable. The ranking, MeSH memberships
and molecule identities come from that export. We verified every parent
by ChEMBL 37 molecule number and identifier. All 2,799 available InChIKeys
matched, and the remaining 492 were absent on both sides. The FDA backfill
checked 1,780 additional forms against the August 4 UNII records and
the December 7 RxNav release, queried on December 30. It resolved 953
molecules through a parent and 21 through another form. Two ambiguous
matches were excluded. No lookup failed.

The rebuilt database is separate from the cohort. Differences from the
October report could reflect changes in the lookup sources.

## 1. Five-key baseline

Each question asks for neighbours of one molecule. The denominator contains
molecules with at least one full-credit peer in their ranking. The
unreachable column counts the other labelled molecules. Candidates the
key cannot judge still occupy their displayed ranks. The ideal order for
graded nDCG@10 uses the same reachable list. MRR describes the first
full-credit hit.

| Key | Scored / labelled | Unreachable | nDCG@10 | 95% CI by question | Groups | 95% CI by group | MRR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| MeSH | 978 / 1183 | 205 | 0.3866 | 0.3683–0.4055 | 168 | 0.3553–0.4190 | 0.5607 |
| EPC | 469 / 502 | 33 | 0.4709 | 0.4422–0.4990 | 114 | 0.4223–0.5194 | 0.5650 |
| PE | 612 / 717 | 105 | 0.3429 | 0.3193–0.3672 | 142 | 0.3014–0.3855 | 0.4984 |
| OnSIDES CNS | 350 / 413 | 63 | 0.1831 | 0.1589–0.2078 | 334 | 0.1576–0.2097 | 0.2512 |
| OnSIDES all | 514 / 617 | 103 | 0.2317 | 0.2087–0.2555 | 495 | 0.2080–0.2559 | 0.3056 |

EPC means Established Pharmacologic Class and PE means Physiologic
Effect. MeSH uses pharmacological actions. For EPC, a shared eligible
mechanism of action earns half credit without a shared class. CNS here
includes nervous-system and psychiatric effects. The keys have different
question sets and credit rules. A larger score alone
does not make a key more reliable. Both intervals use 10,000 seeded
percentile bootstrap samples. Grouping follows section 3.

## 2. Frozen label neighbours and regulator agreement

The [snapshot](../analysis/answer_keys/runs/2026-12-30/onsides.json) fixes
the ingredient mapping and both sets of OnSIDES v1 answers. The five
closest positive similarities receive full credit and positions six to
ten receive half credit, with ties included at both boundaries. The
pooled answers use OnSIDES v3.1.1 and the ADReCS v3.3 hierarchy.
The snapshot has 395 CNS profiles and 592 all-effect profiles. Two
CNS questions have ties extending beyond rank ten. Frozen and live answers
agreed for every mapping and both scopes on the day of the run. The frozen
scores also reproduced with the database disconnected.

We rebuilt separate profiles from US labels and the pooled UK, EU and
Japanese labels. Each side applied v1’s label support and minimum effect
thresholds independently. We refit the inverse document frequencies
within the shared ingredient set on each side. Each ingredient counts
once. Overlap divides the shared full-credit neighbours by the smaller
list size. The chance expectation holds both list lengths fixed and draws
uniformly from the other shared ingredients. We also report intersection
over union (Jaccard) and a bootstrap interval over ingredients.

| Scope | US eligible | Non-US eligible | Both | Compared | Mean overlap (95% CI) | Chance | Jaccard |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OnSIDES CNS | 271 | 294 | 152 | 152 | 14.1% (11.7%–16.4%) | 3.3% | 8.4% |
| OnSIDES all | 524 | 458 | 379 | 379 | 17.0% (15.0%–19.1%) | 1.3% | 10.9% |

For each judge below, we compared the other label source’s ranking
with the target ranking. We used one query per ingredient (the lowest
parent molecule number), deduplicated candidates in rank order and kept
only candidates present in both lists. Each scored query needed a
full-credit match in that intersection. These nDCG@10 values answer a
narrower question than the unfiltered baseline.

| Scope | Judge | Matched questions | Other labels | Target ranking |
| --- | --- | ---: | ---: | ---: |
| OnSIDES CNS | US | 125 | 0.3751 | 0.4063 |
| OnSIDES CNS | Non-US | 126 | 0.3639 | 0.3973 |
| OnSIDES all | US | 319 | 0.3800 | 0.4017 |
| OnSIDES all | Non-US | 314 | 0.3673 | 0.3613 |

The sources shared fewer than one of the five nearest neighbours on
average in either scope, even though both overlap rates exceeded chance.
On matched candidates the target ranking scored higher than the other
label source in three of four comparisons. These are descriptive
differences. Reporting practices and coverage vary by regulator, so
cross-source agreement cannot serve as an upper bound on target ranking
performance. Keep the two scopes visible separately. They draw on the
same labels and provide one source of support under the rule.

## 3. How much the decision depends on grouping

The six settings were previously explored. Each entry is the mean
change in nDCG@10 from the current ranking on exactly the same questions.
**Q** marks a significant change under the question test and **G** under
the grouped test. Each test used 10,000 seeded two-sided sign flips and
its own Holm correction across all 30 comparisons at 5%.

| Setting | MeSH | EPC | PE | OnSIDES CNS | OnSIDES all |
| --- | ---: | ---: | ---: | ---: | ---: |
| `opposed_pair_factor 0.25 -> 1` | -0.01325 **QG** | -0.02330 **QG** | -0.01428 **QG** | -0.01120 **QG** | -0.00784 **QG** |
| `evidence_curated 0.75 -> 1` | +0.01102 **QG** | +0.01509 **Q** | +0.01137 **Q** | +0.00880 **QG** | +0.00690 **QG** |
| `evidence_multi 0.9 -> 0.75` | +0.00045 | -0.00085 | +0.00081 | +0.00069 | -0.00075 |
| `target_weight_broad 0.5 -> 1` | +0.01688 **QG** | +0.02019 **QG** | +0.01298 **QG** | +0.00438 | +0.00686 **QG** |
| `evidence_preliminary 0.5 -> 0.25` | +0.02339 **QG** | +0.02642 **QG** | +0.02397 **QG** | +0.00660 | +0.01231 **QG** |
| `species_exponent 0.5 -> 0.75` | +0.00367 **Q** | +0.00367 | +0.00211 | +0.00277 | -0.00059 |

For a question with several eligible classes, we used the first in sorted
order, following the existing bootstrap. For OnSIDES we used the RxNorm
ingredient. Grouping flips all changes in a group together, preserving
the weight of each question. Overlapping classes and shared neighbours
can still connect groups. The intervals and tests depend on those
assumptions.

### What changed

- **Curated evidence at 1.0** qualified under both methods. The grouped
  test retained the MeSH gain and both OnSIDES gains. Its EPC and PE
  gains no longer passed Holm. The effect stayed positive even after
  removing the most influential class in each key.
- **Broad target weight at 1.0** and **preliminary evidence at 0.25** also
  qualified under both methods. Each depended on the all-effects scope
  for label support. Neither had a detectable CNS gain. Requiring CNS
  support specifically would leave only the curated evidence setting.
- **Species exponent at 0.75** lost its only significant result, on MeSH,
  with grouping. Even the question estimate (+0.00367) was below the
  estimated resolution for small MeSH changes (0.00436). Treat its
  direction as descriptive. The resolution estimate uses the median
  spread of the five smaller changes and a normal approximation at 80%
  power, before correction.
- **Reducing replicated evidence to 0.75** had no significant effect.
  Removing one group could reverse the sign on MeSH, EPC and CNS.
  **Removing the opposed-pair penalty** harmed all five keys under
  both methods.

None of the 19 changes flagged by the question test reversed sign after
removing any one group. The omission check concerns direction only.
The grouped test is a sensitivity analysis, and the current rule does
not veto a candidate for a loss. This run has no conflicting case that
could settle how such a veto would work.

Several grouped p-values were near their Holm cutoffs. As a follow-up,
we repeated all 30 grouped tests with 100,000 sign flips, a different
seed and a separate Holm correction. All 30 significance decisions
held. For example, the grouped EPC and PE p-values for the curated
setting were 0.00482 and 0.00414 before correction. Neither passed
the corrected threshold.

**Next step.** Run the evidence separation in step 4 before choosing a
setting. Raising the weight of curated evidence is the only change here
with support from both label scopes. It may also reward information
shared between the ranking and the class keys. Measure how much each
source contributes, including what happens to the reachable questions.

## Reproducibility

The [baseline and all 30 comparisons](../analysis/answer_keys/runs/2026-12-30/baseline.json)
include the graph and rule hashes, source versions, grouped intervals and
the range of effects after omitting each group in turn. The
[regulator split](../analysis/answer_keys/runs/2026-12-30/reliability.json)
also gives the first-hit metrics on the original candidate lists.
The [analysis code](../analysis/answer_keys/README.md) records the seeds.
A second rebuild from cache reproduced every class, label and identity
table. The ordinary test matched the live `decide.mjs --json` run on all
30 comparisons, including the paired intervals, p-values, Holm decisions
and six candidate verdicts.
