# What each source contributes to the ranking

December 30, 2026 · [Roadmap step 4](ANSWER-KEYS-ROADMAP.md) · [Five-key baseline](ANSWER-KEYS-BASELINE.md) · [Results and reachable molecules](../analysis/answer_keys/runs/2026-12-30/evidence.json)

**Keep both evidence sources.** Measurements reach more molecules
than curation alone.
Curation adds correct neighbours that measurements miss and improves
the order of shared candidates on several keys. Curation alone has the
highest scores on its own lists, but its lists are short. When every
ranking must order the same candidates, the combined ranking has the
highest mean on four keys. The exception is Physiologic Effect (PE),
where the interval for the difference includes zero.

The gains from reducing preliminary evidence and increasing broad target
weight both shrink without curation. This makes it harder to argue that
the changes improve how the ranking interprets measurements on their
own. We left the scoring constants, adoption rule and held-out confirmation
unchanged. [Step 5](ANSWER-KEYS-ROADMAP.md) should check shared indication
and chemical structure before a weight is chosen.

## What changed in each run

Each run loaded the same October 16 export into a fresh instance of the
viewer. The keys used the same MeSH memberships, December FDA rebuild and
frozen OnSIDES answers as [steps 1–3](ANSWER-KEYS-BASELINE.md). The
combined run reproduced all five baseline grades and all 15 changes
for the three settings below, down to the unrounded values.

| Ranking | Claims | Molecules with claims | Target records | Molecules with a direction |
| --- | ---: | ---: | ---: | ---: |
| Combined | 30,421 | 2,353 | 3,089 | 1,632 |
| Measurements | 27,770 | 1,955 | 2,900 | 0 |
| Curation | 2,651 | 1,469 | 622 | 1,467 |

The measurements run kept 21,037 binding and 6,733 functional claims.
It excluded ChEMBL curated claims and the entire GtoPdb file, including
its separate 2,414 direction rows. The curation run kept 1,895 ChEMBL
curated claims and 756 GtoPdb claims. The viewer used GtoPdb directions
only where a claim remained for the same molecule and target. In every
run, the viewer recomputed target prevalence, each molecule’s protein
breadth and the direction index from the remaining evidence.

This measures how much the ranking depends on each source. Removing
curation also removes the opposition penalty and changes which targets
are common. We cannot attribute a difference to curator agreement alone.
The catalogue, target identities and protein groupings remain fixed.

## Which questions can still be answered?

A query is scoreable if its list contains at least one full-credit
neighbour anywhere. **Both** means each source alone finds a full match,
possibly a different one. **Combined only** means the two molecules
need evidence from different sources to share a target. **Neither**
means even the combined list has no full match. Each row partitions
the labelled queries. The [JSON](../analysis/answer_keys/runs/2026-12-30/evidence.json)
lists their ChEMBL identifiers under each key’s `reach` field.

| Key | Labelled | Both | Measured only | Curated only | Combined only | Neither |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| MeSH | 1183 | 592 | 302 | 83 | 1 | 205 |
| EPC | 502 | 381 | 49 | 39 | 0 | 33 |
| PE | 717 | 439 | 122 | 48 | 3 | 105 |
| OnSIDES CNS | 413 | 179 | 144 | 26 | 1 | 63 |
| OnSIDES all | 617 | 294 | 183 | 37 | 0 | 103 |

For example, of the 350 scoreable nervous-system and psychiatric
(OnSIDES CNS) questions, 144 would lose every correct neighbour with
curation alone. Another 26 would lose every correct neighbour with
measurements alone. One requires the combination.

## What happens to graded nDCG@10?

### Each ranking on its own lists

Parentheses give the number of scoreable questions. The ideal order
uses each query’s reachable candidates. Unjudged molecules still occupy
ranks and the existing half-credit rules apply.

| Key | Combined | Measured | Curated |
| --- | ---: | ---: | ---: |
| MeSH | 0.3866 (978) | 0.3264 (894) | 0.7205 (675) |
| EPC | 0.4709 (469) | 0.4172 (430) | 0.7090 (420) |
| PE | 0.3429 (612) | 0.2928 (561) | 0.6740 (487) |
| OnSIDES CNS | 0.1831 (350) | 0.1451 (323) | 0.4254 (205) |
| OnSIDES all | 0.2317 (514) | 0.1939 (477) | 0.5398 (331) |

The median curated list across scoreable MeSH questions contained
15 candidates, compared with 416.5 in the combined run. For OnSIDES
CNS the corresponding medians were 30 and 525. Both the questions
and the difficulty of ordering their candidates have changed.

### Same questions, original candidate lists

Take only queries scoreable in all three runs. Curation still leads
on its short lists. Each Δ interval in both tables is for the
single-source score minus the combined score, paired by query.

| Key | n | Combined | Measured | Curated | Measured Δ CI | Curated Δ CI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| MeSH | 592 | 0.4440 | 0.3911 | 0.7231 | [-0.0676, -0.0395] | [+0.2408, +0.3198] |
| EPC | 381 | 0.5029 | 0.4462 | 0.7132 | [-0.0908, -0.0298] | [+0.1549, +0.2657] |
| PE | 439 | 0.3958 | 0.3403 | 0.6832 | [-0.0794, -0.0340] | [+0.2349, +0.3380] |
| OnSIDES CNS | 179 | 0.2717 | 0.2314 | 0.4225 | [-0.0621, -0.0202] | [+0.1096, +0.1927] |
| OnSIDES all | 294 | 0.3195 | 0.2830 | 0.5362 | [-0.0506, -0.0232] | [+0.1843, +0.2505] |

### Same questions and identical candidate lists

For each query we intersected the three complete candidate lists,
preserving each ranking’s order, then applied the cutoff at ten.
We required at least one shared full-credit answer and one candidate
earning less than full credit. This excludes trivial lists where every
ordering scores 1. For MeSH that left 457 questions out of 592. Of the
others, 122 had only full-credit candidates in common and 13 lacked a
shared full-credit answer.

| Key | n | Combined | Measured | Curated | Measured Δ CI | Curated Δ CI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| MeSH | 457 | 0.7317 | 0.6722 | 0.7239 | [-0.0859, -0.0359] | [-0.0346, +0.0218] |
| EPC | 335 | 0.7467 | 0.7040 | 0.7327 | [-0.0703, -0.0170] | [-0.0483, +0.0210] |
| PE | 354 | 0.6645 | 0.6311 | 0.6858 | [-0.0526, -0.0147] | [-0.0159, +0.0637] |
| OnSIDES CNS | 166 | 0.5414 | 0.5172 | 0.4656 | [-0.0441, -0.0041] | [-0.1114, -0.0399] |
| OnSIDES all | 259 | 0.5872 | 0.5747 | 0.5567 | [-0.0271, +0.0023] | [-0.0592, -0.0026] |

On these matched lists the combined ranking leads measurements on all
five means. Four of the five intervals exclude zero. The combined
ranking also leads curation on both OnSIDES scopes. The three class
comparisons against curation span zero. These results concern candidates
both sources can reach. They give no credit for reaching additional
candidates.

All intervals in this report are paired 95% percentile intervals from
10,000 seeded bootstrap samples of whole groups. The unit is the first
eligible class in sorted order or the RxNorm ingredient for OnSIDES.
Classes can overlap and ingredients share neighbours. The intervals are
descriptive, without a multiple-comparison correction.

## Do the three previously qualifying changes still help?

The table gives each change in nDCG@10 against current weights within
the specified evidence source. Question sets remain fixed within each
comparison. The combined rows repeat the earlier screening results.

| Setting and evidence | MeSH | EPC | PE | CNS | All effects |
| --- | ---: | ---: | ---: | ---: | ---: |
| evidence_curated = 1 (combined) | +0.0110 | +0.0151 | +0.0114 | +0.0088 | +0.0069 |
| target_weight_broad = 1 (combined) | +0.0169 | +0.0202 | +0.0130 | +0.0044 | +0.0069 |
| target_weight_broad = 1 (measured) | +0.0108 | +0.0062 | +0.0070 | +0.0008 | +0.0008 |
| target_weight_broad = 1 (curated) | +0.0033 | +0.0054 | +0.0054 | +0.0096 | +0.0054 |
| evidence_preliminary = 0.25 (combined) | +0.0234 | +0.0264 | +0.0240 | +0.0066 | +0.0123 |
| evidence_preliminary = 0.25 (measured) | +0.0056 | -0.0010 | +0.0083 | +0.0021 | +0.0024 |

To isolate the role of curation from the loss of questions, we also
compared the changes on exactly the queries measurements could answer.
The examples below use those paired results, so the combined estimates
can differ from the table.

- **Broad target weight, 0.5 to 1.0.** On MeSH, the gain fell from
  +0.0183 to +0.0108. On OnSIDES all effects, it fell from +0.0063
  to +0.0008. The paired difference on all effects was −0.0055
  (95% interval −0.0101 to −0.0012). The measurements-only intervals
  for both label scopes include zero. In the viewer, setting this weight
  to 1 also changes when a family is suppressed by its components.
- **Preliminary evidence, 0.5 to 0.25.** On FDA Established Pharmacologic
  Classes (EPC), the gain fell from +0.0253 to −0.0010. On all effects,
  it fell from +0.0120 to +0.0024. The paired difference on all effects
  was −0.0095 (−0.0158 to −0.0033). All five measurements-only intervals
  for this setting include zero. Curation alone has no preliminary claims.
- **Curated evidence, 0.75 to 1.0.** The change acts only on curated
  claims without replicated support. Measurements alone have no such
  claims. Curation alone gives every scored target the same evidence
  multiplier, so raising it uniformly cannot test the trade-off. The
  combined gains on both label scopes remain relevant, but this split
  cannot independently validate the proposed weight.

[Reproduce the run](../analysis/answer_keys/README.md#step-4-separate-evidence-sources)
or [grade one key at a time](../analysis/similarity_harness/README.md).
