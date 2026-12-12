# RELEASE-1 : la livraison groupée du 9 décembre 2026

**Recommandation.** Donner « GO PUSH RELEASE ». Toutes les portes qui peuvent tourner en local sont vertes sur la tête de code `5662267` (voir « Les portes »). Les portes SEO qui lisent la base tournent dans la CI de main après la fusion. Puis le SQL « avant », tes trois réglages Vercel, et « GO DEPLOY ». Tes clics, dans l'ordre : `docs/o1/OWNER-RELEASE-1.md`.

Rien n'est parti : pas de push, pas de fusion, pas de déploiement. Aucune écriture en base par un agent. Seules lectures de la base : celles de SEO-3 2.2 et 2.3, par ORCH, en lecture seule (exception de ce lot).

## Les lots

Branche `o1/release-1`, depuis main `cee6ce8`, fusions `--no-ff` dans l'ordre demandé. Après chaque fusion, `OWNERSHIP.json` et chaque JSON touché sont relus (tous valides).

| Ordre | Lot | Branche et SHA fusionné | Commit de fusion |
|---|---|---|---|
| 1 | #264 CARDS-WEEK1 | `o1/cards-week1` `3f38b17` | `a9d33f0` |
| 2 | #265 INSTA-1 | `insta-1` `100afa5` | `72fba9d` |
| 3 | INSTA-FONTS-1 | `o1/instafonts1` `b10a9c6` | `93beabf` |
| 4 | PHOTO-DATA-1 | `o1/photodata1` `4da589f` | `07cc55d` |
| 5 | ADS-KPOPQUIZ-1 | `o1/adskpop1` `e26b0dd` | `dd2c14a` |
| 6 | ADS-CARDS-1 | `o1/adscards1` `0d7d563` | `c232a17` |
| 7 | CARDS-UPGRADE-1 | `cards-upgrade-1` `b48a284` | `7bfaba4` |
| 8 | SEO-3 | `o1/seo3` `6c1478a` | `5bf565b` |
| suite | page de CU1 : 142 est le fichier de PHOTO-DATA-1 (ORCH pour CARDS) | | `f39a2ab` |
| suite | SEO-3 : le test de 2.4 typé pour tsc (ORCH pour K1) | `o1/seo3` `93c138e` | `c4db5bd` |
| suite | SEO-3 : un blind test rétrogradé reste en noindex sur le repli de la page (ORCH pour SEO2) | `o1/seo3` `aa9959c` | `5662267` |
| suite | ce rapport et ta page de clics (ORCH) | | le commit qui les porte |

### Les conflits, résolus sur la branche de livraison

- **PHOTO-DATA-1**, `catalog-sql.test.ts` : les deux côtés ajoutent une ligne à la liste des fichiers SQL (129 et 130 de CARDS-WEEK1, 142). Les deux lignes sont gardées.
- **ADS-KPOPQUIZ-1**, `OWNERSHIP.json` : les deux côtés ajoutent des chemins à CARDS. Gardés tous les deux, dans l'ordre d'ADS-CARDS-1 (`e2e/o1/ADS/**`, `docs/ads/**`, puis `flags-env.md`).
- **CARDS-UPGRADE-1**, 11 fichiers. CU1 contient déjà les patchs ADS (commit `2441fdf`).
  - Pour 9 d'entre eux, le côté livraison est identique à `2441fdf` : la version de CU1 est prise.
  - `contract.ts` : le côté livraison n'a que les formes d'avant CU1 des lignes que CU1 a réécrites. La version de CU1 est prise.
  - `catalog-sql.test.ts` : la version de CU1 est prise, avec un motif réduit aux numéros libres 139 et 140, et la ligne explicite de 142 (fichier et retour arrière). Cette ligne est plus stricte que le motif, donc le test n'est pas affaibli.
- SQL 127 est identique, octet pour octet, dans ADS-CARDS-1 et dans CU1.

## Ce que livre chaque lot (rappel)

- **CARDS-WEEK1 (#264)** : les corrections de la première semaine de KpopCards, les SQL 129 et 130 (déjà appliqués).
- **INSTA-1 (#265)** : la publication Instagram de kpopquiz.org (file, rendu, panneau d'admin, crons Meta), SQL INSTA 001 et 002 (déjà appliqués).
- **INSTA-FONTS-1** : les polices du rendu Instagram.
- **PHOTO-DATA-1** : SQL 142 et la procédure de suppression des fichiers (section 5 de son rapport).
- **ADS-KPOPQUIZ-1** : le test de la pub latérale de kpopquiz.org. Preuves refaites : tsc, 12 911 tests, builds kpop et hub, Playwright 17 sur 17 (`docs/ads/ADS-KPOPQUIZ-1-PROOFS.md`).
- **ADS-CARDS-1** : la pub récompensée de KpopCards, livrée éteinte. `NET_CARDS_ADS` et `NEXT_PUBLIC_NET_CARDS_ADS` restent non posées. Un nouveau test prouve l'état éteint de bout en bout (`ads-off-state.test.ts`, 5 tests). Preuves : 13 022 tests, builds kpop et hub, Playwright 22 sur 22 (`docs/ads/ADS-CARDS-1-PROOFS.md`).
- **CARDS-UPGRADE-1** : la grande mise à niveau de KpopCards, ses drapeaux éteints. SQL 131 à 138, puis 141 plus tard (`docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md`).
- **SEO-3** : voir la section suivante.

## ADS-CARDS-1 : les trois questions pour toi (`UNCONFIRMED_FOR_OWNER`, `apps/quiz/src/lib/cards/ads.ts:31`)

Trois noms écrits de mémoire de la documentation de Google. Aucun ne sert tant que les pubs de KpopCards sont éteintes.

1. `data-tag-for-under-age-of-consent` (ads.ts:25). « Dans ta console AdSense, l'attribut qui marque une demande pour un mineur s'appelle-t-il bien data-tag-for-under-age-of-consent ? Sinon, quel est son nom exact ? »
2. `data-adbreak-test` (ads.ts:26). « L'attribut pour afficher des pubs de test s'appelle-t-il bien data-adbreak-test, avec la valeur on ? Sinon, quel est le bon nom et la bonne valeur ? »
3. `https://fundingchoicesmessages.google.com/i/` (ads.ts:28). « Ton message de consentement Funding Choices est-il bien servi depuis cette adresse, avec le même identifiant d'éditeur, et l'as-tu publié pour bunnyverse.org ? »

SQL 127 : un seul bloc DO, 12 lignes Verify, un retour arrière. La garde L41 et 128 (lignes 93 à 102) s'arrête avec « Nothing changed » et le fichier à appliquer d'abord. Avant elle ne viennent que des lectures (existence, seconde exécution, état mélangé) : la mettre tout en haut casserait la seconde exécution sans effet. Prouvé sur PGlite (`trade-provenance-sql.test.ts`, 4 cas).

## SEO-3

- **2.1, les pages dérivées.** 6 gardées (blind test babymonster, nct-wish, newjeans ; Name them all twice, ive ; Which member ateez), 31 en noindex,follow et hors du sitemap (`DEMAND_DEMOTED`). Tests : `demand-gate.test.ts` et `seo2-linking.test.ts`. La liste des 31 adresses : `~/kpq-o1/notes/seo2/seo3-demoted-31.txt`.
  - Trouvé au contrôle de la branche de livraison : la page `/blindtest/group-<slug>` a deux chemins de métadonnées. Le chemin V12 mettait bien le noindex. Le repli, pris quand la liste des groupes jouables ne se lit pas, ne le mettait pas. La page est en ISR (une heure) : un seul accroc de la base pendant une revalidation aurait remis une page rétrogradée en index pour une heure. Cela valait pour les 80 blind tests rétrogradés, SEO-2 compris (dont bts, déjà en production).
  - Corrigé (`aa9959c`) : le repli met aussi `noindex,follow` pour un groupe rétrogradé, et rien pour un groupe gardé. Un test lance le vrai `generateMetadata` avec la lecture en échec (`demoted-fallback.test.ts`, 3 cas). Sans la correction, 2 cas sur 3 échouent.
- **2.2, les doublons.** Lecture seule, quiz publiés des groupes qui en ont au moins deux, questions repliées.
  - Aucune paire à 80 pour cent ou plus de questions et de réponses égales.
  - Deux paires de general-kpop ont 100 et 95 pour cent de consignes égales, parce que chaque question y est la même consigne d'image : name-that-album-cover et name-that-boy-group-album (10 pour cent de réponses égales), guess-the-group-from-their-lightstick-boy-groups et guess-the-group-from-their-lightstick-girl-groups (0 pour cent). Ce sont des quiz différents : une 301 enverrait vers une page qui n'est pas leur successeur (règle 9.4).
  - `QUIZ_MERGES` est donc inchangé. Si tu veux fusionner une de ces paires quand même, dis laquelle.
  - Entre 80 et 90 pour cent : aucune paire.
- **2.3, le plancher.** `quizzes.csv` (annexe B, `total_completions`, `explained`) est dans `~/kpq-o1/notes/seo2/`, hors de git. 695 quiz publiés. `explained` vaut faux partout, car la table `quiz_explanations` n'existe pas en production.
  - `Performance-Pages.csv` (export Search Console, 3 mois) n'est pas dans `~/kpq-o1/notes/seo2/`. Seule la règle (a) s'applique. Les deux commandes ne peuvent pas tourner sans lui (`--perf` est obligatoire), donc il n'y a pas de `--write-data` à commiter : `ugc-floor-search.ts` reste vide.
  - Règle (a), moins de 5 questions : **63 quiz** (42 à 3 questions, 21 à 4), aucun de Team, 6 613 parties en tout. Règle (b) : 0, faute d'export.
  - `NET_UGC_FLOOR` n'est pas posée. C'est ta décision.
  - Attention : la règle (a) ne regarde ni les clics ni les parties. Le premier de la liste a 4 441 parties, et `katseye-quiz-are-you-an-eyekon` est l'une des 15 pages à enrichir.

Les 20 plus joués de la règle (a) :

| # | Quiz | Groupe | Questions | Parties |
|---|---|---|---|---|
| 1 | are-u-a-real-gllit | illit | 3 | 4 441 |
| 2 | who-is-known-as-the-face-of-kpop | babymonster | 3 | 287 |
| 3 | do-you-know-babymon-well | babymonster | 4 | 228 |
| 4 | are-a-real-stay | stray-kids | 3 | 196 |
| 5 | blackpink | blackpink | 4 | 172 |
| 6 | illit-fan-quiz | illit | 4 | 141 |
| 7 | hearts2hearts-hard-quiz | hearts2hearts | 4 | 128 |
| 8 | txt-fan-quiz | txt | 3 | 67 |
| 9 | only-a-real-fearnot-can-pass-this | le-sserafim | 4 | 60 |
| 10 | illit-quiz-are-you-ready | illit | 4 | 58 |
| 11 | katseye-quiz-are-you-an-eyekon | katseye | 3 | 56 |
| 12 | xlov-fan-quiz | xlov | 3 | 42 |
| 13 | how-well-do-you-know-hearts2hearts | hearts2hearts | 3 | 40 |
| 14 | best-kpop-group | general-kpop | 4 | 40 |
| 15 | babymonster-quiz-will-you-pass-you-probably-will | babymonster | 3 | 38 |
| 16 | le-sserafim-fan-quiz | le-sserafim | 3 | 36 |
| 17 | are-you-a-real-xlov-fan | xlov | 3 | 35 |
| 18 | true-or-false-jennie | jennie | 4 | 35 |
| 19 | illit-quiz-are-you-a-gllit | illit | 4 | 34 |
| 20 | xlov-quiz-that-99-people-will-fail | xlov | 4 | 29 |

- **2.4, le contrôle des doublons de métadonnées** (`check-metadata-dupes.mts`, par ORCH avec ton accord, commit `654ca98`).
  - Un hôte par site : `METADUPE_SITE` (sinon `NEXT_PUBLIC_SITE_ID`, sinon kpop) donne l'origine et le chemin du sitemap. OtakuQuiz lit `/anime/sitemap.xml`.
  - Un sitemap index est suivi, ses enfants sont lus comme des sitemaps, jamais comme des pages. Une adresse sur un autre hôte est listée, jamais lue sur ce serveur.
  - Pas affaibli : un test lance le vrai script contre un faux hub. Deux pages du hub au même titre échouent toujours, une description en double entre le hub et une page anime aussi, et de même sur OtakuQuiz et kpopquiz.org.
  - L'ancien script échoue sur un hub propre (il lit `/sitemap-hub.xml` comme une page), le nouveau passe.
  - Sur le vrai sitemap de kpopquiz.org, l'ancienne et la nouvelle lecture donnent les mêmes 892 adresses.
- **2.5, T-08** : fermé sans code, avec les deux conditions d'une relecture native (`docs/seo/OWNER-SEO-2.md`, section 3).
- **2.6, la mesure des titres des hubs** : la procédure pour le 9 janvier 2027 ou après (propriété, rapport, fenêtres de 28 jours, témoin, règle garder ou revenir), `docs/seo/OWNER-SEO-2.md`, section 7.

## PHOTO-DATA-1 : la suppression des fichiers

`docs/o1/reports/CARDS/PHOTO-DATA-1.md`, section 5, après SQL 142 : un contrôle en lecture seule, puis 50 recherches dans le bucket `cards`. 63 stems, 117 fichiers à supprimer, les 18 stems de la règle des mineurs en premier (recherches 1 à 17). Pour chaque recherche : les noms exacts à supprimer, et les fichiers des photos en ligne à garder. Les noms viennent de requêtes HEAD sur les fichiers publics, sans nouvelle lecture de la base.

## Les portes, sur l'arbre combiné

Tête de code `5662267`, base main `cee6ce8`. Preuves : `~/kpq-o1/evidence/release-1/5662267/` (hors de git), avec `steps.tsv`, un journal par porte, la parité et les captures axe.

| Porte | Résultat |
|---|---|
| tsc (`NODE_OPTIONS=--max-old-space-size=7000`) | 0 erreur |
| test:unit (suite complète, sans l'enveloppe hors ligne) | 833 fichiers, 14 174 tests passés, 2 sautés, 0 échec |
| check:routes | passé, 585 routes de page joignables |
| check:docs-secrets | passé, 6 818 fichiers suivis, aucune valeur qui ressemble à un secret |
| Caractères interdits (tiret long, tiret moyen, points de suspension) | 0 ligne de texte ajoutée, 0 ligne de message de commit. Une ligne ajoutée est une classe de regex de test qui vérifie leur absence. |
| Build hub (bunnyverse.org) | 0, 77 s |
| Build anime (bunnyverse.org/anime) | 0, 78 s |
| Build kpop (kpopquiz.org) | 0, 75 s |
| Parité, hors ligne (D-025) | 29 pages sur 60 diffèrent, toutes expliquées (ci-dessous), aucune lecture de production |
| axe, pages touchées | 0 constat grave ou critique |
| check:metadata-dupes kpop, en local | passé, 64 adresses |
| Robots des 31 et des 6 (SEO-3) | 18 blind tests rétrogradés en `noindex, follow` (Googlebot et navigateur), 3 gardés sans ligne robots. Le reste : voir plus bas. |

Les builds tournent hors ligne, avec les drapeaux de production :

- partout : `NEXT_PUBLIC_UX_V1=1`, `NEXT_PUBLIC_UX_V12=1`, `NET_LAUNCH_DATE=2026-11-23` ;
- hub : `NET_INDEXING=1`, `NET_CARDS=1` ;
- anime : `NET_INDEXING=1` ;
- kpop : `DAILY_HUB=1`, `NET_QUIZ_SIDE_AD=1`, et un faux numéro de bloc pour la pub latérale, en mode test, part 100.

### La parité : les 29 différences

- **26 pages, la feuille de style seulement.** La feuille partagée de kpopquiz.org gagne des règles pour des classes nouvelles. La première est `.-mx-1`, du panneau d'admin d'INSTA-1, à la règle 111 : elle décale les suivantes.
  - Le HTML de ces pages est identique.
  - Aucune feuille globale ni la configuration Tailwind ne change. Seules les feuilles de KpopCards changent, et elles ne servent que sous `/kpopcards`.
- **/privacy** : le paragraphe d'ADS-KPOPQUIZ-1 sur le test de la pub latérale. Voulu.
- **/sitemap.xml** : bts, blackpink et stray-kids name-all-members sortent du sitemap. C'est SEO-3 2.1, voulu. Le sitemap hors ligne ne liste que 66 adresses.
- **/blindtest/group-bts** : la ligne `noindex, follow` apparaît. Hors ligne, cette page prend le repli corrigé par `aa9959c`. bts est rétrogradé depuis SEO-2. En production, la page lit la base et portait déjà ce noindex : rien ne change pour Google.
- **/bts-name-all-members** : 500 des deux côtés hors ligne (la page lit la base). Seule l'empreinte de l'erreur change d'un build à l'autre : c'est du bruit.
- Écritures refusées : `ensure_daily_debate`, refusée aux deux builds comme aujourd'hui. Aucune n'échoue.

### axe (graves et critiques, 1280 et 390 px, clair et sombre)

- 52 analyses : hub `/`, `/kpopcards`, `/kpopcards/help`, `/kpopcards/odds`, `/kpopcards/credits` ; anime `/anime` ; kpop `/`, `/about`, `/quizzes`, deux blind tests de groupe, et `/privacy`, la seule page publique de kpopquiz.org que la livraison change. 48 analyses sur `5662267`, plus les 4 de `/privacy` sur `c4db5bd` (la page n'a pas changé depuis). Les captures sont dans les preuves.
- 0 constat sur les pages que la livraison touche.
- 2 constats de contraste sur des pages qu'elle ne touche pas. Ils sont déjà sur main :
  - kpopquiz.org `/about` : sa seule différence dans la parité est la feuille partagée ;
  - la page 404 du hub (le bout de la marque dans l'en-tête), vue parce que j'ai demandé `/credits`, qui n'existe pas sur le hub.
- Je les propose en tâche séparée, pas dans cette livraison.

### Ce qui ne peut pas tourner en local, et où cela tourne

- **check:indexability, check:orphans, check:sitemap-hygiene, et check:metadata-dupes du hub et d'OtakuQuiz** lisent la base de production. Sous D-025, aucune lecture de production en local.
  - Hors ligne, les sitemaps du hub et d'OtakuQuiz répondent 503 : ils sont fermés par conception sans base.
  - La logique de 2.4 est prouvée par le test qui lance le vrai script contre un faux hub, un faux OtakuQuiz et un faux kpopquiz.org.
- **La CI.**
  - `seo-gates.yml` lance les quatre portes, avec la clé anon, au push sur main (donc à la fusion de GO DEPLOY) et chaque nuit à 04:30 UTC.
  - `tests.yml` lance test:unit et test:e2e sur la PR, dès GO PUSH RELEASE.
- **Robots des 13 autres pages rétrogradées** (9 Name them all, 4 Which member). Hors ligne, elles répondent 500 ou 404, car elles lisent la base. Le noindex de ces deux gabarits est prouvé par `demand-gate.test.ts`. Je les vérifie en production après le déploiement (4.5).
- **La pub latérale dans un vrai navigateur** : Playwright 17 sur 17 sur la branche d'ADS-KPOPQUIZ-1, et 22 sur 22 sur celle d'ADS-CARDS-1. Pas relancé sur l'arbre combiné ; le test:e2e de la CI tourne sur la PR. Je vérifie la pub en production en 4.5.

### Ce que le premier tour a trouvé, et la correction

- **tsc : 4 erreurs**, dans le test de 2.4 (le type de l'environnement propre passé au script).
  - Corrigé par `93c138e` (ORCH pour K1). Mêmes 7 cas, mêmes assertions.
- **test:unit : 2 échecs.**
  - `kpopdle-photos-script.test.ts` attend un chemin de dépôt sous `KpopQuizzV2` ou `worktrees`. Le premier arbre de travail était dans un dossier temporaire.
  - `guard.test.ts` a dépassé 5 s sous la charge.
  - Les deux passent depuis que l'arbre est sous `.claude/worktrees/o1-merge-release1`. Aucun test n'a changé.
- **Les 3 builds** refusaient le lien `node_modules` hors de la racine du dossier temporaire (Turbopack). Corrigé par le même déplacement.
- **Le contrôle des robots** a trouvé le repli sans noindex (SEO-3 ci-dessus). Corrigé par `aa9959c`, puis toutes les portes relancées sur `5662267`.

## Le SQL qui reste

Tous les autres fichiers de la livraison sont déjà appliqués : L43, CORTIS, 129, 130, INSTA 001 et 002 (section 0).

**Les règles, pour chaque fichier :**

- un seul bloc DO, à coller tel quel dans le SQL Editor de Supabase ;
- additif : aucun fichier ne supprime de données.
  - Les seuls `delete` sont dans le corps de fonctions : une carte obtenue quitte la liste de souhaits.
  - Le seul `drop` (132) remplace l'ancienne signature de `cards_open` par la nouvelle, dans le même bloc ;
- une seconde exécution ne change rien et le dit ;
- chaque fichier a son retour arrière ;
- tu l'appliques toi-même, après une sauvegarde de moins de 24 heures ;
- jamais entre 23:50 et 00:30 UTC ;
- après chaque fichier, colle ses lignes `-- Verify:` une par une. Chaque ligne dit ce qu'elle attend (`expect`). Une valeur différente : arrête-toi et dis-le.

**L'ordre :** 127, 131, 132, 133, 134, 135, 136, 137, 138, 142 avant GO DEPLOY ; 141 plus tard.

- 127 avant 131 : 131 et 132 s'appuient sur son corps.
- 142 ne dépend pas de 127 à 141. Il peut passer en premier ou en dernier.

**Les liens.** Ils sont épinglés sur la tête de code `5662267`. Ils répondent dès que la branche est poussée (GO PUSH RELEASE), et ne changent plus ensuite. Les fichiers SQL n'ont pas bougé depuis `f39a2ab`. Les lignes Verify ci-dessous sont recopiées des fichiers par un script, puis comparées aux fichiers : identiques pour les 11.

### 127-trade-provenance.sql (avant GO DEPLOY)

- ADS-CARDS-1. Shards gardés et provenance des échanges. La garde L41 et 128 est en tête des changements (lignes 93 à 102) : sans elles, il s'arrête sans rien changer.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/127-trade-provenance.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/127-trade-provenance.rollback.sql
- Lignes Verify (12), telles que le fichier les écrit :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and ((table_name = 'cards_wallets' and column_name = 'shards_kept') or (table_name = 'cards_owned' and column_name = 'bound') or (table_name = 'cards_packs' and column_name = 'bound') or (table_name = 'cards_ad_events' and column_name = 'shards'));   expect 4
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
select position('127 (trade provenance)' in prosrc) > 0 from pg_proc where oid = to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)');   expect true
select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and position('127 (trade provenance)' in prosrc) > 0;   expect 5
select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) in ('3c16d8a0b03ca9383714f53efc08110a', 'da2772fe0c9eb7ed270457bbdacf06e3', '6f1306476880efe6e5ddbd56c668f9ec', '0a18ab850409e9666bb6df1577231ea4', 'd4553e063c2e5769ab96a15f3eec601b');   expect 5
select count(*) from pg_proc where oid in (to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)'), to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)'), to_regprocedure('public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)')) and md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) in ('1ba6841b0fe3490e9768b35412399b10', '8fb9c2fd200f12cf8f10e409eff80e59', '44baeff8bcf351f9bc60df36b46e779d', 'ce0faf910c10cff74420dc41f7d15ab9');   expect 0
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) from pg_proc where oid = to_regprocedure('public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)');   expect f7cd44148d67b5cdae129678128745a1
select public.cards_ad_reward();   expect 50
select public.cards_bound_sources() = '{}'::text[];   expect true
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_open', 'cards_craft', 'cards_recycle', 'cards_admin_stats');   expect false
select has_function_privilege('service_role', to_regprocedure('public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)'), 'execute');   expect true
```

### 131-zone-and-group.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. Fuseau du joueur, jours locaux, Mon groupe. Il lui faut 127.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/131-zone-and-group.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/131-zone-and-group.rollback.sql
- Lignes Verify (10), telles que le fichier les écrit :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name in ('tz', 'tz_set_at');   expect 2
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_my_group', 'cards_starter_claims');   expect 2
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 10
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 839fd2896f7e9659c9687c3e569fe741
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_my_group', 'cards_starter_claims') and rowsecurity;   expect 2
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
select count(*) from public.cards_prefs where tz is not null;   expect 0
```

### 132-open-upgrade.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. `cards_open` à 12 arguments. Il lui faut 131 et le corps de 127.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/132-open-upgrade.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/132-open-upgrade.rollback.sql
- Lignes Verify (9), telles que le fichier les écrit :

```sql
select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)') is null;   expect t
select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)') is not null;   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'dab1e35d8f17c6bff5b6a0e0cb096128' from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)');   expect t
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect 6
select public.cards_copy_shards('L');   expect 80
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect t
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 133-craft-prices.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. Nouveaux prix de fabrication, Full Art fabricable.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/133-craft-prices.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/133-craft-prices.rollback.sql
- Lignes Verify (7), telles que le fichier les écrit :

```sql
select public.cards_craft_price('L');   expect 6400
select public.cards_craft_price('C') || ',' || public.cards_craft_price('U') || ',' || public.cards_craft_price('R') || ',' || public.cards_craft_price('SR') || ',' || public.cards_craft_price('UR');   expect 100,150,300,600,1500
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '69b2286748dce0a459320e93936102fc' from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect t
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 134-convert-once.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. La conversion unique des copies.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/134-convert-once.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/134-convert-once.rollback.sql
- Lignes Verify (9), telles que le fichier les écrit :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_convert_log';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 31dc3d72a250c3ff0cd4224672ffed4c
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '6f1306476880efe6e5ddbd56c668f9ec' from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_convert_log' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 135-welcome-week.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. La semaine de bienvenue.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/135-welcome-week.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/135-welcome-week.rollback.sql
- Lignes Verify (7), telles que le fichier les écrit :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_welcome';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 9219b937f388aefb401c728ced7242b9
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_welcome' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```

### 136-wait-game.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. Le jeu d'attente.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/136-wait-game.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/136-wait-game.rollback.sql
- Lignes Verify (7), telles que le fichier les écrit :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_wait_rounds';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect d52c3a111db7408b4977ae18de013420
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_wait_rounds' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```

### 137-invites.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. Les invitations.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/137-invites.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/137-invites.rollback.sql
- Lignes Verify (8), telles que le fichier les écrit :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_invites', 'cards_invite_uses');   expect 2
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 5
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 48e772d3735c33d1b91410957a8f3913
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_invites', 'cards_invite_uses') and rowsecurity;   expect 2
select count(*) from public.cards_invites where uses > 50;   expect 0
select count(*) from (select inviter from public.cards_invite_uses where reward in ('paid', 'pending') group by inviter having count(*) > 10) x;   expect 0
```

### 138-collector.sql (avant GO DEPLOY)

- CARDS-UPGRADE-1. Le collectionneur, liste de souhaits à 100.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/138-collector.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/138-collector.rollback.sql
- Lignes Verify (9), telles que le fichier les écrit :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred';   expect 1
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_toploaders';   expect 1
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd8c4f04e5c90bb6432f64b7ce00a9bf2' from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');   expect t
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 5
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 77e42050f22151af8e734ae94c958577
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_toploaders' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```

### 142-photo-data-1.sql (avant GO DEPLOY)

- PHOTO-DATA-1. Photo 321 refusée (BV1-0518), duos 1020 et 1165 refusés, un stem une ligne. Indépendant de 127 à 141. Après lui : la suppression à la main des fichiers (PHOTO-DATA-1.md, section 5).
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/142-photo-data-1.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/142-photo-data-1.rollback.sql
- Lignes Verify (12), telles que le fichier les écrit :

```sql
select count(*) from public.cards_photodata1_log;   expect 269 (one more per card of another type on photo 321 when 141 is applied first; fewer when a notice says a part was left alone)
select status, count(*) from public.cards_photos group by status order by status;   expect approved 351, auto 631, pending 176, rejected 281
select count(*) from (select storage_path from public.cards_photos where storage_path is not null group by storage_path having count(*) > 1) x;   expect 0
select count(*) from public.cards_photos where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null or file_focal_y is not null);   expect 0
select card_no, rarity, photo_id, in_packs from public.cards_catalog where card_no between 518 and 523 order by card_no;   expect 518 C 1376 t, 519 U 319 t, 520 R 320 t, 521 SR 322 t, 522 UR 318 t, 523 L null f
select lock_reasons from public.cards_entities where id = 'idol:chaeryeong-itzy';   expect {"L": "photo"}
select count(*) from public.cards_catalog where photo_id = 321;   expect 0
select id, status from public.cards_photos where id in (321, 1020, 1165) order by id;   expect 321 rejected, 1020 rejected, 1165 rejected
select count(*) from public.cards_catalog where in_packs;   expect 1049
select count(*) from public.cards_catalog where in_packs and photo_id is null;   expect 0
select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
select relrowsecurity, has_table_privilege('anon', 'public.cards_photodata1_log', 'select'), has_table_privilege('authenticated', 'public.cards_photodata1_log', 'select') from pg_class where oid = 'public.cards_photodata1_log'::regclass;   expect t, f, f
```

### 141-new-types.sql (après le déploiement, plus tard)

- CARDS-UPGRADE-1, lane E. Seulement à l'étape 9 de OWNER-CARDS-UPGRADE.md, après tes captures et ton choix de face, avec NET_CARDS_NEW_TYPES. Il lui faut 131 à 138.
- Lien raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/141-new-types.sql
- Retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/5662267bb2fa6c3b3a05c5366c0f37be4b38dd68/docs/pending-migrations/cards/141-new-types.rollback.sql
- Lignes Verify (20), telles que le fichier les écrit :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant';   expect 1
select count(*) from pg_constraint where conrelid = 'public.cards_catalog'::regclass and conname = 'cards_catalog_entity_rarity_part_key';   expect 0
select count(*) from pg_indexes where schemaname = 'public' and indexname = 'cards_catalog_entity_rarity_part_variant_key';   expect 1
select count(*) from pg_trigger where tgname = 'cards_variant_guard' and not tgisinternal;   expect 1
select count(*) from public.cards_catalog where variant is not null and in_packs;   expect 0
select count(*) from public.cards_catalog where variant = 'quiz' and not exists (select 1 from public.cards_quiz_answers a where a.card_no = cards_catalog.card_no);   expect 0
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_quiz_answers', 'cards_quiz_tries') and rowsecurity;   expect 2
select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name in ('cards_quiz_answers', 'cards_quiz_tries') and grantee in ('anon', 'authenticated');   expect 0
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd2492f767d02ec6d6604d47ab11100df' from pg_proc where oid = to_regprocedure('public.cards_quiz_norm(text)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '4ffe8d27261256f2b761323b3f641ce6' from pg_proc where oid = to_regprocedure('public.cards_variant_guard()');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'f8f42c8c4e76305b31185221eb3b4ab0' from pg_proc where oid = to_regprocedure('public.cards_variant_today(date, boolean)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '7593d0116850b72d4f2685df4ad5e974' from pg_proc where oid = to_regprocedure('public.cards_variant_open(integer, date, boolean)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '9d920016845441b35a46696421b91f08' from pg_proc where oid = to_regprocedure('public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect t
select count(*) from public.cards_variant_today(current_date, false);   expect 0 (the flag argument false draws nothing, whatever the day)
select count(*) from public.cards_variant_today(current_date, true) t where t.variant = 'birthday' and to_regclass('public.idol_birth_facts') is null;   expect 0 (no INSTA-1 table, no birthday card)
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
select variant, rarity, count(*) from public.cards_catalog where variant is not null group by 1, 2 order by 1, 2;   expect the counts of the notices (information)
```


## Après GO PUSH RELEASE et GO DEPLOY : ce que fait ORCH

- **GO PUSH RELEASE.**
  - Je pousse `o1/release-1` et j'ouvre la PR « RELEASE-1 [deploy: kpop, anime, hub] », sans la fusionner.
  - Je ne surveille pas la CI en boucle.
  - Un contrôle rouge se corrige en local, puis un nouveau push sur la même branche, avec ton accord.
- **Le SQL « avant ».** Quand tu écris « SQL avant ok », l'intégrateur relit les lignes Verify.
- **GO DEPLOY.**
  - La fusion se fait par un commit de fusion qui garde le titre et l'étiquette.
  - Puis je vérifie exactement un build Production par projet (`kpopquiz`, `otakuquiz`, `fandomverse`), tous READY.
- **Les contrôles de production, en lecture seule.**
  - Les pages clés répondent 200.
  - `ads.txt`, `robots.txt` et les sitemaps répondent.
  - `www.kpopquiz.org` répond 308.
  - Les 31 pages rétrogradées sont en noindex et hors des sitemaps.
  - Les 301 de `QUIZ_MERGES` répondent.
  - La pub latérale en mode test apparaît au 2e quiz à 1440 px ou plus, et pas en dessous.
- **IndexNow.** Je renvoie les 47 adresses du hub (`~/kpq-o1/notes/seo2/seo2b-hub-urls.txt`), une fois.
- **Un court rapport.**

## Points ouverts pour toi

- Les trois questions d'ADS-CARDS-1, plus haut. Elles ne bloquent rien tant que les pubs de KpopCards sont éteintes.
- `NET_UGC_FLOOR` : ton oui ou ton non sur la liste des 63 quiz.
- 2.2 : si tu veux quand même fusionner une des deux paires de general-kpop, dis laquelle.
- SQL 141 : plus tard, à l'étape 9 de `OWNER-CARDS-UPGRADE.md`.
- La mesure des titres des hubs, le 9 janvier 2027 ou après (`docs/seo/OWNER-SEO-2.md`, section 7).
