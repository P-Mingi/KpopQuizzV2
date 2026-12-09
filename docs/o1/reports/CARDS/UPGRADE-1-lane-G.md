# CARDS-UPGRADE-1, lane G : simulation de l'economie

Branche `cards-upgrade-1-g` (coupee de 46733eb). Aucune regle, aucun prix, aucune valeur du contrat n'est change : la simulation mesure. Rien n'est lance en arriere-plan.

## Fichiers

| Fichier | Role |
|---|---|
| `apps/quiz/scripts/cards/upgrade-1-sim/sim-core.ts` | le moteur : catalogue, joueur, scenario, statistiques (en `.ts` et non `.mts` pour que `tsc` le verifie) |
| `apps/quiz/scripts/cards/upgrade-1-sim/run.mts` | le lanceur : tourne tous les scenarios, ecrit `out.txt` et `out.json` |
| `apps/quiz/scripts/cards/upgrade-1-sim/sim.test.ts` + `vitest.config.mts` | 7 tests (determinisme, invariants, garantie Full Art), voir "Requests to ORCH" pour le lancer dans la suite |
| `docs/design/cards/upgrade-1/sim/out.txt`, `out.json` | la sortie (graine 20261209) |

Lancer : depuis `apps/quiz`, `../../node_modules/.bin/tsx scripts/cards/upgrade-1-sim/run.mts` (environ 3 minutes ; `--players`, `--sens`, `--seed`, `--out` pour une version courte).

## Le modele

**Tirage reel.** Chaque pack passe par le code du jeu : `planKcPack` puis `resolvePlan` (pack dore tous les 10, garantie Gold a 30), les cartes 2 et 4 du pack de groupe tirees dans le groupe (110), puis `applyDupBias` avec un biais de 0 jusqu'au pack 100 et de 0,35 apres (`DUP_BIAS_RULE`), puis la garantie Full Art (le 100e pack depuis le dernier pack contenant un Full Art, 5e carte = un Full Art manquant du groupe, sinon un manquant, sinon n'importe lequel), puis la conversion automatique : toute copie donne `COPY_SHARDS` de sa rarete a l'instant (kept si le pack est "bound"). Prix de fabrication `CRAFT_PRICES` (L 6400 compris), shards des pubs `KC.AD_SHARDS`, semaine d'accueil `WELCOME_GIFTS`, jeu d'attente `WAIT_GAME`, invitation `INVITE`, objectif de depart `MY_GROUP`, pile `KC.STACK_CAP`, minuteur `KC.TIMER_PER_DAY` : tout est importe, aucun nombre retape. Le generateur est celui de `seededRng` (un test verifie que les deux donnent les memes nombres).

**Catalogue (reel : les comptes ; suppose : la structure).** Les lignes du catalogue sont en base, pas dans le depot. Seuls les comptes par rarete sont connus : C 264, U 239, R 179, SR 149, UR 124, L 95, soit 1 050 (chiffres du brief du 8 dec cites par C3 ; le total est celui de REFILL.md). La structure en sujets est une hypothese construite pour retrouver ces comptes exactement : 36 groupes (cartes de groupe en moities, 2 cartes par edition), 160 membres (3 groupes de 13, 10 de 5, 8 de 4, 9 de 3, 6 de 2), 32 solistes, chaque sujet a une echelle d'editions du Standard vers le haut, hauteurs melangees par une graine fixe. Meme forme que `simulation.test.ts` (groupes de 2 a 7 idoles, moities), mise a l'echelle. Pas de carte "event" : chaque sujet de la rarete tiree a la meme chance (comme le catalogue reel selon `draw.test.ts`).

**Objectifs.** Objectif de depart : le Standard de chaque membre plus les deux moities du Standard du groupe (membres + 2 cartes). Groupe complet : toutes les cartes du groupe et de ses membres, Full Art compris. "Groupe de 5" et "groupe de 13" : le joueur a un groupe tire parmi ceux de cette taille (10 groupes de 5, 3 de 13).

**Politique du joueur.** Il choisit Mon groupe au jour 1. Chaque jour joue : pack du jour (groupe au hasard), pack du groupe, packs de pile (visites x 5, au plus 40), packs bonus Kpopdle, pubs (50 shards kept chacune, ouvrent des packs "bound" ; les shards kept des copies de ces packs rouvrent des packs), cadeaux de la semaine d'accueil, rounds du jeu d'attente, packs d'invitation (arrivees des invites uniformes sur 60 jours), 2 packs a la fin de l'objectif de depart. Les shards libres ne servent qu'a fabriquer : la carte la moins chere qui manque au groupe, puis du catalogue ; il epargne si la moins chere n'est pas payable. Pas de pack achete avec des shards libres.

**Non modelise** (a dire) : missions de la semaine et recompenses de sets (2 packs et 25 shards par semaine), liste de souhaits, echanges et enchères (en pause), conversion unique (un nouveau joueur n'a pas de copies), packs de quiz du jour au-dela des packs bonus.

## Hypotheses de comportement (constantes nommees de `sim-core.ts`)

| Constante | bas | milieu | haut | Sens et raison |
|---|---|---|---|---|
| `sessionsPerDay` | 1 | 2 | 4 | visites par jour joue qui vident la pile (5 packs) ; C3 : le joueur median ouvre 6 packs, 1 visite est le plancher de celui qui reste ; packs minuteur = min(40, visites x 5) |
| `adsPerDay` | 0 | 1 | 3 | pubs regardees par jour ; plafond `KC.ADS_PER_DAY` |
| `bonusPerDay` | 0 | 1 | 3 | packs bonus Kpopdle ; C3 : le pont a donne 0 pack ; plafond `KC.BONUS_PER_DAY` |
| `waitRoundsPerDay` | 0 | 2 | 3 | rounds du jeu d'attente ; plafond `WAIT_GAME.roundsPerLocalDay` |
| `waitWinRate` | 0,25 | 0,5 | 0,8 | 25 % = au hasard parmi 4 ; 80 % = un fan qui connait ses cartes |
| `invitesPerPlayer` | 0 | 1 | 3 | nouveaux joueurs qui acceptent le lien et ouvrent un pack ; C3 : 0 amitie aujourd'hui |
| `daysPerWeek` | 3 | 5 | 7 | jours joues par semaine (ne change que le temps calendaire) |

Chaque constante est mise a bas puis a haut, les autres au milieu (section 5 de `out.txt`), plus deux extremes "tout bas" et "tout haut".

## Resultats : le joueur a 6, 30, 100 et 500 packs (reference, tout au milieu, 240 joueurs par taille de groupe)

Mediane (p10-p90). Environ 14 packs par jour joue au milieu.

| Au pack | 6 | 30 | 100 | 500 |
|---|---|---|---|---|
| jour joue / jour calendaire | 1 / 2 | 2 / 3 | 7 / 10 | 34 / 48 |
| cartes distinctes (sur 1 050) | 29 (27-30) | 133 (128-138) | 352 (343-363) | 689 (674-701) |
| part du classeur | 2,8 % | 12,7 % | 33,5 % | 65,6 % |
| part de cartes neuves, 10 derniers packs | 95,8 % | 82,9 % | 48,6 % | 8,1 % |
| shards libres gagnes | 7 (1-12) | 37 (26-50) | 534 (502-572) | 4 229 (4 025-4 435) |
| shards kept gagnes | 50 | 100 | 366 | 2 069 |
| fabrications faites | 0 | 0 | 4 (3-5) | 14 (9-25) |
| fabrications encore payables | 0 | 0 | 0 (0-1) | 4 (0-11) |

Temps pour finir un groupe (reference ; jours calendaires a 5 jours joues par semaine) :

| Groupe | Objectif | Packs | Jours calendaires |
|---|---|---|---|
| 5 membres (30 cartes en mediane) | depart (7 cartes) | 63 (45-74) | 7 (5-7) |
| 5 membres | complet, avec fabrications | 703 (166-1 000) | 69 (16-97) |
| 13 membres (57 cartes) | depart (15 cartes) | 95 (81-116) | 10 (9-12) |
| 13 membres | complet, avec fabrications | 1 175 (931-1 706) | 115 (91-166) |
| 5 membres | complet, sans jamais fabriquer | 1 201 (378-2 293), 50 % finissent avant 2 500 packs | 118 |
| 13 membres | complet, sans jamais fabriquer | 2 042, 14 % finissent avant 2 500 packs | 200 |

Les groupes de 5 vont de 17 (p10) a 35 (p90) cartes selon le nombre d'editions que leurs membres ont : l'ecart p10-p90 du temps vient surtout de la, et des Full Art du groupe (un Full Art precis est 6 400 shards ou la garantie, un par 100 packs).

## Bas, haut et extremes (jours calendaires, cartes a 500 packs)

| Run | dist@100 | dist@500 | jours pour 500 packs | depart 5 | complet 5 | complet 13 |
|---|---|---|---|---|---|---|
| reference | 352 | 689 | 48 | 7 | 69 | 115 |
| visites 1 / 4 | 350 / 353 | 687 / 687 | 75 / 28 | 7 / 6 | 90 / 48 | 181 / 70 |
| pubs 0 / 3 | 353 / 352 | 689 / 686 | 54 / 42 | 7 / 7 | 83 / 67 | 117 / 103 |
| bonus 0 / 3 | 352 / 352 | 689 / 687 | 52 / 42 | 7 / 7 | 69 / 59 | 137 / 100 |
| jeu d'attente rounds 0 / 3 | 352 / 352 | 690 / 687 | 48 / 48 | 7 / 7 | 70 / 68 | 113 / 111 |
| jeu d'attente victoires 25 % / 80 % | 352 / 353 | 687 / 688 | 48 / 48 | 7 / 7 | 73 / 69 | 112 / 114 |
| invites 0 / 3 | 352 / 353 | 689 / 686 | 49 / 48 | 7 / 7 | 71 / 72 | 118 / 119 |
| jours par semaine 3 / 7 | 351 / 353 | 688 / 688 | 80 / 34 | 12 / 5 | 119 / 44 | 185 / 80 |
| **tout bas** | 348 | 686 | 161 | 14 | 196 | 360 |
| **tout haut** | 352 | 687 | 17 | 3 | 27 | 43 |

Lecture : les cartes distinctes ne dependent que du nombre de packs, pas de la facon de les obtenir. Les hypotheses de comportement ne changent que le temps. Sur les groupes complets, seules les visites par jour et les jours par semaine bougent le resultat de plus de 25 %. Le jeu d'attente et les invitations sont dans le bruit (60 joueurs par taille et par run : un ecart de 5 a 10 jours sur "complet 5" n'est pas lisible).

## Ce que chaque regle change (controles, section 4 de `out.txt`)

- **Biais 0 jusqu'au pack 100.** Part de cartes neuves sur les packs 1-6, 7-30, 31-100 : 95,8 %, 87,0 %, 61,5 %, contre 72,4 %, 61,3 %, 48,4 % avec le biais de 0,35 des le pack 1 (regle d'avant). Cartes distinctes au pack 100 : 352 contre 272 (+80, +29 %). A 500 packs l'ecart est de 17 cartes (689 contre 672).
- **Garantie Full Art.** 74,2 % des joueurs ont un Full Art avant le pack 100 sans garantie, 100 % avec. Elle fournit 22,6 % de tous les Full Art tires. Sans elle, le groupe complet de 5 se termine pour 82 % des joueurs avant l'horizon, en 153 jours ; avec elle 100 %, en 69 jours.
- **Fabrication.** Sans fabriquer jamais, le groupe de 5 complet prend 118 jours (50 % finissent) : la fabrication est ce qui rend les derniers Full Art et Gold atteignables.

## Les chiffres a relire (rien n'est change)

Aucun chiffre ne casse le jeu au sens de la consigne ("tout fabricable en une semaine") : le meilleur cas du plus assidu (tout haut) finit un groupe de 13 en 43 jours calendaires et un groupe de 5 en 27. Six points a connaitre :

1. **Falaise du pack 101.** Le biais passe de 0 a 0,35 au pack 101 : la part de cartes neuves tombe de 48,6 % (10 derniers packs) a 30,6 % sur les packs 101-130. C'est une baisse de 18 points d'un coup, qui se lit sur un compteur de "nouvelles cartes" ; la regle d'avant la lissait sur toute la vie du joueur. Pas un blocage, mais un joueur qui compare le pack 99 au pack 105 le verra. (Decision de l'owner, inchangee.)
2. **Le prix de 6 400 shards du Full Art est domine par la garantie.** Revenu tardif : 9,2 shards libres par pack (packs 101 a 500). Fabriquer un Full Art coute donc 693 packs de shards, alors que la garantie en donne un tous les 100 packs et prend d'abord un manquant du groupe. La fabrication de L ne sert qu'a un Full Art hors du groupe, jamais plus vite que la garantie pour celui du groupe. Un Gold (1 500) coute 163 packs de shards, un Holo (300) 33.
3. **Les pubs reduisent les shards libres.** Les packs payes par des shards kept sont "bound" : leurs copies donnent des shards kept (qui rouvrent des packs) et non des shards libres. A 3 pubs par jour les shards libres a 500 packs passent de 4 547 (0 pub) a 3 633 (-20 %), alors que le joueur y gagne 12 jours (54 a 42). Voulu par la regle 127 ; a savoir pour le texte de la FAQ si elle parle de "shards des pubs".
4. **Le jeu d'attente pese peu.** A 3 rounds et 80 % : 12 shards par jour, soit 0,12 fabrication de Standard par jour (8 jours pour un Standard). A 50 % et 2 rounds : 5 shards par jour. Il ne change aucun resultat du tableau (bruit).
5. **La semaine d'accueil donne 15 packs et 250 shards libres en 7 jours joues** (3 Standard fabricables). Le premier craft (100 shards) devient possible au jour 3 (50 shards) et jour 5 (100 shards de plus) : l'attente sans rien a depenser de C3 (minute 5) disparait pour qui revient, mais pas pour le joueur d'un seul jour : a 6 packs il a 7 shards et 29 cartes sur 1 050.
6. **Queue du classeur.** A 500 packs 8 % des cartes sont neuves, et environ 4 % au-dela : le classeur complet n'est pas un objectif atteignable sans fabrication, et la fabrication seule ne l'atteint pas non plus (4 229 shards libres a 500 packs pour 360 cartes manquantes dont les plus cheres coutent 1 500 et 6 400). Ce n'est pas un defaut du contrat, c'est l'ampleur du catalogue.

## Portes (gates)

Voir la section "Gates" en fin de fichier (remplie apres les mesures).

## Requests to ORCH

1. **Vitest ne voit pas ce test.** `vitest.config.ts` ne liste que `src/**/*.test.ts`. Le test de la lane est `apps/quiz/scripts/cards/upgrade-1-sim/sim.test.ts`, lance avec `node_modules/.bin/vitest run --config scripts/cards/upgrade-1-sim/vitest.config.mts` (7 tests, 1 s). Pour qu'il tourne dans la suite complete, ajouter dans `vitest.config.ts` (fichier de H0/ORCH) une entree d'inclusion : `'scripts/cards/upgrade-1-sim/sim.test.ts'` dans la liste `light`. Sans cette ligne la preuve reste complete mais manuelle. `tsc` verifie deja le fichier (le `tsconfig` inclut `**/*.ts`).
2. Copier `docs/design/cards/upgrade-1/sim/out.txt` dans "Claude outputs" a la fin (consigne).

## Points ouverts

- La structure du catalogue (36 groupes, tailles de groupes, echelles d'editions) est supposee. Si un export donne la vraie liste de sujets par groupe et par edition, remplacer `SHAPE` et `buildCatalog()` dans `sim-core.ts` : le reste de la chaine est inchange. Les comptes par rarete sont les vrais.
- Missions de la semaine et recompenses de sets non modelisees (environ 2 packs et 25 shards par semaine) : elles rapprocheraient un peu tous les temps (non mesure).
- Le pack du groupe tire les cartes 2 et 4 dans le groupe avant le biais ; l'ordre exact de 132 apres le biais n'est pas fixe par le contrat (une carte du groupe deja possedee peut etre remplacee par le biais). Effet attendu faible.
- Le tirage des cartes de groupe utilise la regle de moitie manquante via `applyDupBias` mais pas l'option `owned` de `drawKcPack` (le serveur n'envoie pas non plus `owned` a `planKcPack`).

## Gates (mesures)

- `node_modules/.bin/tsc --noEmit -p .` depuis `apps/quiz` : propre (0 erreur, le moteur et le test sont verifies).
- `build-lock.sh run cu1-g-vitest -- vitest run src/lib/kpopcards src/lib/cards` : 116 fichiers, 1 569 tests passes, 2 ignores (deja ignores avant), 0 echec (`simulation.test.ts` compris).
- `vitest run --config scripts/cards/upgrade-1-sim/vitest.config.mts` : 7 tests passes.
- Deux lancements de `run.mts` (graine par defaut) : `out.txt` et `out.json` identiques octet pour octet (`cmp`).
- `git diff -U0 46733eb | grep '^+' | grep -n $'\xe2\x80\x94\|\xe2\x80\x93\|\xe2\x80\xa6'` : rien.
- `o1-owner-guard.mjs --agent CARDS` : ok.
