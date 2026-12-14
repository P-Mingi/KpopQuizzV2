# KQ-FIX-1 : rapport ORCH (2026-12-13)

Lot B du brief `docs/challenge/2026-12-13/brief-worker.md`, spec `prototypes.md`. Branche `o1/kq-fix-1`, commit seulement, rien de poussé.
Aucune écriture en base : les deux fichiers SQL sont pour le propriétaire.

## En bref

- 8 correctifs livrés dans l'ordre P8, P9, P5, P7, P4, P6, P3, P10, un commit chacun, plus 4 suivis et 4 commits de ligne (détail plus bas).
- Avant le déploiement, le propriétaire applique `KQ-FIX-1-P3.sql`, puis `KQ-FIX-1-P10.sql`. Sinon trois hubs gardent un line-up faux et les liens vers les 5 nouvelles pages Name them all mènent à une 404.
- Décision du propriétaire du 13/12 (P10) : les 11 membres manquants sont insérés actifs, mineurs compris, sans date de naissance. La ligne 5 du contrôle V-K2 passera donc en KO.
- Les captures à 390 px restent en local, hors git (raison en section Captures).

## Base et gates

- Base : `o1/cm` 03c58d2 (main 5b5dfc7 + COMMUNITY-1), et non main. La ligne KQFIX est ouverte en 0c6a70d. [Verifie] `git log`
- Lint : `npm run lint` ne marche pas. Next 16.2.1 a retiré `next lint` et le dépôt n'a pas de config ESLint. Gate de remplacement : tsc, vitest du périmètre, puis build kpop (le build finit par check:trace). [Verifie]
- Chaque item : tsc 0, tests du périmètre, build kpop rc 0, traced 0, trace-guard OK (665 entrées). Logs dans `~/kpq-o1/evidence/kq-fix-1/build-*.log`. [Verifie]
- Suite complète :
  - après P3 : 941 fichiers, 16 819 tests verts, 4 ignorés ;
  - après P10 : 939 fichiers verts et 3 attentes à corriger (voir P10), puis les zones concernées repassées vertes (59 et 191 fichiers). [Verifie] `~/kpq-o1/evidence/kq-fix-1/p3-vitest2.log`, `p10-vitest.log`
- Les deux seules alertes de build sont les mêmes à chaque build : racine de workspace inférée, et repli de police Big Shoulders. Rien de neuf. [Verifie]

## Commits

| Commit | Ligne | Objet |
|---|---|---|
| 0c6a70d | ORCH | ligne KQFIX dans OWNERSHIP.json |
| 97952e9 | KQFIX | P8 |
| 6a96c09 | KQFIX | P9 |
| 5443c0e | KQFIX | P5 |
| ad13072 | ORCH | KQFIX possède aussi `e2e/ux-v1/p4.spec.ts` (P7) |
| 61c7dda | KQFIX | P7 |
| 53e91ff | KQFIX | P4 |
| ae1c29b | KQFIX | P6 |
| e81a71a | F0 | ligne KQFIX dans LANES.md et dans contract.test.ts (manquait depuis 0c6a70d) |
| 2e3e3a7, a626627, 5c1dd56, 74f4857 | KQFIX | suivis de P8, P5, P4, P7 trouvés par la suite complète |
| 50b8ccd | KQFIX | P3 |
| c500f52 | ORCH | réécriture name-all de next.config.ts (ORCH possède ce fichier), pour P10 |
| 445c82c | KQFIX | P10 |

Correction : le message de P5 dit "No __o1_kpop_tree__ snapshot changes". C'est faux. P5 ajoute une quiz du groupe dans `quiz-page` et `quiz-page-mixed` ; les snapshots sont réécrits dans a626627, avec la raison. [Verifie]

## Les correctifs, une métrique chacun

**P8. Pas de scroll latéral à 390, score compact, initiales.**
- La cause réelle des initiales était `name.slice(0,2)` ("I.", "J-"). Les tuiles passent par `groupInitials`, qui ne garde que les lettres et les chiffres. [Verifie] `apps/quiz/src/components/group/ux-v1/member-tiles.tsx:48`, `apps/quiz/src/lib/ux-v1/p1/format.ts:100`
- Le suivi 2e3e3a7 garde les chiffres ("2NE1" donne "2N", "Series 3" donne "S3"). [Verifie]
- Métrique : le test e2e du mot long passe de 749 px à 390 px de large. Le bord droit du bouton son passe de 390 à 370. [Verifie] e2e doors-390, 12/12

**P9. /daily habillé du kit ux-v1.**
- Mêmes mots, même titre, même meta. [Verifie] `apps/quiz/src/app/(site)/daily/page.tsx:55`, `:73`
- Métrique : scrollWidth 390 à 390 px ; titre, H1, meta, JSON-LD et canonical identiques à la prod. [Verifie]
- La section des 7 derniers jours n'est pas sur o1-dev (moins de 3 dailies passés). [Suppose] son rendu

**P5. L'écran de fin commence par "Next {group} quiz".**
- [Verifie] `apps/quiz/src/components/quiz/ux-v1/results.tsx:183`, `:262`
- Métrique : le haut du bouton passe de 1059 px à 634 px (o1-dev, partie simulée, aucune écriture). [Verifie]

**P7. Plus de percentile inventé.**
- "Perfect score", "First play of this quiz", et un percentile à partir de 30 parties. [Verifie] `apps/quiz/src/lib/quiz/beat-line.ts:15`, `:22`, `apps/quiz/src/components/quiz/ux-v1/quiz-run.tsx:348`
- Métrique : part des résultats "You beat X%" sur des quiz de moins de 30 parties : 100 % avant (repli `?? 50`), 0 après. [Verifie] tests
- Plancher : le brief dit 30. La règle 4.3 du skill SEO dit 200 pour un percentile sur une page indexable. L'écran de résultat est client seulement, j'ai suivi le brief ; les quiz de niveau gardent 200. [Verifie]

**P4. Les quiz courts ne passent plus devant.**
- Badge "Mini quiz" sous 5 questions. Le quiz du haut du hub est le plus joué parmi ceux de 7 questions ou plus. [Verifie] `apps/quiz/src/lib/quiz/mini-quiz.ts:11`, `:13`, `apps/quiz/src/components/group/ux-v1/hub.tsx:237`
- Métrique (o1-dev, 758 quiz publiés) : quiz du haut de hub sous 7 questions, 11 avant, 6 après. Mini quiz en page 1 de Most played : 1 avant, 0 après. [Verifie] p4-metric
- La colonne `question_count` peut dériver après une modification par le créateur. Un trigger demanderait du SQL, hors périmètre. [Suppose] dérive rare
- Vu en passant : la liste "Popular" du hub commence encore par le mini quiz. Le brief ne le demande pas.

**P6. Limite de parties et temps impossibles.**
- 30 parties par 10 min par joueur, 300 par adresse, au moins 1 s par question. [Verifie] `apps/quiz/src/lib/quiz/play-guard.ts:19-22`, `apps/quiz/src/app/api/quiz/[id]/play/route.ts:76`
- Métrique (o1-dev) : 20 des 28 parties chronométrées sont sous 1 s par question (71,4 %, des tests de dev). Leur temps passerait à null : la partie compte toujours, mais elle sort du hall of fame. Le top 10 du hall of fame change sur 3 des 20 quiz les plus joués. [Verifie] `apps/quiz/src/lib/quiz/play-guard.ts:45`, `apps/quiz/src/app/api/quiz/[id]/play/route.ts:80`
- Le compteur vit par instance (Fluid réutilise les instances) : c'est un frein aux rafales, pas un quota exact. [Verifie] en-tête de play-guard.ts
- La clé par adresse a besoin de `NET_IP_HASH_SALT` sur kpopquiz, déjà lu par beacon et report. [Suppose] la variable existe

**P3. Line-ups à jour sur les hubs, i-dle, la réponse ENHYPEN.**
- Vraie source des faux line-ups : les tuiles et le nombre de membres d'un hub lisent `games.content` du jeu name_all_members, une copie écrite à la main en avril 2026. Ce n'est pas `name-all/server.ts`, comme la spec le supposait. [Verifie] `apps/quiz/src/lib/db/queries/group-hub.ts:63`, `apps/quiz/src/lib/groups/lineup.ts:10`
- Le hub NCT 127 est `/nct-quiz` (group 1012 = slug nct). [Verifie]
- i-dle : sources Wikipedia et Wikidata Q51885404, lues le 13/12. [Verifie] `apps/quiz/src/lib/groups/renamed.ts:17`, `apps/quiz/src/lib/seo/official-name.ts:7`, corrections du 13/12 dans `apps/quiz/src/app/(site)/editorial-policy/corrections.ts:17`
- Recherche par "gidle" et "(G)I-DLE". [Verifie] `apps/quiz/src/app/api/search/route.ts:116`
- Départ de Heeseung : Sports Kyunghyang du 10/03/2026, notice de l'agence. [Verifie]
- Métrique (o1-dev) : les 17 jeux des groupes qui ont des idols correspondent tous aux idols actives. Membres affichés : NCT 9 à 8, ENHYPEN 7 à 6, NewJeans 5 à 4. [Verifie]
- URLs à comparer avant et après : `/nct-quiz`, `/enhypen-quiz`, `/newjeans-quiz`, `/g-i-dle-quiz`, `/q/enhypen-debut-and-beyond-quiz`.

**P10. Name them all pour ILLIT, CORTIS, KATSEYE, BABYMONSTER, Hearts2Hearts.**
- Line-ups sourcés : Wikidata (P527 sans date de fin) et l'article Wikipedia anglais sont d'accord sur chaque membre, lus le 13/12. ILLIT 5, CORTIS 5, KATSEYE 6, BABYMONSTER 7, Hearts2Hearts 8. Les QID sont récupérés par programme, jamais tapés. [Verifie] `~/kpq-o1/evidence/kq-fix-1/p10/lineups.json`
- Les tables d'orthographes ne contiennent que les noms de scène et leur hangul, jamais de nom de naissance. Le hangul de CORTIS vient de l'article coréen (rev 42948286). [Verifie] `apps/quiz/src/lib/name-all/spellings.ts:31`, `:41`
- Une page n'apparaît que si la base a exactement le line-up sourcé : jamais "Name all 4 ILLIT members". [Verifie] `apps/quiz/src/lib/name-all/server.ts:63`
- "Named first most often" est une stat par membre. Elle est cachée tant qu'un membre a moins de 18 ans ou n'a pas de date en base. Seul un booléen sort de la lecture, les dates restent en base. [Verifie] `apps/quiz/src/lib/name-all/roster.ts:51`, `apps/quiz/src/lib/name-all/server.ts:66`, `:109`
- Copie de page : "Stage names and Hangul both count". [Verifie] `apps/quiz/src/app/(site)/name-all/[group]/page.tsx:54`, rendu par un test jetable : ILLIT a la copie nouvelle, BTS garde l'ancienne
- SEO :
  - les 5 pages démarrent en noindex,follow, hors sitemap, faute d'impressions (règles 1.2 et 1.3) ; [Verifie] `apps/quiz/src/lib/seo/demand-gate.ts:21`
  - ligne TARGETS.md et son double dans `apps/quiz/src/lib/seo/targets.ts:39` (llms.txt gagne la ligne du type de page) ;
  - réécriture dans `apps/quiz/next.config.ts:179` ; [Verifie]
  - sitemap-hygiene OK (947 URLs, seules twice et ive y figurent parmi les pages Name them all) ;
  - indexabilité OK sur l'échantillon plancher (34 pages, partiel annoncé) ;
  - orphans et metadata-dupes non lancés : ils parcourent les 947 URLs sur un serveur de dev, et aucune page de P10 n'entre au sitemap.
- Liens entrants : /kpop-games (les 5), l'article des générations (4 des 5, pas KATSEYE), la page blind test du groupe (vu pour CORTIS), et le bloc des autres groupes de chaque page Name them all. [Verifie] HTML du serveur de dev pour les trois premiers ; [Suppose] le dernier, car il demande une page rendue
- Métrique : 5 pages jouables de plus après le SQL, 22 au lieu de 17. Sur o1-dev, les 5 répondent 404, car ces groupes n'y ont aucune ligne idols. [Verifie]
- "Which member are you" pour ces groupes : bloqué. Le générateur `apps/quiz/scripts/fetch-wma-rosters.mjs` ne couvre que les groupes qui ont des `personality_profiles` (du contenu à écrire), et il lit un `.env.local`. rosters.json n'est pas changé.

## Attentes de test changées exprès

- P8 :
  - `a0.test.ts:213` et `nav-v12.test.ts:30` : "/u/someone" n'allume plus "You" ;
  - `p1.test.ts` : "2N" et "S3".
- P5 : ordre dans `passerelles.test.ts`.
- P7 :
  - `e2e/ux-v1/p4.spec.ts` : une partie parfaite affiche "Perfect score" ;
  - la regex de `beat-line.test.ts` contenait des tirets littéraux, maintenant échappés (74f4857).
- Snapshots d'arbre réécrits avec leur raison :
  - hub-v11/v12 : "J-" devient "JH" (P8) ;
  - quiz-page : une quiz du groupe en plus (P5) ;
  - home et quizzes-page : badge Mini quiz (P4).
- P10 :
  - `sitemap-v12.test.ts` : 17 pages deviennent 22 ;
  - `demand-gate.test.ts` : 15 rétrogradées deviennent 20, avec un test pour les 5 nouvelles ;
  - `nav-v12.test.ts` : fixture 17 devient 22 ;
  - `legacy-urls.test.ts` : name-all-babymonster a maintenant une page.
- Aucun check-*.mts, aucune baseline ni aucun ratchet touché.

## SQL pour le propriétaire

Ordre :
1. sauvegarde ;
2. `docs/pending-migrations/KQ-FIX-1-P3.sql` ;
3. `docs/pending-migrations/KQ-FIX-1-P10.sql` ;
4. les lignes `-- Verify` de chaque fichier ;
5. merge et déploiement.

Chaque fichier : un bloc DO, refus entre 23:50 et 00:30 UTC, une seconde exécution sans effet, un fichier `.rollback.sql`. Les deux sont testés sur PGlite. Les nouvelles clés de cache (v2) rendent la première lecture après le déploiement fraîche.

- P3, 8 lignes Verify :
  - idol 74 (Taeil) inactive ;
  - groups g-i-dle nommé i-dle ;
  - question 3 du quiz ENHYPEN : réponse 6, avec la source ;
  - les 3 jeux nettoyés ;
  - une table de sauvegarde pour le rollback.
  - Gardes : chaque ligne doit encore être celle lue le 13/12, sinon rien n'est écrit.
- P10, 6 lignes Verify :
  - comptes par groupe attendus : ILLIT 5, CORTIS 5, KATSEYE 6, BABYMONSTER 7, Hearts2Hearts 8 ;
  - lignes ajoutées (notice) : actives, needs_review, sans date ;
  - deux entity_sources par ligne ;
  - aucune personne en double ;
  - 0 dans Kpopdle.
  - Test sur l'état de la spec (4, 3, 5, 4, 3) : 11 lignes ajoutées, une seconde exécution n'ajoute rien, le rollback garde une ligne déjà référencée.
  - Ce fichier ne contient aucune date de naissance. [Verifie] grep
- Décision du propriétaire, 2026-12-13 : lignes actives malgré les 6 mineurs (CORTIS 2, BABYMONSTER 1, Hearts2Hearts 3) et l'absence de date. Conséquences :
  - V-K2 ligne 5 ("aucune idol active mineure ou sans date") lira KO avec 11 ;
  - Kpopdle reste propre : sa vue demande une idol relue et majeure (`docs/pending-migrations/multisite/launch/L20-l1-kpopdle-view.sql:94`) ;
  - les pages membres Verse, derrière connexion, listeront ces lignes avec le nom de scène seulement. [Verifie]

## Requêtes prod (lecture seule, à lancer par le propriétaire)

P10, top 10 des groupes par parties sur 30 jours. La base o1-dev n'a que 28 parties dans la fenêtre (dernière le 2026-10-29), inutilisable. Retirer la ligne `site_id` si la colonne manque.

```sql
select g.slug, count(*) as plays_30d
from public.plays p
join public.quizzes q on q.id = p.quiz_id
join public.groups g on g.id = q.group_id
where p.created_at >= now() - interval '30 days'
  and q.site_id = 'kpop'
group by g.slug
order by plays_30d desc
limit 10;
```

P6, part des parties chronométrées sous 1 s par question sur 30 jours :

```sql
select count(*) as timed,
       count(*) filter (where time_taken_seconds < total_questions) as under_1s_per_question
from public.plays
where time_taken_seconds is not null and created_at >= now() - interval '30 days';
```

## Questions au propriétaire

1. `/games/name-all/name-all-babymonster` (URL avec clics) va vers `/babymonster-quiz` (décision du 2026-11-09, `apps/quiz/src/lib/seo/legacy-urls.ts:209`). Le successeur exact existe maintenant (règle 9.4). Faut-il garder le hub ou passer à `/babymonster-name-all-members` ? Rien n'est changé. [Verifie] `legacy-urls.ts:226` lit cette table en premier.
2. Apink : la seule photo Commons plus récente est sous "License review needed", donc non adoptée. La photo de 2016 (6 personnes) reste.
3. Le rôle Discord "(G)I-DLE" et les titres de quiz écrits par les créateurs ne sont pas renommés (le rôle doit correspondre au serveur, et les titres sont le texte des créateurs).
4. La politique `idols_public_read` montre `birth_date` des lignes actives à la clé anon. C'était déjà le cas avant ce lot ; les lignes de P10 n'ont pas de date. [Verifie] avec la clé anon sur o1-dev

## Captures à 390 px

Elles sont en local, dans `~/kpq-o1/evidence/kq-fix-1/p3` à `p10`, 34 PNG au total, avant et après, prod et o1-dev. Elles ne sont pas commitées : certaines montrent du contenu de joueurs, et la capture P6 montre une date de naissance dans le bloc "Did you know" (règle : jamais de date dans un fichier suivi).

Principales :
- `p8/quiz-header-before-390.png`, `p8/quiz-header-after-390.png` ;
- `p9/daily-before-390-prod.png`, `p9/daily-after-390.png` ;
- `p5/end-before-390.png`, `p5/end-after-390.png` ;
- `p7/end-*-390.png` ;
- `p4/illit-hub-390.png` ;
- `p3/*-before-390-prod.png` et `p3/*-after-390.png` ;
- `p10/twice-name-all-after-390.png`, `p10/illit-name-all-404-before-sql-390.png`, `p10/kpop-games-390.png`.

La page Name them all d'un des 5 groupes n'est pas capturable avant le SQL. [Suppose] même rendu que la page twice, même gabarit.
