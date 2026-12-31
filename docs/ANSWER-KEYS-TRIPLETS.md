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
  Molecules and individual edges can recur. The holdout applies to new
  preference questions on the existing catalogue.
- Start with mechanism descriptions from US product labels and published
  human transporter affinities. Specify the question before showing the
  candidates. Include activation versus blockade, partial agonism versus
  antagonism, receptor subtype and transporter preference, and incidental
  overlaps confined to KCNH2 or cytochrome P450 records on one side.
  Include actual family or complex-group overlaps and proteins shared in
  multiple species. Use these graph properties solely to identify challenges.
  Multiple species test the weighting of repeated evidence. Responses
  can differ across species.
- Aim for at least 50 distinct anchors. Seek up to two questions per
  anchor per topic, allowing extra strict structure conflicts. Prefer
  comparisons where the alternative is structurally closer. Preserve the
  step 5 strict definition (different nonempty scaffold at similarity
  ≤0.30 versus same nonempty scaffold at ≥0.40). Also report a separate
  fingerprint gap ≥0.10 without a scaffold requirement. This selection
  deliberately overrepresents difficult cases.
- For transporter questions compare the direction of at least threefold
  affinity preference between human SERT and NET for the parent. Use
  equilibrium binding alone. For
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
[Step 8](ANSWER-KEYS-RULE-V2.md#one-confirmation-for-the-selected-change)
requires gains in both the number correct and the mean across anchors.

## Frozen benchmark v1.0.0

**141 questions, 64 anchors, 71 distinct parents.** Both candidates in
every question share at least one visible target record with the anchor.
The [audit](../analysis/answer_keys/triplet_audit.mjs) found zero questions
previously evaluated as full versus zero by any of the five step 5 keys.
No ranking was graded against the triplets. Do not inspect individual
answers when choosing settings.

### What the benchmark covers

| Property compared | Questions | Anchors |
| --- | ---: | ---: |
| Mu opioid activation versus blockade | 26 | 13 |
| Muscarinic stimulation versus blockade | 20 | 10 |
| Beta adrenergic agonism versus blockade | 18 | 9 |
| Dopamine D2 partial agonism versus antagonism | 14 | 7 |
| GABA-A benzodiazepine site potentiation versus antagonism | 2 | 1 |
| Human SERT versus NET binding preference | 36 | 17 |
| Beta-1 preferential versus nonselective blockade by label | 12 | 6 |
| Documented high affinity for both 5-HT1B and 5-HT1D | 9 | 5 |
| Shared labeled action versus incidental overlap | 4 | 4 |

The following counts overlap the rows above and one another.

| Additional challenge | Questions | Anchors |
| --- | ---: | ---: |
| Same protein shared in multiple species on at least one side | 87 | 44 |
| Shared protein family or complex group on at least one side | 41 | 25 |
| Alternative at least 0.10 closer by fingerprint | 32 | 21 |
| Strict structure conflict | 7 | 3 |

**Only three anchors contribute to the strict conflict check.** Report
it separately. A change on those seven questions cannot settle whether
the ranking generally favours structure over mechanism. Family counts
include records that may be subsumed by individual proteins. A species
tag requires at least two distinct taxon IDs for the same folded protein
within one anchor–candidate intersection. Neither tag guarantees that a
change to the corresponding constant will reverse the order.

### Source and review record

The [protocol](#protocol-before-review) was recorded in commit
`0e1f2d1` after feasibility screening and before the two reviews.
Selection was purposive. Within each property, shortlist reachable
comparisons between a putative match and a contrasting action, remove
prior step 5 comparisons, and favour strict conflicts, different candidates
and a larger fingerprint advantage for the alternative. The four
incidental comparisons require overlap confined to KCNH2 or cytochrome
P450 records on the alternative side and at least one other target on the
preferred side. Incidental describes relevance to this question. It does
not imply that the interaction lacks biological importance.

- **Product labeling, 105 questions.** On December 30, 2026 we checked
  56 [openFDA structured product labels](https://open.fda.gov/apis/drug/label/).
  Each parent record identifies the SPL document and the section
  (`mechanism_of_action` or `clinical_pharmacology`). Append its `spl`
  value to the key's `spl_source` URL. A second retrieval by document ID
  matched all 56 products and passages. We used the ingredient-specific
  statement for timolol in a combination product and the remifentanil
  label's account of reversal to corroborate mu antagonism. Proposed
  mechanisms remain proposals. A label's focus on a subtype does not
  establish absence of binding elsewhere.
- **Quantitative binding, 36 questions.** The 17 pairs of human equilibrium
  dissociation constants come from [Iversen (2006), Table 2](https://bpspubs.onlinelibrary.wiley.com/doi/10.1038/sj.bjp.0706428).
  Each `kd_nM` array gives SERT then NET. Lower means tighter binding.
  Ten questions include reboxetine, for which the table draws on a
  different study and SERT radioligand. The categorical comparison reduces
  dependence on absolute values across assays. It cannot eliminate it.
- **Interpretation.** A [human beta-receptor binding study](https://pubmed.ncbi.nlm.nih.gov/15655528/)
  illustrates why the label description of selectivity and the measured
  ratio should be kept distinct. We checked this abstract and the
  [transporter study abstract](https://pubmed.ncbi.nlm.nih.gov/9537821/)
  through Europe PMC's `/webservices/rest/search` with `resultType=core`,
  using DOI 10.1038/sj.bjp.0706048 and the transporter study title on
  December 30. The numerical values came from the publisher's table.
  Literature lookup followed the paper-lookup guidance in
  [Kassis et al. (2026), Scientific Agent Skills](https://arxiv.org/abs/2609.00065).

We shuffled the questions and randomized candidate order, then reversed
the candidates for the second reviewer. Each reviewer received the
property, label excerpts with document IDs and the affinity table
extract. Both returned a choice and a reason for every item. After
normalizing order, the reviewers agreed on **141 of 141**, with zero
abstentions. The adjudicator checked the three source properties against
each choice. All were supported, with no exclusions or overrides. The
[review record](../analysis/answer_keys/runs/2026-12-30/triplet_reviews.json)
preserves each vote and reason in the order the reviewer saw. The
frozen key records both normalized votes and the adjudicated choice.
The action fields or affinity values give the basis for each decision.

The agreement is conditional on narrowly defined questions and shared
source packets. It does not measure independent clinical expert agreement.
Labels can reflect the same underlying literature as curated target
claims. The chosen studies may also contribute measurements to ChEMBL.
The independent element is the preference judgement made without ranking
scores. No claim of disjoint underlying publications is made.

### How to use it

See [validation and confirmation](../analysis/answer_keys/README.md#step-6-held-out-triplets).
The key is versioned in the repository. Holding it out depends on keeping
its contents out of tuning. The CLI requires an explicit confirmation and
accepts one setting. It cannot prevent repeated runs. Record the selected
change and its justification before confirmation, then archive that single
result. Rule v1.1.0 used the pairwise key alone.
Rule v2.0.0 requires both checks for the same selection.
