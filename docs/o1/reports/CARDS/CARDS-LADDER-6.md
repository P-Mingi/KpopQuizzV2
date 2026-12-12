# CARDS-LADDER-6 (run O1, lane CARDS)

Every active idol outside the age lock gets its six editions (C U R SR UR L) in the packs, and each active group gets its Gold (UR) when a group photo fits, the biggest subjects first. A data lot: one SQL file (143), its rollback, the list of new photos for the publish workflow, and the proofs. Nothing was applied, pushed or published. Where this brief differs from Part B of `CARDS-2-prompt.txt`, this brief wins (inactive groups get no Gold, a fallback second framing is allowed, the eye review and the identity check come before the plan).

## Census, before and after

| | Before | After 143 (and the publish) |
|---|---|---|
| Idols outside the age lock | 231 | 231 |
| Idols with all six editions | 93 | 166 |
| Idols still incomplete | 138 | 65 |
| Missing idol editions | 486 (50 numbered, 436 not) | 273 |
| Numbered cards | 1,263 | 1,441 (178 new numbers, 50 existing numbers given a photo) |
| Cards in the packs | 1,050 | 1,278 once the publish workflow has cut the new photos |
| Group panoramas | 116 | 121 |
| Groups with a Gold | 2 (enhypen, winner) | 8 (plus ateez, le-sserafim, aespa, shinee, kiss-of-life, apink) |
| Subjects in the file | | 111 units (105 idols, 6 group Golds) |
| New photo rows | | 219 (70 new Commons files, 149 second framings of a photo the subject already has) |
| Idols activated | | 0 |

Idols that reach six in this file: 73 of the 105 touched. The remaining 32 gain editions but not all six.

## Method

1. Phase 1: census, step 1 (the 20 idols with an unused live photo), harvest of Commons candidates through the rules of 119 (no minor on the photo date, no crowd, no cut face, free licence with a named author, one occasion per edition), contact sheets.
2. Eye review of 360 cells (the reviewers' verdicts plus ORCH overrides): 152 OK and 208 REPLACE after the overrides.
3. Identity check (new, this phase), on every OK idol file: the subject must be named in the Commons title, description or categories (Wikidata labels in en, ko, ja plus the Hangul name). Of the 133 OK idol files, 130 name the subject only, 3 name the subject and others. One of the three was kept (ORCH confirmed it), two were dropped because the reviewers' notes do not say the window shows one person. None named only another person and none named nobody. After the check, 150 OK files remain (19 group files are not identity checked).
4. Plan per subject (`ladder6-plan.ts`): the rules of 119 (`planSubject`): keep as many editions as the good photos allow, then the lowest; Stage (U) on an on-stage photo; the best photo on the rarest edition kept; one occasion per edition; the day of a photo already in the packs is never reused. Order of the lot: biggest groups first, inside a group more cards first (D1).
5. SQL (`ladder6-sql.ts`, `gen-ladder6-sql.mts`), PGlite proofs, D8 effects, review sheet.

## The harvest hole

`n-ff023d7a329c` ("2023-11-25 &TEAM airport departure-12", described as Yuma of &Team) entered the candidate sets of two other idols. Cause: an idol with no Commons category of its own (the six &TEAM members and a few more) takes its group's category as the root of its harvest, so group-wide files entered its set with no check that the file names the idol. Fix: `identityOf` and a new check in `screenFile` (`ladder6.ts`), fed by `labels.json` (names only, read from Wikidata in memory): a file that names only another person is refused, a file that names nobody is refused, a file that names the subject with others is a doubt. Tests: `ladder6.test.ts` (20 tests in the identity block). Rerun on all 5,183 cached candidate files of the 138 idols, no new network pass: 4,492 name the subject only, 584 name the subject and others, 21 name only another member, 86 name nobody. Of the files that sit on the sheets, 12 would now be refused. `n-befbc8f9ec4d` ("&TEAM JO") and `n-b2405b9419c8` ("&Team (2)", eight people) were already REPLACE on both sheets (EJ and Nicholas).

## What `active` gates

- 104 draws only cards with `in_packs` and an active entity.
- 104 refuses a focus pack whose group entity is not active.
- 104 crafts only `in_packs` cards of active subjects.
- 103, 117 and 118 hold the owner rule that a subject with fewer than 2 live photos is inactive ("packs from 2 photos").
- D2 for idols: an inactive idol becomes active only if this lot gives it all six editions. 22 inactive idols fall short, so 0 are activated and none of them is in the SQL.
- D2 for groups: only the 39 active groups get a Gold. An inactive group stays inactive and out of the SQL.

## The fallback second framing

Owner yes of 2026-12-10, both forms. 149 rows in the file, each a second row of a photo the subject already has (same Commons file and sha1, another slot, its own focal point and zoom).

- Centre shift (40 rows): when the photo is wide enough that the widest window leaves 12 percent of its width free on one side.
- Zoom (109 rows): otherwise, a closer window around the face. All 109 are at the minimum, zoom 114 (percent of the widest window); the zoom did not grow beyond the plan.
- Rules proven by tests on real geometry (`ladder6-frame.test.ts`): the second framing differs from the first (widths differ by 12 percent of the wider, or centres differ by 12 percent of the narrower window, and the face point is inside both), never the same framing twice for a subject, the Full Art keeps a photo of its own when one exists, a Full Art window is at least 640 px, the other editions at least 300 px (floor 280). A real cut of a made picture confirms the zoomed window is the smaller one (`ladder6-frame.test.ts`, last test). The same-framing check is replicated in SQL and rolls the file back if it fails.
- Finding about the shift: a shift works from an aspect of 0.725 only for a window placed at an edge. From a centred window, the room on one side is half the free width, so the aspect needed is about 0.80. `secondFraming` tries the shift first and zooms honestly otherwise.
- File names: `<slug>-s<slot>-<fx>-<fy>-z<zoom>`. The site reads `storage_path` as the stem, so no site code changed. The publish script and its cleanup know the zoom (`card-files.mjs`, `card-cut.mjs`, `publish-card-files.mjs`).

The pairs are on the review sheet `Claude outputs/cards-ladder6/LADDER6-REVIEW.html` (outside git): 149 pairs and 19 photos with a doubt, each with thumbnail, subject, proposed edition, reason and Commons page.

## The count for the owner (D2 question)

How many idols would reach six editions if a second photo of the same day as a live photo were allowed, instead of reframing one photo? The same-day photos are those the checks refuse only for the day (identity check applied, the minors rule not re-run, so these are upper bounds). Idols outside the age lock with six editions, out of 231:

| Variant | Idols with six |
|---|---|
| Before the lot | 93 |
| This file (reframed second rows, never a same-day photo) | 166 |
| Same-day photos instead of second framings | 141 |
| Both allowed | 174 |

So reframing beats same-day photos (166 against 141), and allowing both adds 8 more idols than the file reaches. Nothing of the count is applied.

## Idols still incomplete (65), by reason

| Reason | Idols |
|---|---|
| Inactive idol that would stay short of six, so it stays inactive and out of the SQL (D2) | 22 |
| No photo passed the checks and the eyes, no live photo to reframe (no edition can be filled) | 11 |
| Missing UR and L, no good photo left | 19 |
| Missing R, SR, UR and L, no good photo left | 6 |
| Missing L only, no good photo left | 4 |
| Missing SR, UR and L, no good photo left | 3 |

"No good photo left" means every remaining candidate failed a check (day already used, window under the floor, identity, the eyes) or the second-row limit was reached (at most two rows on one photo, at most four second framings per subject).

## Unused live photos (step 1)

20 idols had a live photo that no card used. They are kept and used by the plan: Carmen, Lee Chan-hyuk, Doyoung, Park Gun-wook, Haerin, Hanni, Haruto, Iroha, Yoon Jae-hyuk, Jake, Jay, Park Jeong-woo, Jihoon, Jiung, So Jung-hwan, Minhyuk, Ni-ki, Ruka, Sunoo, Kim Tae-rae. The integrator counted 19: Carmen and Ruka are members of age-locked groups.

## Inactive groups

24 inactive groups, none gets a Gold. Candidate files that passed the checks, per group: illit 0, stray-kids 7, blackpink 203, katseye 0, seventeen 83, newjeans 0, twice 49, itzy 37, g-i-dle 81, nct 0, red-velvet 75, bigbang 67, zerobaseone 0, loona 16, p1harmony 0, got7 32, mamamoo 62, fifty-fifty 0, astro 0, akmu 0, nct-wish 0, pentagon 6, purple-kiss 1, stayc 42. (The earlier "31" was the number of groups with no card at all.)

## Active groups

6 of the 34 active groups without a Gold get one now (5 new panoramas, one existing panorama reused). The other 28 have no group photo that passes the checks and the eyes, or none that fits the numbered parts of their Gold (monsta-x). See the Group Golds table below.
## Idol tables by group (before and after, editions C U R SR UR L)

### group:aespa

| Idol | Before | After | Note |
|---|---|---|---|
| Ningning | C U R SR UR | C U R SR UR L |  |

### group:akmu

| Idol | Before | After | Note |
|---|---|---|---|
| Lee Su-hyun | C U R SR | C U R SR UR L | 2 second framings |
| Lee Chan-hyuk | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:astro

| Idol | Before | After | Note |
|---|---|---|---|
| MJ | C U R SR UR | C U R SR UR L | 1 second framing |
| Sanha | C U R SR | C U R SR UR L | 2 second framings |
| Jinjin | none | none | no edition can be filled |

### group:ateez

| Idol | Before | After | Note |
|---|---|---|---|
| Yunho | C U R SR UR | C U R SR UR L | 1 second framing |
| Wooyoung | C U R | C U R SR UR L | 3 second framings |
| Yeosang | C U R | C U R SR UR L | 3 second framings |
| Mingi | C U | C U R SR | 2 second framings; still missing UR L |
| Jongho | C U R | C U R SR UR L | 3 second framings |
| Hongjoong | C U R | C U R SR UR L | 3 second framings |
| Seonghwa | C | C U R | 1 second framing; still missing SR UR L |

### group:babymonster

| Idol | Before | After | Note |
|---|---|---|---|
| Asa | C | C U | 1 second framing; still missing R SR UR L |
| Ahyeon | C U | C U R SR | 2 second framings; still missing UR L |
| Rora | C U | C U R SR | 2 second framings; still missing UR L |
| Pharita | C U | C U R SR | 2 second framings; still missing UR L |
| Rami | none | none | no edition can be filled |
| Ruka | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:bigbang

| Idol | Before | After | Note |
|---|---|---|---|
| Taeyang | C U R | C U R SR UR L | 3 second framings |
| G-Dragon | C U R SR UR | C U R SR UR L |  |
| Daesung | none | none | inactive idol, 3 editions short: stays inactive and out of the SQL |

### group:blackpink

| Idol | Before | After | Note |
|---|---|---|---|
| Rose | C U R SR UR | C U R SR UR L |  |
| Jisoo | C U R | C U R SR UR L |  |

### group:bts

| Idol | Before | After | Note |
|---|---|---|---|
| Jin | C U R SR UR | C U R SR UR L |  |
| J-Hope | C U R SR | C U R SR UR L |  |
| RM | C U R | C U R SR UR L |  |
| Suga | C U | C U R SR UR L |  |

### group:cortis

| Idol | Before | After | Note |
|---|---|---|---|
| James | C U | C U R SR | 2 second framings; still missing UR L |
| Juhoon | none | none | no edition can be filled |
| Martin | none | none | no edition can be filled |

### group:dreamcatcher

| Idol | Before | After | Note |
|---|---|---|---|
| JiU | C U R SR UR | C U R SR UR L |  |
| Yoohyeon | C U R SR | C U R SR UR L | 2 second framings |
| Dami | C U R SR UR | C U R SR UR L | 1 second framing |
| Siyeon | C U R SR | C U R SR UR L | 2 second framings |
| Gahyun | C U | C U R SR | 2 second framings; still missing UR L |
| Handong | C U R | C U R SR UR L | 3 second framings |

### group:enhypen

| Idol | Before | After | Note |
|---|---|---|---|
| Sunghoon | C U R SR | C U R SR UR L | 2 second framings |
| Jungwon | C U | C U R SR | 2 second framings; still missing UR L |
| Jake | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Jay | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Ni-ki | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Sunoo | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:exo

| Idol | Before | After | Note |
|---|---|---|---|
| Kai | C U R SR UR | C U R SR UR L |  |
| Suho | C U R SR UR | C U R SR UR L |  |
| D.O. | C U R | C U R SR UR L |  |
| Lay | C U R | C U R SR UR L |  |

### group:fifty-fifty

| Idol | Before | After | Note |
|---|---|---|---|
| Keena | C U | C U R SR | 2 second framings; still missing UR L |

### group:g-i-dle

| Idol | Before | After | Note |
|---|---|---|---|
| Yuqi | C U R SR UR | C U R SR UR L |  |
| Minnie | none | C U R SR UR L |  |

### group:girls-generation

| Idol | Before | After | Note |
|---|---|---|---|
| Seohyun | C U R SR | C U R SR UR L |  |
| Tiffany | C U | C U R SR UR L |  |

### group:got7

| Idol | Before | After | Note |
|---|---|---|---|
| Jinyoung | C U R SR | C U R SR UR L |  |

### group:hearts2hearts

| Idol | Before | After | Note |
|---|---|---|---|
| Jiwoo | C U R | C U R SR UR L | 3 second framings |
| Yuha | C | C U | 1 second framing; still missing R SR UR L |
| Carmen | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Stella | none | none | no edition can be filled |

### group:illit

| Idol | Before | After | Note |
|---|---|---|---|
| Minju | C U R SR | C U R SR UR L | 2 second framings |
| Wonhee | C | C U R | 1 second framing; still missing SR UR L |
| Yunah | C U R | C U R SR UR L | 3 second framings |
| Iroha | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:itzy

| Idol | Before | After | Note |
|---|---|---|---|
| Lia | C U R SR UR | C U R SR UR L |  |
| Yuna | C U R SR UR | C U R SR UR L |  |

### group:ive

| Idol | Before | After | Note |
|---|---|---|---|
| Leeseo | C U R SR | C U R SR UR L | 2 second framings |

### group:katseye

| Idol | Before | After | Note |
|---|---|---|---|
| Daniela Avanzini | C U R | C U R SR UR | 2 second framings; still missing L |
| Lara Raj | C U | C U R SR | 2 second framings; still missing UR L |
| Manon Bannerman | C U R | C U R SR UR | 2 second framings; still missing L |
| Megan Skiendiel | C U | C U R SR UR | 2 second framings; still missing L |
| Sophia Laforteza | C U | C U R SR | 2 second framings; still missing UR L |

### group:kep1er

| Idol | Before | After | Note |
|---|---|---|---|
| Kim Chae-hyun | C U | C U R SR | 2 second framings; still missing UR L |

### group:le-sserafim

| Idol | Before | After | Note |
|---|---|---|---|
| Sakura | C U R SR UR | C U R SR UR L |  |
| Eunchae | C U | C U R SR | 2 second framings; still missing UR L |

### group:loona

| Idol | Before | After | Note |
|---|---|---|---|
| Jinsoul | C U R SR UR | C U R SR UR L |  |
| Yves | C U R SR UR | C U R SR UR L | 1 second framing |
| Kim Lip | C U R SR | C U R SR UR L | 2 second framings |
| Heejin | C U R SR | C U R SR UR L | 2 second framings |
| Choerry | C U R | C U R SR UR L | 3 second framings |
| Olivia Hye | C U R | C U R SR UR L | 3 second framings |
| Go Won | C U | C U R SR | 2 second framings; still missing UR L |
| Hyunjin | C U | C U R SR | 2 second framings; still missing UR L |
| Yeojin | none | none | inactive idol, 6 editions short: stays inactive and out of the SQL |

### group:monsta-x

| Idol | Before | After | Note |
|---|---|---|---|
| I.M | C U R SR UR | C U R SR UR L | 1 second framing |
| Joohoney | C U R SR UR | C U R SR UR L | 1 second framing |
| Hyungwon | C U R SR | C U R SR UR L | 2 second framings |
| Shownu | C U | C U R SR | 2 second framings; still missing UR L |
| Kihyun | C | C U | 1 second framing; still missing R SR UR L |
| Minhyuk | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:nct

| Idol | Before | After | Note |
|---|---|---|---|
| Qian Kun | C U R SR | C U R SR UR L | 2 second framings |

### group:newjeans

| Idol | Before | After | Note |
|---|---|---|---|
| Haerin | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Hanni | none | none | inactive idol, 1 editions short: stays inactive and out of the SQL |
| Hyein | none | none | no edition can be filled |

### group:p1harmony

| Idol | Before | After | Note |
|---|---|---|---|
| Keeho | C U | C U R SR | 2 second framings; still missing UR L |
| Jiung | none | none | inactive idol, 5 editions short: stays inactive and out of the SQL |
| Jongseob | none | none | no edition can be filled |
| Soul | none | none | no edition can be filled |
| Theo | none | none | no edition can be filled |

### group:red-velvet

| Idol | Before | After | Note |
|---|---|---|---|
| Seulgi | C U R | C U R SR UR L |  |

### group:riize

| Idol | Before | After | Note |
|---|---|---|---|
| Anton Lee | C U R | C U R SR UR L | 3 second framings |
| Park Won-bin | C U R | C U R SR UR L | 3 second framings |
| Song Eun-seok | C U R | C U R SR UR L | 3 second framings |

### group:seventeen

| Idol | Before | After | Note |
|---|---|---|---|
| Joshua | C U R SR UR | C U R SR UR L |  |
| Vernon | C U R SR UR | C U R SR UR L | 1 second framing |
| S.Coups | C U R SR UR | C U R SR UR L |  |
| Seungkwan | C U R SR | C U R SR UR L | 1 second framing |
| The8 | C U R | C U R SR UR L | 3 second framings |
| Dino | C | C U | 1 second framing; still missing R SR UR L |

### group:shinee

| Idol | Before | After | Note |
|---|---|---|---|
| Key | C U R SR UR | C U R SR UR L |  |
| Onew | C U R SR UR | C U R SR UR L |  |

### group:stray-kids

| Idol | Before | After | Note |
|---|---|---|---|
| Changbin | C U R SR UR | C U R SR UR L | 1 second framing |
| Han | C U R | C U R SR UR L | 3 second framings |

### group:team

| Idol | Before | After | Note |
|---|---|---|---|
| K | C | C U R | 1 second framing; still missing SR UR L |
| EJ | C | C U | 1 second framing; still missing R SR UR L |
| Nicholas | C | C U | 1 second framing; still missing R SR UR L |

### group:treasure

| Idol | Before | After | Note |
|---|---|---|---|
| Choi Hyun-suk | C U R SR UR | C U R SR UR L | 1 second framing |
| Doyoung | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Haruto | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Junkyu | none | none | no edition can be filled |
| Park Jeong-woo | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| So Jung-hwan | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Yoon Jae-hyuk | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### group:twice

| Idol | Before | After | Note |
|---|---|---|---|
| Tzuyu | C U R SR | C U R SR UR L |  |
| Sana | C U | C U R SR UR L |  |

### group:tws

| Idol | Before | After | Note |
|---|---|---|---|
| Shinyu | C U R | C U R SR UR L | 3 second framings |
| Dohoon | C U | C U R SR | 2 second framings; still missing UR L |
| Hanjin | C U | C U R SR | 2 second framings; still missing UR L |
| Youngjae | C U | C U R SR | 2 second framings; still missing UR L |
| Jihoon | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Kyungmin | none | none | no edition can be filled |

### group:txt

| Idol | Before | After | Note |
|---|---|---|---|
| Beomgyu | C U R SR | C U R SR UR L | 2 second framings |
| Huening Kai | C U R | C U R SR UR L | 3 second framings |
| Taehyun | C U R | C U R SR UR L | 3 second framings |

### group:zerobaseone

| Idol | Before | After | Note |
|---|---|---|---|
| Kim Ji-woong | C U R SR | C U R SR UR L | 2 second framings |
| Sung Han-bin | C U R SR UR | C U R SR UR L |  |
| Kim Tae-rae | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |
| Park Gun-wook | none | none | inactive idol, 4 editions short: stays inactive and out of the SQL |

### no group

| Idol | Before | After | Note |
|---|---|---|---|
| Heize | C U R SR | C U R SR UR L | 2 second framings |
| PSY | C U R SR | C U R SR UR L | 2 second framings |
| Zico | C U | C U R SR UR | 2 second framings; still missing L |

## Group Golds

| Group | Result |
|---|---|
| BTS | UR: no group photo passes the checks and the eyes |
| ATEEZ | Gold added |
| LE SSERAFIM | Gold added |
| TXT | UR: no group photo passes the checks and the eyes |
| aespa | Gold added |
| IVE | UR: no group photo passes the checks and the eyes |
| Girls' Generation | UR: no group photo passes the checks and the eyes |
| EXO | UR: no group photo passes the checks and the eyes |
| TWS | UR: no group photo passes the checks and the eyes |
| NMIXX | UR: no group photo passes the checks and the eyes |
| &TEAM | UR: no group photo passes the checks and the eyes |
| TREASURE | UR: no group photo passes the checks and the eyes |
| SHINee | Gold added |
| NCT 127 | UR: no group photo passes the checks and the eyes |
| MONSTA X | UR: no group photo fits its numbered parts |
| ARTMS | UR: no group photo passes the checks and the eyes |
| RIIZE | UR: no group photo passes the checks and the eyes |
| KISS OF LIFE | Gold added |
| Dreamcatcher | UR: no group photo passes the checks and the eyes |
| Loossemble | UR: no group photo passes the checks and the eyes |
| 2NE1 | UR: no group photo passes the checks and the eyes |
| DAY6 | UR: no group photo passes the checks and the eyes |
| NCT DREAM | UR: no group photo passes the checks and the eyes |
| SISTAR | UR: no group photo passes the checks and the eyes |
| Apink | Gold added |
| BTOB | UR: no group photo passes the checks and the eyes |
| Kep1er | UR: no group photo passes the checks and the eyes |
| Billlie | UR: no group photo passes the checks and the eyes |
| fromis_9 | UR: no group photo passes the checks and the eyes |
| iKON | UR: no group photo passes the checks and the eyes |
| KARA | UR: no group photo passes the checks and the eyes |
| miss A | UR: no group photo passes the checks and the eyes |
| T-ARA | UR: no group photo passes the checks and the eyes |
| VIVIZ | UR: no group photo passes the checks and the eyes |


## SQL, its link and its Verify lines

File: `docs/pending-migrations/cards/143-ladder6.sql`, rollback `143-ladder6.rollback.sql` (111 subjects, about 300 kB, one DO block, so it runs in the Supabase SQL Editor and in psql, atomic on its own).

Raw link, ORCH pins the SHA after the owner's GO PUSH LADDER6:
`https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/<SHA>/docs/pending-migrations/cards/143-ladder6.sql`

What it does, per subject in the work order: adds the zoom column (101 to 250) and the log table `cards_ladder6_log` (RLS on, service role only); inserts the new photos (status approved, no file yet); gives the numbered-but-photoless cards their photo and keeps their numbers; numbers every other edition at apply time as max + 1 (so it is safe before or after 141); updates the lock reasons; activates an idol only when it holds all six editions (0 in this file); inserts the group panorama of a Gold. It refuses between 23:50 and 00:30 UTC, without 142 (`cards_photodata1_log`), and for an age-locked subject. A subject whose rows changed since the export is left alone with a notice. Any failed post-check rolls the whole file back. A second run says "already applied".

Verify lines (also in the file header; the counts are on the export of 2026-12-10):

1. `select count(*) from public.cards_ladder6_log;` expect 111.
2. `select count(*), min(card_no), max(card_no) from public.cards_catalog;` expect 1441, 1, 1441 (more when 141 added its cards first: count and max agree).
3. `select count(*) from public.cards_catalog where card_no > 1263 and card_no <= 1441;` expect 178.
4. `select count(*), max(pano_no) from public.cards_panoramas;` expect 121, 121.
5. No photo with more than two live rows of one subject and one sha1: expect 0.
6. `select count(*) from public.cards_photos where zoom is not null;` expect 109.
7. No in-pack card on a photo that is not live, none without a file, none without a photo, none on a photo of another subject: expect 0 each.
8. No photo on two editions of one subject (standard cards), panorama photo equals its first card photo, no age-locked entity with a card in the packs, no owned card without a catalog row: expect 0 each.
9. The log table exists, RLS on, no select for anon.

## 143b: Seungkwan and The8 (2026-12-12)

The owner applied 143 on the production of 2026-12-12: 109 subjects of 111, 173 new cards (1264 to 1436), 107 zoom rows. Two subjects were left alone.

- Cause: 143 was planned on the export of 2026-12-10, before 142. 142 refused the pending photos 1020 (Seungkwan) and 1165 (The8), two duo photos with no card and no file. The rows of both subjects no longer matched the export, so the guard of 143 left them alone, as it must.
- The plan never used these two photos, so the two units of 143 stand. `143b-ladder6.sql` takes them word for word and only expects the two photos refused. It writes in the same log table.
- It gives 5 cards: Seungkwan Gold and Full Art, The8 Era, Gold and Full Art (1437 to 1441). Both idols reach six editions.
- Proof (`ladder6b.test.ts`, PGlite on the export): 142, then 143 gives exactly what the owner saw (109 applied, 2 left alone, 173 cards, 107 zoom rows), then 143b gives the 5 cards, a second run changes nothing, its rollback gives the state after 143 back, and the 5 cards enter the packs once their files are cut.
- The files: `docs/pending-migrations/cards/143b-ladder6.sql` (the Verify lines are in its header) and `143b-ladder6.rollback.sql`. The owner applies it after a backup, outside 23:50 to 00:30 UTC, then runs Cards publish again. `lot9/photos.json` already lists the 5 photos.

## The owner's publish steps (after the SQL)

The new photos have no file yet, so their cards enter the packs only after the publish workflow has cut them. The workflow finds each new photo through `docs/design/cards/data/lot9/photos.json` (219 entries by source page: url, sha1, author, licence, date, focal point, slot, zoom).

1. Dry run, reads Commons only, writes nothing remote: `node apps/quiz/scripts/cards/publish-card-files.mjs`
2. Publish: `CARDS_SUPABASE_URL=https://<project>.supabase.co node apps/quiz/scripts/cards/publish-card-files.mjs --publish`. The script shows the host, asks to type it back, then asks for the service key, which the owner types himself (not echoed, never printed or stored). Or the GitHub Action `cards-publish.yml`.
3. Verify the packs: the in-pack count should read 1,278.

## Effects on the draw, D8

Proved on the post-SQL PGlite state of the export (`ladder6-export.test.ts`, "D8" test), pool read the way the server reads it (in packs, active entity, standard cards):

- Cards in the pool: 1,050 before, 1,278 after the publish. Numbered 1,263 to 1,441.
- Odds per rarity do not move: C 60, U 24, R 10, SR 4.5, UR 1.2, L 0.3 (`computeOdds` reads the weights of the rarities present, all six before and after). The fifth-card odds and the list of available rarities are equal too.
- Each card is a little rarer, because the same share is spread over more subjects. An idol card per pack card: C 1 in 370 to 1 in 372, U 863 to 904, R 1,700 to 1,980, SR 3,178 to 4,289, Gold 10,083 to 14,833, Full Art 31,333 to 55,667. Idol subjects with a Full Art: 93 to 166.
- Pity: 30 packs, unchanged. It reads the constant and only needs one Gold in the pool (there are more, never fewer).
- The "1 in N" line reads the Full Art percent of the pool: still "0.3% of cards, 1 in 333".
- Series totals are read from the loaded catalog rows (`seriesTotals`), nothing hardcoded. The strings 1050 and 1,050 appear only in comments and doc strings (`card-face-ext.tsx:13`, `collector-back.tsx:23`, `card-art.tsx:159`, `ui-model-collector.ts:45,53`). 1263 and 1,263 appear in no non-test code.
- Players: owned cards keep their numbers (nothing is renumbered, only numbers above the highest are given). `cards_owned` is never touched. No XP, level, streak or badge is read or written.

## Tests and proofs

- `ladder6-sql.test.ts` (7): form and no dash, refusals (no 142, 23:55, 00:10, an age-locked subject), full apply with numbers at apply time and a kept number, a group Gold with its panorama, a second run, exact rollback by md5 of the four tables, a changed subject left alone, the same-framing check rolls everything back, the faked night clock, both orders with 141 give the same cards.
- `ladder6-export.test.ts` (4): the committed file on the real export rows (every subject applies, numbers contiguous, the Verify counts, idempotent, rollback gives the exact state back), the D8 test, lot9/photos.json holds every new row and fallback row, and the zoom stem survives the cleanup.
- `ladder6-plan.test.ts` (7), `ladder6-frame.test.ts` (12), `ladder6.test.ts`, `catalog-sql.test.ts` (143 added to the file list, additive).
- The export tests need `out/ladder6` (git-ignored); they skip without it.

## Requests to ORCH

1. Pin the SHA in the raw link after GO PUSH LADDER6.
2. The SQL tests of the full suite fail between 23:50 and 00:30 UTC by design (the bundle refuses at night on the real clock). The full-suite result below was taken after 00:30 UTC.
3. The review sheet is at `Claude outputs/cards-ladder6/LADDER6-REVIEW.html` (outside git, thumbnails load from Commons).
4. 22 inactive idols stay inactive and out of the SQL. If the owner wants them active with fewer than six editions, that is a separate decision.

## Gates

| Gate | Result |
|---|---|
| `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=7000`, through build-lock) | exit 0 |
| `test:unit` full suite, no offline wrapper, through build-lock | 838 files: 813 passed, 25 failed; 14,010 tests passed, 153 failed. The run started at 00:25 UTC, inside the night window where the SQL bundles refuse on the real clock (23:50 to 00:30), and so did the first run. The 25 files were rerun alone at 00:35 UTC: 24 files and 285 tests pass. One test still fails: `admin-stats-sql.test.ts` "counts every figure of every player", `ads_today` 1 instead of 2, because the test seeds events a few hours back and the run was at 01:39 Paris time (the Paris day had just begun). The file is not touched by this lot and does not read it. It needs a rerun in the daytime; no test was edited or weakened. |
| `check:docs-secrets` | passed |
| PGlite proofs | `ladder6-sql.test.ts` 7 of 7, `ladder6-export.test.ts` 4 of 4, `catalog-sql.test.ts` 18 of 18 |
| Dash and ellipsis grep on the diff (U+2014, U+2013, U+2026), 143 included | 0 matches |
| Owner guard CARDS on every commit | ok |
| Builds | none: only `apps/quiz/src/lib/cards` pure library files, tests and scripts changed, no component, so no hub or kpop build |
