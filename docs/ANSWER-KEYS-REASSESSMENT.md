# What PE and OnSIDES change in the decision

December 31, 2026 · [Step 7 plan](ANSWER-KEYS-ROADMAP.md#step-7-analysis-plan) · [Results](../analysis/answer_keys/runs/2026-12-31/reassessment.json) · [Reproduce](../analysis/answer_keys/README.md#step-7-pe-and-label-support)

**Removing FDA Physiologic Effect (PE) or making OnSIDES support optional
changed zero of six screening decisions.** This held under both test units,
including when we made both changes together. The choice of label scope
mattered more. Requiring a nervous-system and psychiatric (CNS) gain would
remove two of the three qualifying settings.

**Label support was sensitive to coverage.** Three all-effects gains were
positive on both US and non-US labels, but none passed the corrected test
on both sources. Even the original pooled answers produced no qualifying
setting on the smaller, matched question sets.

For step 8, we recommend reporting PE separately and treating both OnSIDES
scopes as diagnostics. If label support becomes optional, retain an
independent check on pharmacological action before adoption. The current
rule remains [v1.1.0](../analysis/answer_keys/adoption_rule.json). No setting
was selected or changed. The pairwise and triplet benchmarks remain unscored
in this analysis.

## Which settings would qualify?

We replayed the [December baseline](ANSWER-KEYS-BASELINE.md) on the October
16 export of 3,291 entries. Screening requires positive changes in graded
nDCG@10 from two distinct sources after Holm correction at 5%. MeSH is one
source. FDA Established Pharmacologic Class (EPC) and PE together are one.
Both OnSIDES scopes together are one. Under v1.1.0 one source must read no
curation, which only OnSIDES satisfies.

The three changes abbreviated below are **curated** evidence from 0.75 to 1,
**broad** target weight from 0.5 to 1 and **preliminary** evidence from 0.5
to 0.25. Each is tested separately. No scenario qualified the other three
changes to the opposed-pair factor, replicated evidence or species exponent.

| Evidence required | Tests after refitting Holm | By question, either correction | Grouped, original Holm | Grouped, refitted Holm |
| --- | ---: | --- | --- | --- |
| Current, either label scope and a class key | 30 | All three | All three | All three |
| Remove PE | 24 | All three | All three | All three |
| Labels optional, any two sources | 30 | All three | All three | All three |
| Labels optional and remove PE | 24 | All three | All three | All three |
| MeSH and either FDA key, no labels | 18 | All three | Broad, preliminary | All three |
| MeSH and EPC only | 12 | All three | Broad, preliminary | All three |
| CNS and a class key | 24 | Curated | Curated | Curated |
| All effects and a class key | 24 | All three | All three | All three |
| Both scopes and a class key | 30 | Curated | Curated | Curated |

**Optional labels can still contribute.** With the original grouped
decisions, curated evidence gained on MeSH and both label scopes. Neither
FDA gain passed. Removing label evidence entirely leaves only MeSH for
that setting. Correcting across the smaller class-only family brings EPC
back above the significance threshold and restores qualification. The
observed change in the ranking is identical throughout.

We first kept the original 30 Holm decisions fixed, then corrected again
over six settings and every retained key. Each test used 10,000 seeded
two-sided sign flips by molecule question or by whole group (first eligible
class or RxNorm ingredient). Using the baseline's second seed and 100,000
grouped draws preserved every qualification in the table. Individual
detections were less stable. For instance, after removing PE the grouped
EPC gain for curated evidence passed with 10,000 draws and missed with
100,000. None of these scenarios changes how v1.1.0 treats losses.

### What PE adds

Of 612 scoreable PE questions, **193 were outside EPC, 53 outside both
EPC and MeSH, and 27 outside all four other keys**. A question here means
a query molecule with a reachable full-credit answer. Even on shared
queries the keys can reward different neighbours. PE and EPC detected
gains for the same settings and losses for the same settings under each
original test unit. PE supplied no unique FDA support in this sweep.

[Matching on shared use and structure](ANSWER-KEYS-CONTROLS.md) left a
PE ordering AUC of 0.647 on 507 queries, compared with 0.844 on 320 for
EPC. All three PE gains raised a shared-use flag. The populations differ,
so the AUC comparison alone cannot rank the keys' quality. PE's extra
coverage makes it useful to report, especially for changes that might
harm retrieval of shared effects.

## Do label gains repeat across sources?

The [regulator comparison](ANSWER-KEYS-BASELINE.md#2-frozen-label-neighbours-and-regulator-agreement)
found only 14.1% overlap between US and non-US full-credit neighbours for
CNS and 17.0% for all effects. Here we ask whether they agree on **changes**
to the ranking. We rebuilt US and pooled UK, EU and Japanese answers with
the same eligibility rules and refitted the effect weights separately on
the common ingredient set. The third reading uses the original frozen
pooled neighbours, including those outside that set.

| Scope | Eligible ingredients on both sides | Pooled questions | US questions | Non-US questions | Matched questions | Matched ingredients |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| CNS | 152 | 350 | 134 | 134 | 117 | 110 |
| All effects | 379 | 514 | 336 | 333 | 299 | 287 |

Within each scope we required a reachable full-credit answer under all
three readings. Each grades the complete displayed list, keeping half
credit and unjudged entries in place. Each uses its own reachable ideal
order. Multiple forms can contribute separate molecule questions. We
resampled ingredients together for the paired 95% intervals below.

| Scope and change | Original pooled Δ | Matched pooled Δ | Matched US Δ | Matched non-US Δ | US minus non-US Δ [95% interval] |
| --- | ---: | ---: | ---: | ---: | ---: |
| CNS, curated | +0.0088 | +0.0105 | −0.0004 | +0.0020 | −0.0024 [−0.0088, +0.0038] |
| CNS, broad | +0.0044 | −0.0002 | −0.0027 | +0.0026 | −0.0053 [−0.0152, +0.0032] |
| CNS, preliminary | +0.0066 | −0.0023 | +0.0005 | +0.0086 | −0.0081 [−0.0195, +0.0028] |
| All, curated | +0.0069 | +0.0074 | +0.0062 | +0.0009 | +0.0052 [+0.0006, +0.0102] |
| All, broad | +0.0069 | +0.0058 | +0.0006 | +0.0002 | +0.0004 [−0.0040, +0.0049] |
| All, preliminary | +0.0123 | +0.0132 | +0.0086 | +0.0041 | +0.0045 [−0.0034, +0.0124] |

- **Direction.** Across all six settings the sources agreed on the sign
  for three of six CNS changes and six of six all-effects changes. Of
  the four previously detected label gains, three were positive on both
  sides. The exception was curated evidence on CNS.
- **Detection.** Zero of those four gains passed Holm on both sources.
  The all-effects gain for curated evidence was larger on US labels.
  Its paired difference interval excludes zero, but these bootstrap
  intervals are descriptive and unadjusted for multiple comparisons.
- **Qualification.** No setting qualified under either test unit with
  matched US, matched non-US or matched pooled labels. Each reading
  replaces both label columns alongside the original three class keys
  and gets its own correction over 30 tests. The class p-values stay
  fixed, though their Holm decisions can move. A second grouped run with
  100,000 sign flips also found no qualifying setting in any reading.

Only a third of the original CNS questions and 58% of the all-effects
questions remained. Restricting the pooled key alone can change the
effect estimate and reduce precision. Splitting labels also changes the
available neighbours and the frequencies used to weight effects. These
checks cannot distinguish all those causes, establish that a gain is
absent, or turn two analyses of overlapping data into independent confirmation.

## What to carry into step 8

Keep both label readings visible alongside the shared-use and structure
controls. [Step 5](ANSWER-KEYS-CONTROLS.md) flagged shared use in all six
label comparisons for the three qualifying changes. A mandatory gain in
either scope gives the broader scope considerable influence, while a
CNS-only requirement would rely on the smaller, less repeatable reading.

If the next rule uses MeSH and EPC to screen candidates, both can reward
curated information. Require separate confirmation on a single independently
selected setting. Preserve the existing one-time pairwise checks for
negatives, opposites and ordering. Specify how the [held-out triplets](ANSWER-KEYS-TRIPLETS.md)
test ordering before opening them. The questions are held out, although
their molecules and evidence sources can overlap with the other keys.
Failure to detect harm cannot establish equivalence. Freeze those criteria
before testing new settings. This six-setting replay cannot validate a
replacement rule.
