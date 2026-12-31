# How much do shared use and chemical structure explain?

December 30, 2026 · [Roadmap step 5](ANSWER-KEYS-ROADMAP.md#step-5-analysis-plan) · [Full results](../analysis/answer_keys/runs/2026-12-30/controls.json) · [Reproduce](../analysis/answer_keys/README.md#step-5-shared-use-and-structure)

**Keep the current weights for now.** All three proposed changes improve
retrieval of drugs with shared indications at least as much as they improve
both OnSIDES keys on the same questions. After matching on use and structure,
the current ranking still orders FDA Established Pharmacologic Class (EPC)
peers well. Its ability to order OnSIDES neighbours is much weaker.
The comparison cannot tell us how much of any gain is caused by shared use.

The most useful next test is a set of independently reviewed comparisons
where structural resemblance and mechanism disagree. In the hardest
MeSH comparison, the ranking preferred the pharmacological classmate
only about 24% of the time. There were too few comparisons with explicit
FDA mechanism annotations to settle that question.

## What survives matching?

For a given query, compare each reachable full-credit answer with each
reachable, judged zero-credit alternative. AUC is the fraction of comparisons
the answer wins by the viewer’s numerical score, with half a win for a tie.
Average within a query first, then give each query equal weight. An AUC
of 0.5 is chance ordering. This diagnostic looks at the whole list.
The adoption rule still uses graded nDCG@10.

**Joint matching** requires both candidates to share an indication with
the query, or both to have known indications disjoint from the query’s.
Their fingerprint similarities to the query must be within 0.05 of
each other. The unmatched column uses the same queries, requiring both
controls to be observed but allowing all eligible comparisons. The last
column uses a tighter tolerance of 0.025 and gives its own query count.

| Key | Queries | Unmatched | Joint AUC [95% CI] | Tighter (n) |
| --- | ---: | ---: | ---: | ---: |
| MeSH | 613 | 0.756 | 0.669 [0.635, 0.706] | 0.665 (600) |
| EPC | 320 | 0.911 | 0.844 [0.800, 0.889] | 0.845 (289) |
| PE | 507 | 0.750 | 0.647 [0.616, 0.678] | 0.646 (494) |
| OnSIDES CNS | 314 | 0.693 | 0.588 [0.557, 0.619] | 0.593 (302) |
| OnSIDES all | 447 | 0.716 | 0.602 [0.576, 0.628] | 0.607 (426) |

Matching reduces the OnSIDES CNS score from 0.693 to 0.588 and the
all-effects score from 0.716 to 0.602. EPC retains the clearest separation
at 0.845. The tighter tolerance gives a similar ordering. These drops
describe a harder set of comparisons and cannot be assigned solely to a
confounder. Coverage is selective, especially for MeSH, where 613 of the
978 originally scoreable queries remain.

### Each control separately

Parentheses give eligible queries. A query may contribute to several
columns. Shared and disjoint describe each candidate’s relation to the query.
The structure column matches similarity alone, regardless of indication.

| Key | Shared use | Disjoint use | Within use, pooled | Structure alone |
| --- | ---: | ---: | ---: | ---: |
| MeSH | 0.748 (563) | 0.699 (552) | 0.716 (659) | 0.702 (896) |
| EPC | 0.885 (366) | 0.893 (173) | 0.890 (402) | 0.863 (385) |
| PE | 0.752 (447) | 0.672 (437) | 0.694 (539) | 0.686 (576) |
| OnSIDES CNS | 0.720 (220) | 0.589 (242) | 0.633 (333) | 0.648 (330) |
| OnSIDES all | 0.729 (354) | 0.603 (312) | 0.665 (480) | 0.653 (474) |

The pooled score combines eligible comparisons within each query across
the shared and disjoint groups before averaging queries. It excludes
comparisons that cross the two groups. CNS covers nervous-system and
psychiatric effects. PE denotes Physiologic Effect.

The shared-use group can include candidates that match different uses of
a multi-use query. As an additional check, we required the same exact
MeSH indication across all three molecules in that group, retaining the
disjoint group and the 0.05 structure tolerance. Joint AUC became 0.578
for CNS and 0.592 for all effects. Neither conclusion depends on that
distinction.

## What did the three weight changes improve?

We repeated each [previously qualifying change](ANSWER-KEYS-BASELINE.md)
individually on the combined graph. Two additional binary controls score
the displayed ranking with nDCG@10. The use control gives full credit for
an exact shared phase-4 indication. The structure control gives full
credit for one of the five nearest structures in the catalogue, including
ties and requiring positive similarity. We select neighbours before
examining reachability. Unjudged entries still occupy their ranks.

| Control | Queries | nDCG@10 | Δ Curated | Δ Broad targets | Δ Preliminary |
| --- | ---: | ---: | ---: | ---: | ---: |
| Use | 922 | 0.3807 | +0.0124 | +0.0149 | +0.0243 |
| Structure | 1691 | 0.3279 | +0.0033 | +0.0075 | -0.0056 |

The proposed values are 1.0 for curated evidence, 1.0 for broad targets
and 0.25 for preliminary evidence. Compare control and key gains only
after restricting both to their common scoreable queries. Flag a setting
when a positive control gain meets or exceeds the positive key gain.
The table lists which controls raised a flag.

| Key | Curated | Broad targets | Preliminary |
| --- | ---: | ---: | ---: |
| MeSH | Use | — | Use |
| EPC | Use | — | — |
| PE | Use | Use | Use |
| OnSIDES CNS | Use | Use, Structure | Use |
| OnSIDES all | Use, Structure | Use, Structure | Use |

Shared use flagged 12 of 15 comparisons, including all six OnSIDES
comparisons. Structure flagged three. For instance, reducing the preliminary
evidence weight improved all-effects nDCG by 0.0127 on 485 shared queries while
use improved by 0.0210. That setting also *reduced* the overall structure
control by 0.0056. The two controls capture different aspects of the ranking.
A flag is descriptive. It neither vetoes a change nor establishes that
the score merely recovers use or structure.

### Changes after joint matching

These are paired changes in AUC with 95% intervals. Each row uses the
jointly matched comparisons from the first table. They cannot be
subtracted from the nDCG gains above.

| Key | Curated | Broad targets | Preliminary |
| --- | ---: | ---: | ---: |
| MeSH | +0.0051 [+0.0030, +0.0071] | +0.0073 [+0.0030, +0.0120] | +0.0134 [+0.0091, +0.0175] |
| EPC | +0.0222 [+0.0095, +0.0383] | +0.0068 [+0.0006, +0.0146] | +0.0214 [+0.0050, +0.0415] |
| PE | +0.0078 [+0.0038, +0.0134] | +0.0049 [+0.0001, +0.0110] | +0.0131 [+0.0067, +0.0205] |
| OnSIDES CNS | +0.0081 [+0.0007, +0.0175] | -0.0007 [-0.0098, +0.0068] | +0.0016 [-0.0085, +0.0110] |
| OnSIDES all | +0.0059 [-0.0004, +0.0136] | +0.0025 [-0.0005, +0.0060] | +0.0117 [+0.0036, +0.0218] |

All three changes retain positive point estimates on the class keys.
The label results are less consistent.

- Raising curated evidence gains 0.0081 on CNS. That falls to 0.0026
  at the tighter tolerance. The all-effects interval includes zero
  at the original tolerance.
- Raising broad target weight has little support from either label
  scope after matching. Both intervals include zero.
- Reducing preliminary evidence retains an all-effects gain of 0.0117
  (0.0084 at the tighter tolerance). The CNS change is close to zero.
  [Step 4](ANSWER-KEYS-EVIDENCE.md) also found that the all-effects
  gain shrank when curation was removed.

## When the cues disagree

In the **against structure** column the full-credit answer has a different
nonempty Murcko scaffold from the query and similarity at most 0.30.
The zero-credit alternative has the same nonempty scaffold and similarity
at least 0.40. **Against use** puts a disjoint-use answer against a
shared-use alternative. Each reverse column swaps which side carries
that cue. These are separate stress tests on different query sets.
Entries are the current ranking’s AUC and query count.

| Key | Against structure | Reverse | Against use | Reverse |
| --- | ---: | ---: | ---: | ---: |
| MeSH | 0.238 (100) | 0.929 (282) | 0.625 (495) | 0.810 (624) |
| EPC | 0.372 (20) | 0.970 (118) | 0.833 (162) | 0.928 (394) |
| PE | 0.181 (64) | 0.967 (156) | 0.586 (400) | 0.823 (486) |
| OnSIDES CNS | 0.251 (42) | 0.973 (47) | 0.464 (222) | 0.855 (225) |
| OnSIDES all | 0.163 (77) | 0.961 (81) | 0.459 (296) | 0.851 (361) |

The ranking often follows the closer structure when it conflicts with
the key. For both label scopes it also scores below 0.5 when shared use
favours the alternative. A class or label mismatch alone does not establish
a different pharmacological mechanism.

We therefore checked a stricter subset after the main comparison. The
EPC answer must also share an eligible FDA mechanism-of-action code with
the query. The other candidate must have an eligible mechanism code and
share none with the query. We used the EPC key’s existing exclusions.
Against structure, only **16 queries and 62 comparisons** remained.
AUC was 0.476 (95% interval 0.245–0.636). With agreement between structure
and mechanism it was 0.970 over 109 queries. The first estimate is
imprecise. This is a reason to design step 6 around these disagreements,
without using any of these evaluated comparisons as unseen confirmation.

## Data and checks

- The same October 16 export, December FDA rebuild and frozen OnSIDES
  answers as steps 1–4 reproduced all five nDCG baselines and the 15
  original setting changes exactly. No held-out confirmation was run.
- The [indication snapshot](../analysis/answer_keys/runs/2026-12-30/indications.json)
  uses ChEMBL 37’s 8,683 phase-4 records across all diseases, combining
  forms under their parent. It contains 4,175 distinct parent–MeSH pairs
  for 1,155 molecules. This reproduces the earlier review’s 41.2% and
  46.0% shared-use rates among label neighbours with known indications.
  Phase 4 is a database proxy for use. Exact MeSH codes can miss related
  indications, and this does not verify regulatory approval.
- RDKit 2026.09.3 parsed all 2,799 available parent SMILES. We used
  radius-2, 2,048-bit Morgan fingerprints without chirality and Tanimoto
  similarity. There were 2,595 nonempty scaffolds. Only 978 molecules
  had both a structure and a recorded use. Missing uses never count as
  disjoint, and absent scaffolds never count as equal.
- Binary comparisons exclude unjudged and half-credit candidates. The
  source and score checks used the original graded gains. An independent
  computation using RDKit’s native Tanimoto implementation reproduced the
  structure control. A separate calculation reproduced the use control.
- Intervals resample whole classes or RxNorm ingredients 10,000 times
  with a fixed seed, following step 3. The standalone controls resample
  queries. Classes can overlap and the same candidate may occur in many
  lists. The intervals are descriptive and unadjusted for multiple tests.
  The controls are diagnostic only and remain outside the Holm family.
