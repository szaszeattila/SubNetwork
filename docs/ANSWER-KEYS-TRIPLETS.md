# Which candidate acts more like the anchor?

[Roadmap step 6](ANSWER-KEYS-ROADMAP.md) · December 30, 2026

## Protocol before review

This is a held-out check on **ordering**. Given A, B and C, ask which
candidate resembles A on a specified pharmacological property. A judgement
on that property does not establish overall similarity, interchangeability
or a clinical effect. Keep the existing pairwise confirmation closed.
Neither the adoption rule nor the ranking changes in this step.

### Selection

- Use the October export and December rebuild from [step 5](ANSWER-KEYS-CONTROLS.md).
  Require three distinct parents. Both candidates must share a visible target
  record with A. Check set intersections without computing scores or ranks.
- Exclude every A with unordered alternatives {B, C} that any step 5
  key compared as full versus judged zero, including its unrestricted
  comparisons. Use its frozen OnSIDES answers. Exclude the worked questions
  from the [design proposal](ANSWER-KEYS-REDESIGN.md#34-expert-preference-triplets-in-place-of-growing-the-pairwise-key).
  Molecules and individual edges can recur. The holdout concerns new
  preference questions, not a new catalogue or unseen molecules.
- Start with mechanism descriptions from US product labels and published
  human transporter affinities. Specify the question before showing the
  candidates. Include activation versus blockade, partial agonism versus
  antagonism, receptor subtype and transporter preference, and incidental
  overlaps confined to KCNH2 or cytochrome P450 records on one side.
  Include actual family or complex-group overlaps and proteins shared in
  multiple species. Record these from the graph as challenges, never as
  evidence of the preferred action. Multiple species test the weighting
  of repeated evidence, not a claim that species respond identically.
- Aim for at least 50 distinct anchors. Seek up to two questions per
  anchor per topic, allowing extra strict structure conflicts. Prefer
  comparisons where the alternative is structurally closer. Preserve the
  step 5 strict definition (different nonempty scaffold at similarity
  ≤0.30 versus same nonempty scaffold at ≥0.40). Also report a separate
  fingerprint gap ≥0.10 without a scaffold requirement. These are
  deliberately difficult cases, not a random sample.
- For transporter questions compare the direction of at least threefold
  affinity preference between human SERT and NET for the parent. Use
  equilibrium binding, not clinical class, metabolites or dose. For
  beta-blocker selectivity use the label's beta-1 preferential versus
  nonselective description. Do not infer equal measured affinities from
  that description.

### Independent review and adjudication

Two fresh Codex sessions review the same source material separately with
reversed candidate order. Neither sees rankings, expected answers, graph
overlaps, structural measurements or the other review. Each can abstain.
Record both votes in a common orientation and report agreement over all
submissions before exclusions. These are independent sessions of the same
model family, as requested. Shared evidence and correlated model errors
limit what agreement can establish.

A third session checks source identity and the stated property for all three
parents, resolves disagreements with an explicit reason, and excludes
ambiguous or unsupported items. Retain exclusions in the audit trail.
Preserve source locators, evidence type and the property underlying each
choice. Freeze before any scoring. Do not use the key in a sweep.

### Confirmation only

After a single change has been selected independently, compare the two
raw numerical scores for each anchor in each setting. Correct requires
a strict win. Count ties separately as failures to establish the order.
Fail closed on missing candidates or nonfinite scores. Report correct
fractions, wrong-to-right and right-to-wrong changes, ties, and the mean
of anchor-level fractions. Break down the same readings by challenge.
The exact two-sided McNemar result on discordant items is descriptive.
Repeated anchors, molecules and related questions violate independence.
Even six flips all in one direction only give a nominal two-sided 0.03125.
This benchmark cannot establish equivalence from an unchanged result.
Step 8 determines how confirmation affects adoption.
