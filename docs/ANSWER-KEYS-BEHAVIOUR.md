# Can zebrafish behaviour supply an independent answer key?

December 31, 2026 · [Roadmap, step 9](ANSWER-KEYS-ROADMAP.md) · [Reproduce](../analysis/answer_keys/README.md#step-9-behavioural-datasets) · [Aggregate results](../analysis/answer_keys/runs/2026-12-31/behaviour.json)

**Defer the pilot.** [Matching the tested chemical forms](#matching-tested-forms-to-parents)
increased coverage from 58 to **152 distinct catalogue parents**.
In two splits of the randomized DeepFish screen, 72 and 60 parents
had a repeated behavioural neighbour that shared a visible target.
Only 13 and 18 kept at least three of five neighbours. The first
analysis below preserves the original direct matches for comparison.

These are checks of the proposed answers against themselves. We did
not grade SubNetwork, change [rule v2.0.0](ANSWER-KEYS-RULE-V2.md) or
score either holdout. There was no prespecified numerical cutoff for
this assessment.

## What we could use

We checked the three sources in the [original proposal](ANSWER-KEYS-REDESIGN.md#33-measured-behaviour-a-zebrafish-behavioural-profile-key-pilot)
and two newer screens. The question was whether the same records provide
measured profiles, a link to the tested structures and independent wells
from which to rebuild the answers.

| Source inspected | What is available | Limit for this use |
| --- | --- | --- |
| [Rihel et al. (2010)](https://doi.org/10.1126/science.1183090), [Caltech supplement](https://authors.library.caltech.edu/records/s77vp-61g52) and [Kroll et al., ZOLTAR](https://github.com/francoiskroll/ZOLTAR/tree/53382ca4771cbb82001fa298ab91704c272f4e1a#about-the-dataset) | The PDF has cluster figures and selected dose summaries. ZOLTAR's `drugDb.csv` supplies 5,756 rows of numerical fingerprints, including controls. | The [methods](https://elifesciences.org/articles/96839) describe assigning PubChem CIDs after removing salt and stereochemical information from names. These IDs cannot establish the tested form. The rows are summaries, with no well-level split. |
| [Kokel et al. (2010)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2834185/), [supplement](https://pmc-oa-opendata.s3.amazonaws.com/PMC2834185.1/NIHMS166017-supplement-1.pdf) | Figures S1–2 show replicate examples and distance distributions. Tables S1–2 give statistical summaries and screen details. | No complete numerical matrix linking well profiles to structures in these files. |
| [Bruni et al. (2016)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4912417/), [supplement](https://pmc-oa-opendata.s3.amazonaws.com/PMC4912417.1/NIHMS781491-supplement-1.docx) | Tables 1–2 cover the reference set and top 100 hits for a haloperidol query. The rest cover predictions, follow-up and protocols. | A selected hit list cannot reconstruct the neighbour lists for all queries or the full replicate screen. |
| [Jamadagni et al. (2026)](https://doi.org/10.1073/pnas.2518846123), Dataset S1 and [database](https://github.com/ZWang-Lab/Zebrafish-pharmaco-behavioral-database/tree/cfbd78b4e3dd9ed083d65d81626732376e625ecb/static/csv) | The scaled effects table has 774 named rows and 24 behavioural measures. | The table uses drug names and aggregate estimates. It lacks structures and individual wells. |
| [Gendelev et al. (2024)](https://doi.org/10.1038/s41467-024-54375-y), [Supplementary Data 1](https://pmc-oa-opendata.s3.amazonaws.com/PMC11570628.1/41467_2024_54375_MOESM3_ESM.zip) and [UCSF DeepFish v0.1](https://zenodo.org/records/10652682) | The NT-650 library supplies SMILES and plate identifiers. The randomized screen supplies well metadata and aligned motion traces. | Usable for this audit. The paper identifies positional confounding in an earlier screen. We used only the randomized array and no trained model, target annotation or hit selection. |

For the first three studies we found no explicit reuse grant for a
redistributed profile collection in the original supplements. ZOLTAR has a
[GPL-3.0 repository licence](https://github.com/francoiskroll/ZOLTAR/blob/53382ca4771cbb82001fa298ab91704c272f4e1a/LICENSE)
and asks users to credit both studies. Jamadagni's article carries
[CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/).
We did not assume that a software licence covers upstream measurements.
Missing identity or replicate evidence already excludes these sources.
Their catalogue overlap is unknown.

The [DeepFish deposit metadata](https://api.datacite.org/dois/10.5281/zenodo.10652682)
and [paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC11570628/) specify
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), subject to
the paper's exception for separately credited material. We credit the
sources and describe our transformations here and in [NOTICE](../NOTICE).
Only counts and summary statistics accompany the code. Raw files,
structures, profiles and neighbour identities stay out of the repository.

## Which molecules overlap?

The original step 9 analysis compared only the parent structures.

The CSV row number indexes the motion array. Each `run` and `well_index`
pair occurs once. Of 6,144 wells across 64 runs, 864 were water, DMSO or
eugenol controls. The other 5,280 linked by `platewell` to 660 of 661
library `PlateWell` codes. Each observed code had 5–10 wells.

RDKit converted the supplied SMILES to full standard InChIKeys. Pooling
codes with the same key left 647 structures. We required an exact match
to one of the October export's 2,799 unique parent keys. **58 structures
(472 wells) matched**, covering 1.8% of 3,291 entries. This is a lower
bound on possible coverage. We did not strip salts, collapse stereochemistry,
infer identities from names or look up additional ChEMBL forms. The 492
parents without a key could not match.

Of these 58, the existing keys include 47 MeSH, 21 EPC, 29 PE, 21
nervous-system OnSIDES and 25 all-effect OnSIDES questions before
reachability checks. Eleven are outside both primary question sets.
Among the 58, 55 share at least one visible target with another member
and 53 have at least five such alternatives.

## Do the same neighbours return?

We used the integer before the dot in `Leo BM g.p` to divide whole runs
into groups 1–5 versus 6–10. Each structure has at least two wells per
half. The sensitivity check splits odd versus even groups and allows a
single well in a half. These are two partitions of the same experiment.

We averaged consecutive blocks of 125 motion-index frames into 810 values
per well, then averaged wells within structure and half. Each half supplied
its own five highest Pearson correlations to other structures. We included
boundary ties (none occurred) and rebuilt the lists separately within each
population. No graph or class information selected neighbours.

| Candidates | Split | Mean shared out of 5 | Chance | None shared | At least 3 shared |
| --- | --- | ---: | ---: | ---: | ---: |
| All 647 structures | First five vs last five | 0.428 | 0.039 | 447 | 19 |
| All 647 structures | Odd vs even | 0.444 | 0.039 | 440 | 12 |
| 58 matched parents | First five vs last five | 1.034 | 0.439 | 13 | 5 |
| 58 matched parents | Odd vs even | 0.724 | 0.439 | 26 | 2 |

Two independent uniform draws of five from the other *N* − 1 structures
share 25 / (*N* − 1) on average. This reference ignores popular neighbours
and dependence between questions. It gives no significance test. With
the same molecule allowed as a cross-half match, it ranked first for
11 of 58 in one direction and 6 in reverse. The odd/even counts were
7 and 8.

A behavioural answer can grade the graph only if it shares a visible
target with the query. Of the 58, 47 had such a neighbour in the first
half and 45 in the second. Requiring the **same** neighbour in both left
22. The corresponding odd/even counts were 47, 44 and 18. We checked
target intersections after forming the lists, without looking at order
in the viewer.

## Matching tested forms to parents

December 31, 2026 · [Reproduce the follow-up](../analysis/answer_keys/README.md#behavioural-follow-up-with-chembl-forms) · [Results](../analysis/answer_keys/runs/2026-12-31/behaviour_forms.json)

### What counts as a match

The [December 30 rebuild](ANSWER-KEYS-BASELINE.md#which-data-these-numbers-describe)
recorded 1,780 additional ChEMBL forms and their parents. We joined those
IDs to the [ChEMBL 37 chemical representations file](https://ftp.ebi.ac.uk/pub/databases/chembl/ChEMBLdb/releases/chembl_37/chembl_37_chemreps.txt.gz)
and checked every parent against the export. A tested structure must
match one full standard InChIKey exactly. The form then has to point
to a catalogue parent through ChEMBL's [molecule hierarchy](https://chembl.gitbook.io/chembl-interface-documentation/frequently-asked-questions/schema-questions-and-sql-examples).
We preserve stereochemistry and counterions in the lookup. Names do
not participate.

For example, the tested fluoxetine hydrochloride matches CHEMBL1201082,
whose parent is fluoxetine (CHEMBL41). Diphenhydramine hydrochloride
matches CHEMBL1620, whose parent is CHEMBL657. The experimental wells
stay with the actual tested form. The parent supplies its targets and
class memberships.

We allowed one question per parent. A directly tested parent takes
precedence over its other forms. Without a direct match, we require
a single tested form. We exclude conflicting routes and never combine
distinct salts into a single profile. Only chemical identity determines
which structure represents each parent.

### Coverage and exclusions

ChEMBL provided keys for 1,753 of the 1,780 additional forms.
Of the 647 structures tested, 517 had an exact ChEMBL 37 record.
The remaining 130 had no exact key in the release file. No tested
key matched multiple records.

| Outcome for the tested structure | Structures |
| --- | ---: |
| Directly matched a catalogue parent | 58 |
| Added a parent through a verified form | 94 |
| Another form of a directly tested parent | 1 |
| ChEMBL record outside the catalogue and its recorded forms | 364 |
| No exact ChEMBL record | 130 |

Aminophylline (CHEMBL1370561) mapped to the already tested theophylline
(CHEMBL190). We kept the direct theophylline profile and excluded the ten
aminophylline wells. The resulting 152 questions represent **1,230 wells**,
up from 472. They cover 4.6% of the catalogue. A separate SQL join from
all screen keys through the release IDs and cached hierarchy reproduced
the selected IDs and well count.

The preliminary estimate removed a single separate `Cl` component
from two-component SMILES. Of its 50 proposed extra parents, **48**
had an exact recorded form pointing to the proposed parent. We left
out the unverified apomorphine and chlormethiazole hydrochloride
records. The other 46 additions came from beyond that preliminary
list. Removing fragments never qualified a structure.

Of the 152 parents, 149 share a visible target with another matched
parent and 147 have at least five reachable alternatives. MeSH includes
134 questions, EPC 62, PE 78, nervous-system OnSIDES 54 and all-effect
OnSIDES 67. Seventeen parents fall outside both primary question sets.

### Repeatability with more candidates

We kept the same wells per tested structure, split rules and Pearson
correlations. We rebuilt each list within the expanded population.
The full 647-structure screen results stayed identical.

| Parents | Split | Mean shared out of 5 | Chance | At least 3 shared | At least 1 shared and reachable |
| --- | --- | ---: | ---: | ---: | ---: |
| 58 | First five vs last five | 1.034 | 0.439 | 5 | 22 |
| 152 | First five vs last five | 0.954 | 0.166 | 13 | 72 |
| 58 | Odd vs even | 0.724 | 0.439 | 2 | 18 |
| 152 | Odd vs even | 0.882 | 0.166 | 18 | 60 |

The 94 newly matched parents contributed 52 and 46 questions with a
repeated reachable neighbour. Among the original 58, those counts
fell to 20 and 14 when the new candidates could enter their lists.
The larger pool gives us more questions to investigate, but the
average query still keeps fewer than one of five neighbours. This
remains an exploratory check on the same experiment.

## What would justify another assessment?

The [fingerprint comparison](BEHAVIOURAL-FINGERPRINTS.md) tested control
adjustment and learned representations on these same wells. A log
transformation followed by vehicle subtraction improved average overlap
but increased the median number of parents with no repeated neighbours.
It is a candidate for an independent check.

The screen shows repeatable signal above the uniform reference, but most
answers change when the wells change. A single exposure in larval fish can
also measure general arousal or sedation shared by unrelated mechanisms.
The original audit uses one simple summary of the traces. It cannot establish
a reliability ceiling or rule out other representations.

A separate randomized screen could test a fixed, vehicle-adjusted
profile using these verified form links. Specify the
minimum repeatability and reachable coverage before examining those data.
Keep any such test independent of target classes, ranking scores and the
two confirmation sets.
