# Do better motion fingerprints recover the same neighbours?

December 31, 2026 · [Chemical matching](ANSWER-KEYS-BEHAVIOUR.md#matching-tested-forms-to-parents)

**Take the log-transformed, vehicle-adjusted Pearson fingerprint forward
for an independent check.** It increased mean neighbour overlap in 112
of 124 complete splits and increased the number of parents keeping at
least three of five neighbours in all 124. But the median number keeping
**no** neighbours also rose, from 61 to 72. The gains concentrate in
part of the screen. Keep the behavioural pilot deferred.

[Comparison results](../analysis/answer_keys/runs/2026-12-31/fingerprints.json) · [Published model diagnostic](../analysis/answer_keys/runs/2026-12-31/deepfish.json) · [Reproduce](../analysis/answer_keys/README.md#behavioural-fingerprints)

## What improved?

The baseline compares the shape of two movement traces. Large bursts
can dominate that comparison. We took the natural logarithm of one plus
the mean motion in each time bin, which reduces the influence of large
bursts. Then we subtracted the average transformed trace of controls
exposed to the same solvent in the same run. This estimates movement
relative to the response expected without the drug. Finally, we averaged
the adjusted wells for each structure within each half and compared those
profiles with Pearson correlation.

All methods below use the same 152 parents and 1,230 wells. Each of the
ten groups of runs goes entirely into one half. Of the 126 distinct
five-against-five partitions, two lack a well in one half for one or
two parents. The table gives medians over the 124 complete partitions.
The last column counts strict improvements over baseline in mean overlap.

| Fingerprint | Shared out of five | Parents keeping ≥3 | Keeping none | Repeated and reachable¹ | Splits won |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original Pearson | 0.941 | 14 | 61 | 69 | — |
| Subtract vehicle, Pearson | 0.875 | 16 | 78 | 65.5 | 28 |
| **Log, subtract vehicle, Pearson** | **1.053** | **24** | **72** | **70** | **112** |
| Log, subtract vehicle, Euclidean | 0.964 | 15 | 63 | 66.5 | 67 |
| Overall activity alone | 0.470 | 6 | 104 | 37 | 0 |
| Three compact networks | 0.836 | 12 | 69 | 60 | 17 |

¹ Number of parents with at least one neighbour selected by both halves
that also shares a visible target. Target overlap was checked only after
the behavioural lists were fixed. The graph's ranking was never computed.

The same comparison on the two original splits shows the trade-off.

| Run groups in first half | Method | Shared out of five | Keeping ≥3 | Keeping none | Repeated and reachable | Self first, forward / reverse |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1–5 | Original | 0.954 | 13 | 57 | 72 | 31 / 15 |
| 1–5 | Log plus vehicle | 1.007 | 24 | 79 | 67 | 17 / 34 |
| Odd | Original | 0.882 | 18 | 77 | 60 | 33 / 22 |
| Odd | Log plus vehicle | 1.145 | 26 | 67 | 73 | 29 / 29 |

The adjusted method meets the [comparison plan](#comparison-plan) for
further research. It improved reach in only 67 complete splits and lost
five reachable questions in the first original split. The two incomplete
partitions, reported separately in the results, also improved mean overlap
and lost four reachable questions each. A drug can match itself across
halves yet have unreliable neighbours. We therefore kept self-retrieval
separate from the five-neighbour decision.

## What the controls tell us

We shuffled treatment wells within run and solvent 100 times per original
split. Twenty-eight wells had no alternative slot. Keeping run and solvent
fixed preserves shared controls and some experimental dependencies. For
log plus vehicle, the middle 90% of shuffled mean overlaps were 0.125–0.277
and 0.112–0.250, well below the observed 1.007 and 1.145. The original
method also beat its shuffle ranges (0.197–0.553 and 0.204–0.575).

The activity-only check collapses each adjusted profile to its time mean.
Using the full time course improved on that check. This cannot rule out
sedation or arousal as drivers of similarity. Correlation also discards
some information about the size of a response. The partitions reuse
wells, so counts of wins and percentile ranges describe sensitivity to
the split. They do not measure uncertainty across experiments.

## What the learned fingerprints tell us

### A model with separate training compounds

We trained on 3,652 wells from 447 other tested structures, withholding
the 152 evaluation structures and a further 48. We blocked other forms
of each evaluation parent and shared fragment connectivity, ignoring
stereochemistry for exclusion only. We considered each largest fragment
and all fragments with at least six heavy atoms. Compound matching for
evaluation still requires the full verified key. Training and evaluation
share a screen and can share runs. This checks transfer to other compounds
within this experiment.

Each seed used the same 13,650 same-structure pairs from different runs
per epoch and as many randomly selected different-structure pairs from
different runs. Inputs were log bin means standardised using training
wells alone. A shared network (810 → 256 → 64 → 10) used batch
normalisation and ReLU after each hidden layer. We trained for 25 epochs
with Adam, learning rate 0.0005, weight decay 0.000001, up to 128 pairs
per batch and a contrastive margin of 0.5. At evaluation we embedded
each half's average input. The ensemble averaged squared distances
across seeds 11, 29 and 47. Their individual median overlaps were 0.743,
0.776 and 0.730. None justified replacing the baseline.

### The released DeepFish model

We ran the [UCSF checkpoint and pair files](https://zenodo.org/records/10652682)
with the [published Twin-NN architecture and preprocessing](https://github.com/keiserlab/deepfish/tree/501aa8737b100387e1211b167545efdd8ee7293d)
described by [Gendelev et al.](https://doi.org/10.1038/s41467-024-54375-y).
The model takes 20,250 values per trace and returns ten coordinates.
Across the two original splits it recovered **1.309 and 1.480** neighbours
on average. Respectively, 35 and 38 parents kept at least three, 76 and
82 had a repeated reachable neighbour, and self ranked first for 57 / 47
and 60 / 54 parents.

**We cannot verify training separation for that checkpoint.** Following
the released loader's zero-based indexing and zero-for-same label,
1,302 of 7,305 same-labelled training pairs and 305 of 1,807 such test
pairs point to different full keys or controls in the deposited CSV.
The training indices touch 86 of our 152 compounds and the test indices
touch 49, with 21 in both. This could reflect a row-order or file-version
difference. It does not establish which wells the authors actually used.
We report these scores separately and used neither the checkpoint nor its
pairs to fit our own models.

## Decision

Keep the original fingerprint as the reference. Compare the specified
log-plus-vehicle Pearson method with it on separate measurements, checking
both the fraction keeping three neighbours and the fraction losing all
five. The current experiment supplies no independent confirmation and
changes neither the ranking nor [rule v2.0.0](ANSWER-KEYS-RULE-V2.md).

## Comparison plan

Recorded in `c3a5aee` before comparing fingerprints.

Keep the 152 verified parents, their 1,230 wells and both original run
splits. Decide how to compare fingerprints before computing the new
results. This is exploratory work on a reused screen. No ranking scores,
class labels, pairwise judgements or triplets inform a fingerprint.

For each structure, average its wells separately on each side of the split.
Compare five neighbours with boundary ties, excluding self. Report the
average number repeated, how many queries retain at least three, how many
have a repeated neighbour sharing a visible target, and how often a query
retrieves itself first across halves, in both directions. The last test
admits self and measures identification, a different task.

Use the original 810 bins of 125 frames each for the following comparisons.

- Reproduce the original Pearson correlations.
- Subtract the mean of same-run controls matching the library solvent
  (DMSO or water) from each well, then use Pearson correlation.
- Transform bin means with log(1 + motion) before subtracting the corresponding
  transformed controls. Compare both Pearson correlation and Euclidean distance.
- As a check for general stimulation or suppression, use only the average
  log difference across time and compare absolute differences.
- Train a compact contrastive network on other compounds' log bin means.
  Use only replicate identities derived from the tested structures.
  Exclude the evaluation structures, their recorded forms and other
  structures sharing a principal fragment's connectivity with them.
  Train three fixed seeds and average squared distances. Report each
  seed separately as a sensitivity check.

Summarise all 126 complementary five-group splits for these methods.
The two original partitions stay visible. To check effects of plate
layout and solvent, permute evaluation wells within run and solvent
100 times on each original split. Keep the controls and fitted models
fixed. These are descriptive checks, not independent experiments.

Also evaluate the released [DeepFish Twin-NN](https://github.com/keiserlab/deepfish/tree/501aa8737b100387e1211b167545efdd8ee7293d)
on the two original partitions, following its every-fifth-frame sampling,
global min-max scaling, average input trace and Euclidean embedding distance.
Treat this as a diagnostic only. The published pair indices cannot
establish a clean training exclusion for this population.

A promising replacement should improve mean overlap and the count
retaining at least three on both original splits, also improve typical
overlap across partitions and outperform the activity-only check. Check
whether any improvement costs reachable answers. A gain here can justify
testing a method on another screen. It cannot validate a pharmacological
answer key on its own.
