# The documents, and which of them are true now

The markdown documents here are not equal: some record a policy that is in
force, some measure alternatives that were never adopted, and some describe a
pipeline that no longer produces the page. Nothing said that anywhere, so this
index says it.

**[../CLAUDE.md](../CLAUDE.md) is the authority.** Its `## Status` section is
generated from the active database by `scripts/cohort_report.py --write-status`,
and a test fails when it drifts. **Where a document below disagrees with it
about a number, Status is right and the document is a record of when it was
written.** No figure in any of these files is regenerated.

CLAUDE.md was split on 2026-09-27, when it had reached 3,375 lines: the viewer's
design reasoning moved to [VIEWER.md](VIEWER.md) and the legacy pipeline to
[LEGACY-PIPELINE.md](LEGACY-PIPELINE.md), both verbatim, and CLAUDE.md keeps a
compact rule list pointing at the first. Anything CLAUDE.md used to say is in
one of the two.

## Start here

| If you want | Read |
| --- | --- |
| what the project is and every rule it follows | [../CLAUDE.md](../CLAUDE.md) |
| why the viewer does something, before you change it | [VIEWER.md](VIEWER.md) |
| the membership policy actually in force | [COHORT-1-DECISIONS.md](COHORT-1-DECISIONS.md), with the phase floor lowered by D21 and an unapproved label's Approved taken back by D23, and a trial-only one by D24, in [COHORT-2.md](COHORT-2.md) |
| what that policy produced, measured | [COHORT-1-IMPLEMENTATION.md](COHORT-1-IMPLEMENTATION.md) |
| what cohort 2 is, and what it has added so far | [COHORT-2.md](COHORT-2.md) |
| why a data rule exists before you change it | [DATA-QUALITY-LOG.md](DATA-QUALITY-LOG.md) |
| how good the similarity ranking is | [SIMILARITY-DIAGNOSIS.md](SIMILARITY-DIAGNOSIS.md) |
| what the answer keys that grade it are (ATC levels, FDA's classes through RxNav, OnSIDES label effects, the pre-registered pairs) | [ANSWER-KEYS-PRIMER.md](ANSWER-KEYS-PRIMER.md) ([PDF](ANSWER-KEYS-PRIMER.pdf)) |
| whether the answer keys can decide a change to the score, and how to make them better | [ANSWER-KEYS-REVIEW.md](ANSWER-KEYS-REVIEW.md) ([PDF](ANSWER-KEYS-REVIEW.pdf)) |
| what to do next | [NEXT-STEPS-PROPOSAL.md](NEXT-STEPS-PROPOSAL.md), then COHORT-2.md's **Open** |
| how to deploy the viewer (Cloudflare, staging first) | [PUBLISHING.md](PUBLISHING.md), *The Cloudflare copy* |
| what may be pushed to GitHub, and how the repository goes public | [PUBLISHING.md](PUBLISHING.md), *The GitHub repository* |
| to build it all from a fresh clone, starting with ChEMBL 37 | [REPRODUCING.md](REPRODUCING.md) |

## All of them

**In force — these describe rules the pipeline and the page obey.**

| document | what it answers | numbers |
| --- | --- | --- |
| [COHORT-1-DECISIONS.md](COHORT-1-DECISIONS.md) | the adopted selection and evidence policy, decision by decision (D01–D16) | policy, not counts |
| [COHORT-1-IMPLEMENTATION.md](COHORT-1-IMPLEMENTATION.md) | what the adopted policy built, with the two analysis defects it corrects, the limitations and the rollback commands | measured at build time; **Status supersedes** |
| [COHORT-2.md](COHORT-2.md) | cohort 2's decisions: GtoPdb's action as a direction (D17), its primary targets as curated support (D18), partial agonism as half an opposite (D19), one protein as one target across species (D20), the indication route's floor lowered to Phase 1 (D21), MeSH actions read from MeSH rather than through PubChem (D22), an Approved resting only on unapproved US labels taken back (D23), D23's gaps closed - trial-only approvals by registry phase, withdrawals, regulators from DrugCentral (D24) -, the 221 molecules the sci-wiki's cognition and psychiatric sections list entered and cited (D25), the 75 of its psychedelics section the same way (D26), everything Wikipedia, Wikidata, TripSit and PsychonautWiki list that ChEMBL has entered and cited by their terms, the sci-wiki cited only where none of them is (D27), a measured claim naming its pair's direction (D28), FDA's labels as a second approval source (D29), and what is open | measured 2026-09-27 against the active build |
| [VIEWER.md](VIEWER.md) | why the page draws, scores and words things as it does — the reasoning behind CLAUDE.md's viewer rules | measured when each rule was made; **Status supersedes** |
| [DATA-QUALITY-LOG.md](DATA-QUALITY-LOG.md) | why every invariant exists — what went wrong, how it was found, what was measured | historical incidents, each dated |
| [MESH-ACTIONS-ROUTE-B.md](MESH-ACTIONS-ROUTE-B.md) | how the MeSH pharmacological actions are read: each molecule placed on its own MeSH record by FDA UNII, CAS, a stereoisomer mixture or Wikidata, instead of through PubChem; the variants measured against PubChem's route, the one refused (matching a skeleton while ignoring stereochemistry), why PubChem blocked the D21 backfill, and how the MeSH judge moved | **adopted 2026-10-13 (D22)**; measured on the 1,335-entry build |

**Procedure — how to do a recurring job.**

| document | what it answers | numbers |
| --- | --- | --- |
| [PUBLISHING.md](PUBLISHING.md) | how to deploy the viewer to Cloudflare: staging with `--preview`, production, the deploy record, the headers and who may open it; this GitHub repository: begun 2026-10-10 as one audited snapshot of a private working copy, never its history; every branch pushed (since 2026-10-12; only `main` before), and the hooks that refuse a personal path, address or session link; how it went public (2026-10-10); and, as history, the claude.ai artifact deleted 2026-10-10 (its procedure, refusals and versions 1–28) | Access coverage checked 2026-10-10; refusal counts from 18 session transcripts, as of version 22 |
| [REPRODUCING.md](REPRODUCING.md) | how to go from a fresh clone to a page that opens: where to download ChEMBL 37 and its checksum, `CHEMBL_SQLITE_PATH`, the build and backfill order, and which backfills read live sources and will not reproduce exactly (GtoPdb refuses any release but 2026.3.1) | checked against EBI's server 2026-10-10 |
| [CHEMBL-ERROR-REPORT.md](CHEMBL-ERROR-REPORT.md) | the errors found in ChEMBL, collected into one email to send later: alfuzosin filed as an alpha-1 agonist, and myristicin's record named ELEMICIN; the evidence for each, and what to undo when ChEMBL fixes it | alfuzosin checked 2026-10-10, myristicin 2026-10-16; **not yet sent** |

**Measurement — these grade something and adopt nothing.**

| document | what it answers | numbers |
| --- | --- | --- |
| [ANSWER-KEYS-ROADMAP.md](ANSWER-KEYS-ROADMAP.md) | Nine-step roadmap for evaluating the similarity ranking and revising its adoption rule | All nine steps completed by December 31, 2026. Rule v2.0.0 frozen for prospective comparisons |
| [ANSWER-KEYS-BASELINE.md](ANSWER-KEYS-BASELINE.md) | Five graded nDCG@10 baselines, frozen OnSIDES answers, US versus non-US agreement and grouped tests of six candidate settings | Steps 1–3 on December 30, 2026, using the October export and rebuilt class and label inputs |
| [ANSWER-KEYS-EVIDENCE.md](ANSWER-KEYS-EVIDENCE.md) | Measurement and curation contributions to coverage, matched rankings and the three qualifying weight changes | Step 4 on December 30, 2026, using the same ranking and frozen answers as the baseline |
| [ANSWER-KEYS-CONTROLS.md](ANSWER-KEYS-CONTROLS.md) | Shared phase-4 use and structure controls, matched AUC, hard cases and checks on the three previously qualifying weight changes | Roadmap step 5, December 30, 2026. Diagnostic flags only |
| [ANSWER-KEYS-TRIPLETS.md](ANSWER-KEYS-TRIPLETS.md) | Sourced comparisons of pharmacological action, independent review and held-out scoring protocol | Roadmap step 6, December 30, 2026 |
| [ANSWER-KEYS-REASSESSMENT.md](ANSWER-KEYS-REASSESSMENT.md) | How PE and mandatory label support affect qualification, and whether label gains repeat across regulators | Roadmap step 7, December 31, 2026. Recommendations for step 8 |
| [ANSWER-KEYS-RULE-V2.md](ANSWER-KEYS-RULE-V2.md) | How to screen a registered set of changes, interpret losses and controls, and confirm one selection on pairs and triplets | Step 8, December 31, 2026. Frozen before testing settings under v2.0.0 |
| [ANSWER-KEYS-BEHAVIOUR.md](ANSWER-KEYS-BEHAVIOUR.md) | Which zebrafish screens provide identifiable, repeatable behavioural profiles and how many answers the graph could reach | Step 9, December 31, 2026. Pilot deferred after two replicate splits on 58 matched parents |
| [SIMILARITY-HARNESS.md](SIMILARITY-HARNESS.md) | how the ranking is graded against ATC level-4 classes, what the constant sweep found, and what was adopted on the strength of it; §13–14 add the filtered reading, nDCG@10, the repaired ATC key, FDA's classes as a third judge and the agreement between keys; §15 the label key from OnSIDES, the first judge sharing no input with the score, and the constants under five judges; §16 the pre-registered pairwise key and its first grade; §17 what the keys can resolve; §18 the sci-wiki's molecules (D25), and why the floors grade with listed entries skipped; §19 the decision rule (ANSWER-KEYS-REVIEW §7 step 1): the paired sweep, each key's resolution in Status, and the versioned adoption rule with `decide.mjs`. §20 adopts graded nDCG@10 and removes both ATC keys from the decision. §21 points to the prospective v2.0.0 rule | current, but see trap 4 — it quotes two grades on two question sets |
| [ANSWER-KEYS-PRIMER.md](ANSWER-KEYS-PRIMER.md) ([PDF](ANSWER-KEYS-PRIMER.pdf)) | an explainer, not a measurement: what ATC and its five levels are, what RxNav, RxNorm and RxClass are and how a molecule reaches FDA's EPC, MoA and PE classes through them, what OnSIDES, MedDRA and ADReCS are and how the label key is built, what pre-registration means and what the pairwise key holds, each key side by side with what it shares with the score, and how to read a grade | written 2026-10-15 against the 2026-10-13 build; its figures are SIMILARITY-HARNESS §13–16's, the pairwise grade and the label neighbours rerun that day; the PDF's links into this repository name commit `c6b6579`, so they open the documents as they stood, §13–16 included; **Status supersedes** |
| [ANSWER-KEYS-REVIEW.md](ANSWER-KEYS-REVIEW.md) ([PDF](ANSWER-KEYS-REVIEW.pdf)) | the answer keys checked against the literature on reference standards: whether each key can see the changes the sweep reports (only D15 under every key), how far the label key agrees with itself across regulators and how much of it is shared indication, how many of the pairwise key's negatives can fail, what adding molecules does to the keys (it adds questions only where they carry labels, lowers grades as built, crowds the pairwise key's top 10 and moves the label key's answers, and no catalogue ChEMBL 37 allows brings a key to the sweep's 0.004), and a proposed order for improving the keys before the score is changed | written 2026-10-16 against the 2026-10-13 build (2,452 entries), updated 2026-10-31 to the 2026-10-16 build (3,291) with §6 new; measured by `power.mjs`, `label_reliability.mjs`, `confounding.mjs`, `difficulty.mjs` and `growth.mjs`; its proposals are not adopted, except that step 1 of §7, the decision rule, was built 2026-11-14 (SIMILARITY-HARNESS §19); every DOI resolved on Crossref that day; the PDF, remade 2026-10-31 for annotating (18 pages), links into this repository at commit `f012d37`, which holds the review as updated |
| [SIMILARITY-DIAGNOSIS.md](SIMILARITY-DIAGNOSIS.md) | where the ranking is right and wrong against 50 known drug relationships, and why — including that the ATC N key is its hardest slice | measured 2026-09-17 against the active build |
| [NOOTROPIC-WIKI-COMPARISON.md](NOOTROPIC-WIKI-COMPARISON.md) | which of a nootropics wiki's 2,184 compounds are in the catalogue, which are in ChEMBL and fail the clinical rule (314 with a curated mechanism), and which no source here holds (semax, selank); how its list compares with six others (PsychonautWiki, TripSit, Wikipedia, Wikidata, Nootropics Expert); and that pipotiazine is outside while its ester is in. Against D21's Phase 1 floor: 524 → 758 of the wiki, and the clinical lever spent (726 of the 732 left have no in-scope indication at any phase); which public sources could close the rest, measured where cheap (ClinicalTrials.gov read directly, PubChem BioAssay, Wikidata ATC). Two of its sections were then adopted, reviewed by identifier, as D25 in COHORT-2.md, and a third as D26. Last: the 296 listed entries against Wikipedia, Wikidata, TripSit and PsychonautWiki (120 on at least one; 62 of the psychedelics section's 75), and what those lists hold that neither the wiki nor the catalogue does (PCP, salvinorin A); then those lists brought in as D27, leaving outside only the 30 compounds the review refused | measured 2026-10-11, D21 part 2026-10-13, listed entries 2026-10-15; matched by name |

**Proposals** (any adopted parts are marked below)

| document | what it proposes | status |
| --- | --- | --- |
| [NEXT-STEPS-PROPOSAL.md](NEXT-STEPS-PROPOSAL.md) | what to do next, ranked against the mission's three clauses | proposals; §1a is D15 and §1b is D17, the rest open |
| [ANSWER-KEYS-REDESIGN.md](ANSWER-KEYS-REDESIGN.md) | which answer keys the goal calls for, starting over: keys chosen by construct validity (convergent mechanism keys of different methods, and use and structure as discriminant controls), FDA's classes and MeSH graded with curation held out, the label key graded within indication strata in place of removing indications, a zebrafish behavioural-profile pilot, sourced preference triplets in place of growing the pairwise key, ATC and PE out of the rule; and a measurement: under AP or nDCG@10 the same keys detect about twice the sweep cells first-hit RR does, so the rule's verdicts depend on its metric | a proposal of 2026-11-16 against the 2026-10-16 build. Graded nDCG@10 and the ATC change were adopted in rule v1.1.0 (SIMILARITY-HARNESS §20). PE became diagnostic in v2.0.0 (§21). §4 measured by `analysis/answer_keys/metric_power.mjs`; new DOIs resolved on Crossref that day |
| [LABEL-KEY-V2-SCOPE.md](LABEL-KEY-V2-SCOPE.md) ([PDF](LABEL-KEY-V2-SCOPE.pdf)) | how to build ANSWER-KEYS-REVIEW §7 step 3, the label key v2: what requiring two regulators does (395 nervous-system profiles to 113), why removing a drug's indications is blocked on a MeSH-to-MedDRA bridge (Wikidata reaches a third of the pairs), how to freeze a version's answers, five changes in order and six decisions for the user | a scope of 2026-11-15 against the 2026-10-16 build; its figures come from a scratch script that was not committed; nothing built; the PDF (5 A4 pages, for annotating) links to the review at commit `26f5a3b` |
| [MOLECULE-EXPANSION-BRAINSTORM.md](MOLECULE-EXPANSION-BRAINSTORM.md) | three ways to expand beyond the caffeine seed, dataset priorities, inclusion criteria | brainstorming; predates cohort 1 and describes the 28-molecule seed as current |
| [COHORT-FOLLOWUP.md](COHORT-FOLLOWUP.md) | unit recovery, the organism-format review, and an alternative selection policy | **recommendations, not adopted production rules** — its own words, and its first heading reads "Decisions supported by the measurements", which means *supported*, not *taken* |
| [SIMILARITY-LITERATURE.md](SIMILARITY-LITERATURE.md) ([PDF](SIMILARITY-LITERATURE.pdf)) | what published research says for and against each term of the similarity score, how the ATC and MeSH answer keys are built, what the ATC key marks wrong, and a proposed order for better keys (repair, FDA EPC, CNS adverse-effect profiles, a pre-registered pairwise key) | a review of 2026-10-13; every DOI resolved that day; its measurements are `analysis/answer_keys/audit.mjs` against the 2026-10-11 build; steps 1 and 2 of its proposed order were made the same day and steps 3 and 4 on 2026-10-14 (SIMILARITY-HARNESS §13–16); the Part 4 figure and the PDF were redrawn for them that day, and the PDF's link to SIMILARITY-HARNESS names commit `c6b6579` rather than `main` |
| [COHORT-BOUNDARY-REVIEW.md](COHORT-BOUNDARY-REVIEW.md) | that the scope boundary has a soft edge, and a curated neuropharmacology route | proposals; no membership policy was changed |
| [COMPOUND-LIST-TERMS.md](COMPOUND-LIST-TERMS.md) | what the sci-wiki's terms allow, and that D25's name-and-link entries are inside them while the full list published in `analysis/wiki_comparison/` is not; what the other compound lists' terms allow (TripSit, PsychonautWiki, Wikipedia, Wikidata, Erowid, DrugBank and others), with TripSit's and PsychonautWiki's reread at the source when D27 made them reasons for entry, and how each entry is cited to meet them; and lists not yet compared (MeSH *Nootropic Agents*, Wikipedia's designer-drug and racetam lists, the EU early-warning list) | terms read 2026-10-14, TripSit's and PsychonautWiki's again 2026-10-15; not legal advice; the published list was removed 2026-10-15, as recommended, and kept on disk |
| [FOREIGN-TRIALS.md](FOREIGN-TRIALS.md) | the user's annotation on admitting by Phase 1 trials abroad: a *Trial sites* filter (US / anywhere / outside the US) read by NCT id from ClinicalTrials.gov's site countries, built and tested; that 471 D21 members already rest on trials sited outside the US only; and why admitting from other registries (WHO ICTRP, EU, jRCT, Russia's GRLS) is blocked by access, terms and name matching | written 2026-10-13; the filter merged and deployed 2026-10-15; no membership policy was changed |
| [D23-GAPS.md](D23-GAPS.md) | D23's three unchecked gaps, measured, and what the user adopted of each (D24): that 25 of the 35 unresolved label records are a parser defect (an empty page title read as "not found"); that 108 of the 115 "Phase 4 trial alone" records cite no Phase 4 trial, and a registry-phase rule keeps desipramine's and Lidoderm's approvals while dropping three that are not; that ChEMBL's own withdrawal records reach 83 Approved diseases; and which regulator sources could name an approval behind an ATC class (DrugCentral, since measured and built) and which cannot | measured 2026-10-15; adopted in part as D24, 2026-10-16 |
| [MOBILE.md](MOBILE.md) ([PDF](MOBILE.pdf)) | what making the viewer work on phones would take, checked in emulation with no physical phone: what the first version got wrong, the measurements on emulated iPhones and a Pixel, a Playwright check built first, then a narrow layout with Details and Map views, explanations by tap, the graph by touch, tap targets, and the back gesture against the Links rule; the pass conditions, and what emulation cannot show | a plan of 2026-10-18, revised, adopted and built 2026-12-22 (*As built* and *Three layouts tried, one kept* say where it differs), deployed the same day; closes HOSTING-REVIEW's phones item |
| [HOSTING-REVIEW.md](HOSTING-REVIEW.md) | what it would take to host the viewer as a public website: security, the evidence shards, licensing, and the gaps to close first | a review of 2026-10-09, with a status table: the disclaimer, credits, caching, headers, a CSP and shareable links and phones are done; link-preview tags are open, and a second pass of 2026-10-10 lists what the first missed; after the user's annotations, licence links, a data date, how to cite, load failure, staging, the deploy record and one hosted copy are done, and privacy, error reports, browsers, keyboard access and monitoring are open |
| [HOSTING-REVIEW-ANSWERS.md](HOSTING-REVIEW-ANSWERS.md) | the user's annotations on the hosting review: what each action became, answers to its questions (medical-disclaimer examples, the ODbL, privacy and analytics, the GDPR outside the EU, CYP2D6, two headers), and what making the GitHub repository public would take; and a second round: rewrite the history or publish a fresh copy (fresh copy recommended), which files to make public, and what CITATION.cff, CONTRIBUTING, SECURITY.md and issue templates are; and a third round recording what the user decided on them and what was built | sources fetched 2026-10-10; not legal advice |

**Historical — true when written, and describing something that has moved on.**

| document | what it answers | why it is kept |
| --- | --- | --- |
| [LEGACY-PIPELINE.md](LEGACY-PIPELINE.md) | the six-source seed pipeline: its schema, how to run it, how its three seed cohorts were chosen, its backlog and its published snapshot | it is the rollback path, not to be modified; its selection reasoning is the best material here on growing a graph without manufacturing similarity |
| [CLAUDE-MD-SPLIT-PROPOSAL.md](CLAUDE-MD-SPLIT-PROPOSAL.md) | whether to split CLAUDE.md, three options and a recommendation | **done 2026-09-27** at the user's request, options A and B, with B's summary kept in CLAUDE.md as its own warning asked |
| [COHORT-REPORT.md](COHORT-REPORT.md) | what a clinical-only selection rule would have admitted: 2,245 molecules and 138,509 claims | it measured options and **adopted none**; its totals describe policies that were not chosen. Read it for what the alternatives would have cost, never for current figures |
| [archive/cohort-report-2026-09-12/](archive/cohort-report-2026-09-12/README.md) | a frozen copy of that report with its annotations | a snapshot; its internal links no longer resolve, which is expected of an archive |

**Prompts** — [prompts/](prompts/) holds the two task briefs that produced the
cohort report and the cohort-1 implementation. They are provenance, not
instructions to follow now. Their working-directory paths were made
repository-relative on 2026-10-10, before the public copy; nothing else in
them was changed.

## The traps

Four things a newcomer reads wrongly, three of them as current when they are
not and one as a contradiction when it is not.

1. **[COHORT-REPORT.md](COHORT-REPORT.md)'s 2,245 molecules is not the
   catalogue.** The catalogue is in Status and is smaller, because the policy
   that was adopted is not the one that number measures. CLAUDE.md says this in
   its opening and it is worth repeating here.
2. **[MOLECULE-EXPANSION-BRAINSTORM.md](MOLECULE-EXPANSION-BRAINSTORM.md)
   describes the 28-molecule seed list as the running pipeline.** That was true
   on 2026-09-06 and has not been true since cohort 1 was built. Its *reasoning*
   about datasets and admission routes is still live and is what
   [NEXT-STEPS-PROPOSAL.md](NEXT-STEPS-PROPOSAL.md) builds on.
3. **"Cohort 2" meant two things.** Cohort 1's documents use it for a deferred
   future catalogue built from PDSP, BindingDB and DGIdb (D12). What was
   actually started on 2026-09-27 under that name is GtoPdb, mechanism first
   and molecules later; [COHORT-2.md](COHORT-2.md) is the record, and PDSP,
   BindingDB and DGIdb are still deferred.
4. **The similarity grade appears as 42.4% and as a lower figure in Status, and
   both are right.** [SIMILARITY-HARNESS.md](SIMILARITY-HARNESS.md) §9 reports
   42.4% top-1 on the **217 molecules answerable under the old defaults**, held
   fixed so that a change buying coverage cannot flatter the ordering. Status
   reports the grade over every molecule scoreable now. The first is the honest
   before-and-after of one change; the second is the state of the whole
   catalogue. Neither is stale, and they must not be compared to each other.
   [SIMILARITY-DIAGNOSIS.md](SIMILARITY-DIAGNOSIS.md) §1 adds a third framing —
   44.5% once the answer key is not restricted to ATC N — which is a fact about
   the key rather than about the ranking.

## The analysis directories

Read-only packages that produce numbers quoted above. None of them writes to a
database or to the viewer.

| directory | what it does |
| --- | --- |
| [../analysis/cohort1/](../analysis/cohort1/README.md) | the analysis behind COHORT-REPORT.md, and `followup/` behind COHORT-FOLLOWUP.md |
| [../analysis/similarity_harness/](../analysis/similarity_harness/README.md) | grades the ranking against ATC classes; sweeps the six constants |
| [../analysis/probe/](../analysis/probe/README.md) | asks the ranking about 50 known drug relationships and says what went wrong |
| [../analysis/wiki_comparison/](../analysis/wiki_comparison/README.md) | places a nootropics wiki's compound list, and other public lists, against ChEMBL 37 and the catalogue; the lists themselves are kept in `db/cache/`, out of the repository |
| [../analysis/mesh_route_b/](../analysis/mesh_route_b/README.md) | the measurement behind D22: MeSH actions read through FDA UNII and Wikidata against the PubChem route |
| [../analysis/answer_keys/](../analysis/answer_keys/README.md) | sorts what the ATC key calls a miss into what it cannot judge, sibling classes, MeSH-agreed answers and the rest; grades the ranking filtered to judged molecules; `agreement.mjs` measures how far the answer keys agree with each other; `chance.mjs` sets each key's grade beside a shuffle; `neighbours.mjs` shows what the label key says; `pairs.json` and `pairs.mjs` are the pre-registered, held-out pairwise key; `power.mjs`, `label_reliability.mjs`, `confounding.mjs` and `difficulty.mjs` are ANSWER-KEYS-REVIEW.md's measurements; `resolution.mjs` is each key's smallest detectable change, and `adoption_rule.json` with `decide.mjs` the rule a constant changes under |
