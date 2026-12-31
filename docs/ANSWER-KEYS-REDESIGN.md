# Which answer keys this project should have, starting over

Written 2026-11-16 against the build of 2026-10-16 (3,291 entries).
**Update, 2026-12-29.** [Rule v1.1.0](SIMILARITY-HARNESS.md#20-graded-ndcg10-and-five-adoption-keys-2026-12-29)
adopts graded nDCG@10 and removes both ATC keys from the decision. PE stays.
The rest remains a proposal. No scoring constant or page behaviour changed.

**Update, 2026-12-31.** [Rule v2.0.0](ANSWER-KEYS-RULE-V2.md)
screens on MeSH and EPC, reports PE and both label scopes separately,
and treats the controls as flags. It requires pairwise and triplet
confirmation on one selection. The [step 9 assessment](ANSWER-KEYS-BEHAVIOUR.md)
found usable zebrafish profiles but too few repeatable, reachable
neighbours to proceed with the pilot proposed in §3.3.

The original proposal follows. It asks the question the user put on 2026-11-16:
setting aside what is already built, what would be the best keys for grading
changes to the similarity score, even if that means dropping some keys or
reading sources the pipeline does not read now?

[ANSWER-KEYS-REVIEW.md](ANSWER-KEYS-REVIEW.md) measured the keys as built and
proposed improving them one at a time (§7). This document asks a different
question: which set of keys the score's goal calls for. It reuses the
review's measurements and adds one (§4).

In short:

- **Each key mixes three things: mechanism, use and structure.** The goal
  ("which molecules may act in similar ways in the brain") is about
  mechanism. Every class key also groups drugs by use: 95% of repaired-ATC
  classmate pairs share an approved indication. Most ATC classes are also
  structure groups. The class keys read the same curation the score does,
  and the label key rides on indication. Adding more keys of these kinds
  raises the count of agreeing judges without adding independent evidence.
- **So design the set around construct validity, not around the number of
  judges.** The multitrait–multimethod idea (Campbell & Fiske 1959) works
  here. *Convergent* keys measure mechanism by different methods: curated
  classes, clinical effects, measured behaviour. *Discriminant* keys measure
  the confounds, use and structure. A change is good when it moves the
  convergent keys and not merely the discriminant ones. The discriminant
  keys work as negative controls (Lipsitch et al. 2010).
- **Recommended set, five roles** (§3):
  1. *curated mechanism*: FDA's classes and MeSH actions, graded with the
     score's curated claims held out wherever the change under test allows;
  2. *clinical effect*: the label key, graded **within indication strata**
     rather than with indications removed, which needs no MeSH-to-MedDRA
     bridge;
  3. *measured behaviour, free of curation and indication*: larval zebrafish
     behavioural profiles (Rihel et al. 2010; Kokel et al. 2010; Bruni et al.
     2016), as a pilot, if per-compound profiles can be obtained;
  4. *expert preference triplets* ("is B or C more like A?"), sourced, with
     two drafters, in place of growing the pairwise key in its current form;
  5. *discriminant controls*: structural similarity and shared indication,
     reported beside every change and never maximised.
- **Change the per-question metric before adding any data** (§4, measured).
  The rule grades by first-hit reciprocal rank, which reads one classmate per
  question. On the same questions, average precision or nDCG@10 detect about
  twice as many sweep cells after Holm (19–21 of 42, against 9). Under
  nDCG@10, both label readings detect the curated-only gain. So the rule's
  verdicts depend on the metric, which must therefore be chosen on argument
  and fixed before it is used. Recommended: nDCG@k, with k argued from how
  far a reader scans the page's list (the harness already reports k = 10).
- **Drop from the decision rule:** both ATC keys (keep the headline for
  continuity and the floor test; the repaired key becomes the use control),
  PE (coarse, same curator as EPC), and the indication-removal bridge in
  [LABEL-KEY-V2-SCOPE.md](LABEL-KEY-V2-SCOPE.md) §3, which stratification
  replaces.
- **What no key will do.** Nothing here resolves a change of 0.004 MRR. The
  keys can arbitrate structural changes to the score (D15, affinity relative
  to exposure, a null-model normalisation, the opposites list). They cannot
  arbitrate the third decimal of a weight. The review's §6 and §7 say the
  same, and this design does not change it.

---

## 1. What the goal asks a key to measure

CLAUDE.md's goal: *see which molecules may act in similar ways in the
brain, by drawing what they act on and how well each of those claims is
evidenced.* The score's claim is narrower: shared targets, weighted by
evidence, discounted by prevalence, normalised by breadth. A key grades the
score against the goal, so it must measure **acting alike**. Two drugs act
alike when they have the same molecular mechanism, or when they produce the
same effects.

Three other things look like acting alike and are not:

| looks like it | why it is not | where it enters the keys now |
| --- | --- | --- |
| **same use** (indication) | drugs of unlike mechanism treat one disease (an SSRI and an antipsychotic both in depression); and drugs for one disease share its symptoms on their labels | ATC repaired (95.1% of classmate pairs share an approved indication), EPC (75.3%), the label key (41.2% against 7.6% at random) — ANSWER-KEYS-REVIEW §3.4 |
| **same structure** | similar molecules often share targets, but not always, and the score should find shared action, not shared scaffolds | 42 of ATC's 64 level-4 classes are structure groups (SIMILARITY-LITERATURE §3.5) |
| **same curation** | a class key that restates ChEMBL's mechanism table agrees with the score because both read it, not because the score found anything | 39 of 110 ATC top-1 hits rest on a curated mechanism on both sides (SIMILARITY-LITERATURE §3.4) |

Each key now in the rule is a mixture:

| key | mechanism | use | structure | reads curation the score reads |
| --- | --- | --- | --- | --- |
| ATC headline | some (16 of 64 classes) | yes | mostly (42 of 64) | partly |
| ATC repaired | some | yes, 95% | mostly | partly |
| MeSH actions | mostly | some | little | often |
| FDA EPC | mostly | yes, 75% | little | restates mechanism |
| FDA PE | effect, coarse | some | little | little |
| label key | effect | yes, 41% | no | no |
| pairwise v1 | mechanism, by design | negatives chosen by use | no | the mechanisms labels state |

The adoption rule (v1.0.0) asks for detection under two provenances, one
reading no curation. That handles the curation column. It does nothing about
the use column, and every key in the rule carries use. A change that makes
same-indication drugs rank higher passes the rule under every key, whether
or not it brings same-mechanism drugs closer.

---

## 2. Principles, and where each comes from

| principle | what it asks here | from |
| --- | --- | --- |
| **Convergent and discriminant validity** | Keys that measure the same construct by different methods should agree. Keys that measure a different construct should agree less. Report both. | Campbell & Fiske 1959, [*Convergent and discriminant validation by the multitrait-multimethod matrix*](https://doi.org/10.1037/h0046016), Psychol Bull |
| **Negative controls detect confounding** | An outcome the change should *not* improve, but would improve if the gain came from the confounder. Here: a change's gain on a use or structure key, set beside its gain on the mechanism keys. | Lipsitch, Tchetgen Tchetgen & Cohen 2010, [*Negative controls*](https://doi.org/10.1097/EDE.0b013e3181d61eeb), Epidemiology (abstract read) |
| **Stratify on the confounder; don't delete it** | Compare like with like inside strata of the confounder, then pool the strata. That keeps the same-mechanism, same-indication pairs that removing candidates throws away (the review's §3.4 caution). | Mantel & Haenszel 1959, [*Statistical aspects of the analysis of data from retrospective studies of disease*](https://doi.org/10.1093/jnci/22.4.719), JNCI |
| **Break the circular path, not only name it** | Where a key and the predictor share an input, grade a predictor that does not use it. | Grimm et al. 2015 (already cited, review §3.6); Kapoor & Narayanan 2023, [*Leakage and the reproducibility crisis in machine-learning-based science*](https://doi.org/10.1016/j.patter.2023.100804), Patterns |
| **Some metrics discriminate better than others** | With the same judgements, a metric that uses every relevant item separates two systems more often than one that reads only the first hit. Reciprocal rank was the least discriminative of the metrics compared for finding one relevant document. | Buckley & Voorhees 2000, [*Evaluating evaluation measure stability*](https://doi.org/10.1145/345508.345543), SIGIR; Sakai 2006, [*Evaluating evaluation metrics based on the bootstrap*](https://doi.org/10.1145/1148170.1148261), SIGIR; Sakai 2007, *On the properties of evaluation metrics for finding one highly relevant document* (IPSJ, as relayed by a search result: RR below its alternatives) |
| **Reciprocal rank is not an interval scale** | Averaging 1/rank treats a move from rank 1 to 2 as forty times a move from 9 to 10. | Fuhr 2018, [*Some common mistakes in IR evaluation, and how they can be avoided*](https://doi.org/10.1145/3190580.3190586), SIGIR Forum |
| **Ask for preferences, not absolute labels** | "Is B or C more relevant to A?" is easier for assessors than an absolute grade. A key made of such triplets grades the order the score gives, which is what a ranking is. | Carterette, Bennett, Chickering & Dumais 2008, [*Here or there: preference judgments for relevance*](https://doi.org/10.1007/978-3-540-78646-7_5), ECIR (abstract read); for similarity specifically, the odd-one-out triplets of Hebart et al. 2020, [*Revealing the multidimensional mental representations of natural objects underlying human similarity judgements*](https://doi.org/10.1038/s41562-020-00951-3), Nat Hum Behav |
| **Reference standards need two drafters, and negatives that can fail** | already adopted as aims in the review | Coloma 2013, Ryan 2013, Hauben 2016 (review §3.5) |

---

## 3. The recommended set

### 3.1 Curated mechanism: FDA's classes and MeSH, graded with curation held out

**Keep** EPC (or FDA MoA, which names the mechanism alone) and MeSH actions.
They are the only keys whose classes mostly *are* mechanisms. They come from
two curators, FDA and NLM, neither of which is ChEMBL.

**Change how they are graded.** Their weakness is circularity: they agree
with the score partly because both encode the same curated mechanism. The
fix is to break the path where the change under test allows it (Kapoor &
Narayanan 2023). For any constant that is not itself about curation (the
family weight, `SPECIES_EXPONENT`, the prevalence discount, the
normalisation, the opposites list), grade a *second* reading. In it, the
score is computed with the `curated` and `gtopdb` role claims left out, so
that only measured claims remain. A change that still helps there has helped
the score find mechanism from measurements, which is the score's real job.
For the curated-weight constants this reading is undefined, and the
label and behaviour keys have to carry them.

**Treat them as one provenance per curator.** EPC, MoA and PE are FDA's;
the rule already counts them as one provenance. **PE leaves the rule.** Its
classes are coarse ("Central Nervous System Stimulation"), and its classes
are averaged away more than any other key's (MRR 0.4984 over questions,
0.4040 over classes; review §3.2).

**Cost:** a harness option to drop curated roles before scoring. No new data.

### 3.2 Clinical effect: the label key, graded within indication strata

**Keep the label key; change what it is compared against.** The review found
that the key's agreement with the ranking runs through shared indication.
Deleting every same-indication candidate also deletes most same-mechanism
ones (§3.4, "read this carefully"). LABEL-KEY-V2-SCOPE §3 then found that
removing indication *terms* from profiles is blocked on a MeSH-to-MedDRA
bridge that Wikidata covers for only a third of pairs, and misses epilepsy,
depression and psychosis.

Stratification sidesteps both problems (Mantel & Haenszel 1959). For each
question, split its candidates into those that share an approved indication
with it and those that do not, using the same exact-MeSH reading as
`confounding.mjs`. Inside each stratum, ask whether the ranking puts the
question's label neighbours above the other candidates in that stratum (a
per-stratum AUC). Then pool the strata. Within the same-indication stratum,
both sides share the use, so a preference for label neighbours there is a
preference for drugs whose effects match *beyond* their shared use. That is
the signal the key was meant to carry.

- It keeps the same-mechanism, same-indication pairs that candidate removal
  lost.
- It needs no MedDRA bridge, and so no UMLS licence and no reviewed mapping
  file.
- It can be applied to the class keys too. Within the same-indication
  stratum, does EPC still prefer its classmates? That separates "same class"
  from "same disease" for every key at once.

**Keep v1's other caveats:** its reliability across regulators is low (14%
shared neighbours), so it can veto only large changes. Freezing its answers
(LABEL-KEY-V2-SCOPE §4) is independent of this and still worth doing first.

**Cost:** a grading mode in the harness, reading indications the way
`confounding.mjs` does. No new data.

### 3.3 Measured behaviour: a zebrafish behavioural-profile key (pilot)

This is the one candidate that is independent of **both** curation and
indication and still measures action in a nervous system. Larval zebrafish
have no indication, and no curator reads their behaviour into ChEMBL.

- Rihel et al. 2010, [*Zebrafish behavioral profiling links drugs to biological
  targets and rest/wake regulation*](https://doi.org/10.1126/science.1183090),
  Science: the abstract reports that the multidimensional phenotypes
  "enabled the hierarchical clustering of molecules according to shared
  behaviors" and "revealed conserved functions of psychotropic molecules".
  A search-result summary puts the screen at about 5,600 compounds and 463
  that altered rest and wakefulness; that figure was not checked here.
- Kokel et al. 2010, [*Rapid behavior-based identification of neuroactive
  small molecules in the zebrafish*](https://doi.org/10.1038/nchembio.307),
  Nat Chem Biol: a photomotor-response screen of the same kind.
- Bruni et al. 2016, [*Zebrafish behavioral profiling identifies multitarget
  antipsychotic-like compounds*](https://doi.org/10.1038/nchembio.2097), Nat
  Chem Biol: a ten-assay battery "with sufficient phenotypic resolution to
  identify and classify psychiatric drugs" (abstract).

**How it would grade.** Each compound's profile defines its nearest behavioural
neighbours, as the label key's profile does. The ranking is graded against
those neighbours, and the key's own reliability comes from replicate wells
or replicate screens, the noise ceiling the review applied to the label key
(Nili et al. 2014).

**What stands in the way, in order:**

1. **Whether per-compound profiles are obtainable in machine-readable form.**
   Rihel's supplement is a 1.9 MB PDF (Caltech record), whose contents were
   not checked. Kokel's supplement has tables whose contents were not checked
   either. If the profiles exist only as figures, the key cannot be built
   without asking the authors.
2. **Identity.** The screens used commercial libraries. Each compound must be
   mapped by structure (InChIKey) to a ChEMBL parent, never by name
   (invariant 15). A row that cannot be mapped is dropped.
3. **Licence.** Supplementary data carry the journal's or the authors' terms.
   A derived neighbour list is likely fine to commit; the profiles themselves
   may not be.
4. **What it measures.** One concentration per compound, fish pharmacology
   and fish exposure. Much of a behavioural profile is general sedation or
   arousal, which unlike mechanisms share. So it is a coarse effect key, like
   PE, but measured rather than curated. Treat it as a veto for large changes,
   never as a fine arbiter.

**Verdict:** the best *new* key on independence, and the most uncertain on
data. Step 0 is an afternoon spent finding out whether the profiles exist.

### 3.4 Expert preference triplets, in place of growing the pairwise key

Pairwise v1 asks absolute questions: is this positive in the top 10, is this
negative out of it. The review found two weaknesses. Most of the negatives
cannot fail, and the top-10 rates move with the catalogue's size (§3.5, §6.1
point 4). Its most valuable part was the opposites, and its catalogue-proof
figure was the *ordering* one: a positive ranks above a negative 96.0% of the
time on both builds.

A triplet key keeps exactly that part and makes it the whole design. Each item
is an anchor A and two candidates B and C, plus a sourced statement that B
acts more like A than C does (Carterette et al. 2008; Hebart et al. 2020). It
is graded by whether score(A, B) > score(A, C).

- **Every item can fail**, provided B and C both share a target with A. Make
  that an eligibility rule, as Coloma 2013 made exposure one.
- **It reads two scores, not two ranks**, so other molecules entering the
  catalogue barely move it. They move it only through the prevalence term,
  not through crowding.
- **It aims at the boundaries the constants move.** "Haloperidol: is
  aripiprazole or promethazine more alike?" (both share D2/H1 with it). "Is
  zolpidem or flumazenil more like diazepam?" (one curated as a positive
  modulator, one as an antagonist at GABA-A). The opposites list, the family
  weight and the species exponent each change exactly this kind of
  comparison.
- **Two drafters, blind to each other, from different model families, with
  an adjudicator.** Report agreement (Coloma 2013; Pakhomov 2011). Record
  each item's evidence level (Ryan 2013), and check that each source says
  what the item quotes (review §3.5, Walters & Wilder 2023).
- **Sources can be clinical as well as mechanistic.** Dose-equivalence
  tables (Leucht 2016) and therapeutic-alternative listings are positive
  evidence for B. The WHO Model List's square box is one. It usually defines
  alternatives at ATC level 4, so it is not independent of ATC, and it was
  [criticised as unclear](https://doi.org/10.3389/fphar.2020.578000) by
  Cappello et al. 2020.

**Power.** Each item is binary, and a constant flips only some items. A
paired comparison counts the items a change flips each way (a McNemar test).
Triplets placed at the boundary flip far more often than random pairs do, so
a few hundred carry more information than a few hundred absolute pairs. They
still will not see 0.004.

**Held out, as v1 is.** Read once, after a change is chosen.

### 3.5 Discriminant controls: structure and shared indication

These are two keys the score should **not** be tuned toward:

- **Structure:** each question's nearest neighbours by Morgan/ECFP Tanimoto
  similarity (Rogers & Hahn 2010, [*Extended-connectivity
  fingerprints*](https://doi.org/10.1021/ci100050t), J Chem Inf Model), from
  ChEMBL's own structures. This would need RDKit, which `requirements.txt`
  does not hold; it could be an analysis-only dependency, as parasail is for
  the orthologues. Maggiora et al. 2014, [*Molecular similarity in medicinal
  chemistry*](https://doi.org/10.1021/jm401411z), J Med Chem, is the review of
  why structural and biological similarity diverge.
- **Use:** each question's candidates that share an approved indication, read
  as `confounding.mjs` reads them. This takes the repaired ATC key's place:
  95% of its classmate pairs share an indication, so it already measures use.

**How they are read.** They are never maximised, and they do not enter the
adoption count. Each change reports its paired gain on them beside its gain on
the convergent keys. If a change gains as much or more on a control as on the
mechanism keys, its gain is probably the confounder's; the rule should say
so in writing, as a veto or as a flag (the user's call, §6).

---

## 4. The metric: first-hit reciprocal rank throws away most of each key

`adoption_rule.json` v1.0.0 grades every key by MRR: the reciprocal rank of
the *first* classmate. A question with eight classmates is scored only on
the first of them, so a change that moves the other seven says nothing. The
IR literature measured this. Measures that read every relevant item separate
systems more reliably than first-hit ones (Buckley & Voorhees 2000; Sakai
2006), and reciprocal rank was the least discriminative of the metrics Sakai
compared for finding one document.

**Measured here** (`node analysis/answer_keys/metric_power.mjs`, read-only).
The run used the same questions, the same six settings and the same pairing
as `power.mjs`. It reports the paired t statistic (mean change ÷ sd × √n)
under four per-question metrics: first-hit RR, average precision over every
classmate (AP), nDCG@10 with binary gains, and the AUC of every classmate
against the whole catalogue. A t statistic is scale-free, so it compares
across metrics.

| | RR (now) | AP | nDCG@10 | AUC |
| --- | --- | --- | --- | --- |
| small-setting cells (of 35) where \|t\| beats RR | — | 28 | 27 | 33 |
| D15 off: same sign as RR under all 7 keys | — | yes | yes | **no** (4 of 7 flip) |
| cells surviving Holm across all 42 (normal approximation) | 9 | 21 | 19 | 27 |

| setting | keys detecting it (Holm), RR | AP | nDCG@10 |
| --- | --- | --- | --- |
| D15 off | all 7, down | all 7, down | all 7, down |
| family weight 0.5 → 1.0 | MeSH, PE | MeSH, EPC, PE, label (every effect) | MeSH, EPC, PE |
| curated-only 0.75 → 1.0 | — | MeSH, EPC, label (both) | MeSH, EPC, PE, label (both) |
| Preliminary 0.5 → 0.25 | — | MeSH, EPC, PE, label (every effect) | MeSH, PE, label (every effect) |
| `SPECIES_EXPONENT` 0.5 → 0.75 | — | MeSH, PE | MeSH |
| replicated-only 0.9 → 0.75 | — | — | — |

As a check, the RR column's normal-approximation Holm reproduces the
review's verdicts (§2 there), except that EPC's family-weight cell (t = 3.02)
falls just short here where the sign-flip test passed it. With the listed
entries skipped (`--skip-listed`) the pattern is the same.

Four readings:

1. **Most of the keys' apparent bluntness is the metric's.** Under AP or
   nDCG@10, the same keys and the same questions detect about twice as many
   cells. The review's finding that "only D15 is detected under every key"
   holds for RR. It does not hold for the information the keys already carry.
2. **The metric decides the rule's verdicts.** Under rule v1.0.0 as written
   (two provenances, one reading no curation), RR adopts nothing new. nDCG@10
   would pass curated-only 0.75 → 1.0 and Preliminary 0.5 → 0.25 to the
   pairwise confirmation. AP would pass those two and the family weight. The
   curated-only gain is the one CLAUDE.md calls "the one live finding", and
   under nDCG@10 both label readings detect it.
3. **Whole-list AUC measures something the page does not show.** It is the
   most sensitive metric. But it reverses D15 under four keys, because it is
   dominated by where classmates sit at ranks 100 and beyond, which nobody
   reads. It should not be a decision metric.
4. **Choosing the metric now is a forking path.** These figures were seen
   before any metric was chosen. Picking the one that adopts the most would
   be tuning the rule to the result, which the rule exists to prevent. The
   choice should be argued from what the page shows. *Closest target
   profiles* lists every molecule sharing a target (`viz/index.html`, the
   `similar` section), with no cut-off, and a reader scans its top. So
   **nDCG@k** is the natural candidate (Järvelin & Kekäläinen 2002), with k
   argued from how far a reader reads. The harness already reports k = 10.
   The choice should be written into rule v1.1.0 before `decide.mjs` is run
   under it. The
   held-out pairwise confirmation (and the triplets, §3.4) is what protects
   against the choice having been made with these numbers in view.

**What this does not show.** A larger t is not a truer verdict. It means the
key can see the change, not that the change is right. A metric that reads
every classmate rewards big classes clustering, and MeSH's classes are broad
(review §3.2). Class-averaged reporting, which v1.0.0 already requires,
matters more under AP than under RR. The figures use a normal approximation,
not the rule's sign-flip test, and ignore the label key's half credit and
the filtered reading.

---

## 5. What to drop, and what it costs

| key | proposal | why | what is lost |
| --- | --- | --- | --- |
| ATC headline | out of the adoption rule; kept as the continuity number and the floor test | structure and use classes; cannot gain a question (review §6) | nothing the rule relies on: it has never been decisive alone |
| ATC repaired | out of the rule; its role is taken by the use control (§3.5) | 95% shared indication; same curator family as the headline | one curated provenance (WHO); the rule's "two provenances" can still be met by FDA and NLM |
| FDA PE | out of the rule | coarse, same curator as EPC | nothing: the rule counts FDA once |
| MeSH, EPC | kept, with a curation-held-out reading (§3.1) | the most mechanism-like classes from curators other than ChEMBL | — |
| label key | kept, graded within indication strata (§3.2) | the only clinical-effect key | the indication-removal design in LABEL-KEY-V2-SCOPE §3, which is no longer needed |
| pairwise v1 | frozen and kept, as the review proposed; new items go into triplets (§3.4) | its ordering figure is the catalogue-proof one | the absolute top-10 rates as a target for v2 |

Dropping keys removes cells from Holm's family, so each remaining key's tests
get slightly less strict.

---

## 6. Order, and the decisions that are the user's

Each step is its own change and adopts nothing about the score.

1. **The metric (§4)**: no new data. Argue for one metric and write it into
   rule v1.1.0 *before* `decide.mjs` runs under it. Report the other metrics
   beside it, never in its place.
2. **The two controls (§3.5)** and **the stratified grading (§3.2)**: no new
   source except RDKit for structure.
3. **The curation-held-out reading (§3.1).**
4. **Rule v2**, naming the keys of §3, the metric of §4, and how the controls
   are read. Like v1, it is fixed before any constant is tested under it.
5. **Triplet key v1 (§3.4)**: drafting is the cost.
6. **Zebrafish step 0 (§3.3)**: find out whether the profiles exist. Build
   only if they do.

Decisions for the user:

- **which per-question metric** rule v1.1.0 names, and k if it is nDCG@k;
- whether a control's gain is a **veto or a flag**;
- whether **ATC leaves the rule** (it stays on the page's Status either way);
- whether the triplets' **drafters** are two models, a model and the user, or
  something else;
- whether the zebrafish data, once found, can be **committed** as a derived
  neighbour list under its licence.

---

## 7. How much to trust this

- **Citations.** Every DOI cited for the first time here was resolved on
  Crossref on 2026-11-16, and its title and first author matched. The
  abstracts of Lipsitch 2010, Rihel 2010 and Bruni 2016 were read through
  Europe PMC, and Carterette 2008's through its Microsoft Research page.
  Campbell & Fiske, Mantel & Haenszel, Buckley & Voorhees, Sakai 2006, Fuhr,
  Hebart, Kapoor & Narayanan, Rogers & Hahn and Maggiora are cited for
  well-known ideas, not for figures, and were not reread. Sakai 2007's
  finding about reciprocal rank comes from a search-result summary and was
  not checked against the paper. The citations carried over from the review
  are as that review describes them.
- **Measurements.** §4's figures come from
  `analysis/answer_keys/metric_power.mjs`, run on 2026-11-16 against the
  2026-10-16 build, as built and with `--skip-listed`. The Holm counts were
  tallied from its output with a normal approximation, which the script does
  not print. Every other figure is the review's or the scope's.
- **Not measured:** whether stratified grading leaves the label key enough
  questions to detect D15; how many triplets are needed; whether the
  zebrafish profiles exist in usable form; how far structure similarity
  explains the current grades.
