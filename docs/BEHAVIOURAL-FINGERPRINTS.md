# Do better motion fingerprints recover the same neighbours?

December 31, 2026 · [Chemical matching](ANSWER-KEYS-BEHAVIOUR.md#matching-tested-forms-to-parents)

## Comparison plan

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
