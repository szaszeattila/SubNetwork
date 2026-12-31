# Can zebrafish behaviour supply an independent answer key?

December 31, 2026 · [Roadmap, step 9](ANSWER-KEYS-ROADMAP.md) · [Reproduce](../analysis/answer_keys/README.md#step-9-behavioural-datasets) · [Aggregate results](../analysis/answer_keys/runs/2026-12-31/behaviour.json)

**Defer the pilot.** We could link 58 catalogue parents to repeated
measurements in the randomized DeepFish screen. Across two halves of
the screen, only five parents kept at least three of their five nearest
behavioural neighbours. A second split gave two. Even allowing a single
repeated neighbour, just 22 and 18 parents respectively could reach one
through a shared target.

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

## What would justify another assessment?

The screen shows repeatable signal above the uniform reference, but most
answers change when the wells change. A single exposure in larval fish can
also measure general arousal or sedation shared by unrelated mechanisms.
This audit assesses one simple summary of the traces. It cannot establish
a reliability ceiling or rule out other representations.

A follow-up could use a verified ChEMBL 37 form crosswalk and a separate
randomized screen to test a fixed, vehicle-adjusted profile. Specify the
minimum repeatability and reachable coverage before examining those data.
Keep any such test independent of target classes, ranking scores and the
two confirmation sets.
