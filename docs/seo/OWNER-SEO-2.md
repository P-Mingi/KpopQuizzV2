# SEO-2 : les clics et les décisions du propriétaire

Ce que SEO-2A et SEO-2B laissent au propriétaire, dans l'ordre, avec la condition écrite pour que rien ne soit rempli sans elle. Chaque ligne cite l'identifiant de l'audit (A1 à A7) ou de la relecture (R1, R2, et S2B pour la vérification de SEO-2B).

## Dans l'ordre : le fil de tous tes clics

1. **Tout de suite**, sans attendre aucune fusion : section 0 (les exports E1 à E14 de Search Console, le rapport Generative AI G7, le test en direct et la demande d'indexation de bunnyverse.org B4-01, le renvoi des trois sitemaps de bunnyverse.org A3-02).
2. **Avant la fusion de SEO-2A** : section 1.
3. **Après le déploiement de SEO-2A** : section 2.
4. **SEO-2B, à fusionner à partir du jeudi 3 décembre, avant le dimanche 20 décembre** : sections 5 et 6 (avant la fusion, puis le jour de la fusion avec le renommage CORTIS, puis après le déploiement).
5. **Quand tu veux après le déploiement de SEO-2A** (rien n'attend ces deux-là) : l'interrupteur du plancher de qualité (A7-06) et la décision sur les pages dérivées restantes (A7-05), section 3.

## 0. Tout de suite : les mesures et Search Console (A1, A5, A3, A4)

Aucun agent ne peut faire ces clics : ils demandent ton compte Search Console, Bing ou Vercel. Rien n'est à coder.

### 0.1 Les exports Search Console E1 à E14 (A1, section 4)

Search Console, propriété kpopquiz.org, Performances, Résultats de recherche, type de recherche Web. Dates : Comparer, Personnalisé, du 24 au 25 novembre 2026 contre du 17 au 18 novembre 2026 (les mêmes jours de la semaine). À partir du 2 décembre : « Comparer les 7 derniers jours à la période précédente » (25 novembre au 1er décembre contre 18 au 24 novembre) et, comme Google le conseille, la semaine après la fin de la mise à jour principale contre la semaine avant son début (25 novembre au 1er décembre contre 3 au 9 novembre). Exporte chaque onglet (Exporter, CSV) et envoie les fichiers, ou dépose-les dans `docs/seo/` avec la date. Règle de prudence (A1-01) : E1 à E6 maintenant, puis de nouveau le 29 novembre et le 2 décembre.

| Étape | Export | Si le résultat est | Cela veut dire |
|---|---|---|---|
| E1 | Sans filtre : onglets Requêtes, Pages, Pays, Appareils | Position en baisse sur beaucoup de requêtes de tête (kpop quiz, illit quiz, cortis quiz, bts quiz), impressions stables | Remaniement de la mise à jour principale (hypothèse a) |
| | | Impressions en baisse surtout sur les requêtes illit et cortis, le reste stable | Retombée de la demande (d) |
| | | Un nouvel ensemble de requêtes à mauvaise position, avec beaucoup d'impressions | Effet de mélange : la position moyenne baisse sans vraie perte |
| E2 | Filtre Page = URL exacte `https://kpopquiz.org/`, onglet Requêtes | « kpop quiz » en baisse de position | Perte de classement de l'accueil : la mise à jour principale, ou (si seul l'accueil bouge) le changement de l'accueil ; alors A1-07 |
| | | « kpop quiz » à la même position, CTR en baisse | Changement de l'extrait ou de la page de résultats : regarde E12 et E7 |
| E3 | Filtre Requête = exacte « kpop quiz », onglets Pages, Appareils, Pays | Une deuxième URL de kpopquiz.org apparaît, ou alterne avec l'accueil | Concurrence interne (/quizzes ou une page /q/) |
| E4 | Filtre Page contient « illit » (puis « cortis »), onglet Requêtes | Impressions en baisse de 25 % ou plus à position égale | Retombée de la demande après les MAMA (d) |
| | | Impressions stables, position en baisse | Mise à jour principale (a) |
| E5 | Filtre Requête = exacte « babymonster quiz », puis « illit quiz », puis « katseye quiz », onglet Pages | Deux URL avec des impressions, des positions éloignées, l'une monte les jours où l'autre baisse | Cannibalisation : A1-05 et A4-08 (BABYMONSTER, section 5, point 1), A1-02 (KATSEYE) |
| | | Deux URL aux impressions proches et aux positions voisines | Double affichage (bon) : rien à faire |
| E6 | Filtre Pays = États-Unis, onglet Dates, du 16 novembre à la dernière date | Clics des États-Unis en baisse du 26 au 29 novembre, les autres pays stables | Thanksgiving (e) : du bruit |
| E7 | Le rapport Generative AI (point 0.2 ci-dessous), onglet Pages | Impressions dans l'IA en hausse pour / ou /articles/kpop-generations-explained depuis le 20 novembre | Un bloc IA au-dessus des résultats prend les clics : le CTR baisse à position égale |
| E8 | Filtre Page : les URL qui ne contiennent pas « /q/ », hors accueil ; puis les URL qui contiennent « /q/ » (deux exports) | Les trois groupes (accueil, hubs, /q/) baissent de la même façon | Effet sur tout le site : la mise à jour, pas le lancement |
| | | Seul l'accueil (et les hubs avec la carte Kpopdle) baisse | La mise en page du lancement est en cause : A1-07 |
| E9 | Propriété bunnyverse.org, Performances, 7 derniers jours, onglet Requêtes, filtre Requête contient « quiz », puis « kpop » | Des impressions pour « kpop quiz » ou « {groupe} quiz » | Concurrence entre les deux domaines (f) : dis-le à ORCH |
| E10 | Inspection de l'URL `https://kpopquiz.org/`, « Afficher la page explorée », HTML | Dernière exploration après le 23 novembre 18:51 UTC, et « Daily game » dans le HTML | Google a vu le nouvel accueil : un effet limité à l'accueil est possible depuis cette date |
| E11 | Paramètres, Statistiques sur l'exploration : état de l'hôte, temps de réponse moyen, par réponse, du 20 au 27 novembre | Un pic d'erreurs 5xx ou de temps de réponse | Une cause technique (aucune n'est visible dans les erreurs Vercel) |
| E12 | Google, déconnecté, fenêtre privée : « kpop quiz », « illit quiz », « cortis quiz », « katseye quiz » | L'extrait de l'accueil tiré du texte « Daily game » ou « KpopCards » ; un nouveau bloc AI Overview ou vidéo au-dessus | L'extrait ou la mise en page des résultats explique une partie du reste |
| E13 | Bing Webmaster Tools, kpopquiz.org, Performances de recherche, 7 derniers jours contre la période précédente | Clics Bing stables pendant que Google baisse | Une cause côté Google (la mise à jour principale) : un changement du site se verrait aussi sur Bing |
| E14 | Vercel, Web Analytics, Référents google.com et bing.com, par page, par jour, du 16 novembre à aujourd'hui | Les visites venues de Google baissent sur toutes les pages d'entrée, Bing stable | Comme E13 ; et les chiffres par page et par jour que l'export Search Console n'a pas |

### 0.2 G7 : le rapport Generative AI (A5, section 3, point 1)

1. Search Console, kpopquiz.org : Paramètres, puis « Search generative AI ». Le réglage doit dire **Include**. S'il dit Exclude, les sites sont absents des AI Overviews par choix : passe-le à Include.
2. Puis Performances : ouvre « Generative AI performance », sous le rapport standard. Dates du 1er au 27 novembre 2026. Exporte par Date, puis par Page.
3. Même chose pour la propriété bunnyverse.org (Include ; ses propriétés enfants, s'il y en a, doivent dire Inherit ou Include).
4. Envoie les deux exports. Ce qu'ils disent : si les apparitions dans l'IA de / ou des hubs ILLIT et CORTIS ont sauté les 24 et 25 novembre pendant que les impressions classiques tenaient, une réponse IA au-dessus du lien prend des clics, ce qui expliquerait une partie de la baisse du CTR. C'est une hypothèse à vérifier, pas un constat. Le rapport ne donne ni clics ni requêtes.

### 0.3 B4-01 : le test en direct et la demande d'indexation de bunnyverse.org (A3, section 3 ; A4, section 8)

1. Search Console, propriété bunnyverse.org (propriété de domaine) : Inspection de l'URL sur `https://bunnyverse.org/`, « Tester l'URL en direct » (attendu : « L'URL est disponible pour Google », indexation autorisée), puis « Demander l'indexation ». Même chose pour `https://bunnyverse.org/anime`. Les deux pages étaient sur la page « Coming soon » en noindex jusqu'à l'ouverture du 23 novembre, et Google ne retire un noindex qu'en repassant (B4-01, A3-01).
2. Seulement si le test montre encore « Coming soon » : Vercel, projet fandomverse, puis projet otakuquiz : CDN, Caches, Purge, `*`, Invalidate. Puis refais le test.
3. Bing Webmaster Tools, bunnyverse.org : URL Submission pour les deux mêmes adresses.
4. Ensuite, Inspection de l'URL puis « Demander l'indexation », une dizaine par jour (le quota) : le jour 1, /daily, /kpopdle, /otakudle, /kpopcards, /anime/series, /fr/kpopdle, /otakudle/one-piece, /otakudle/dragon-ball ; le jour 2, les hubs /anime/*-quiz les plus vus.

### 0.4 A3-02 : renvoyer les trois sitemaps de bunnyverse.org

1. Search Console, propriété bunnyverse.org, Sitemaps : supprime l'ancienne entrée, puis ajoute `sitemap.xml`, `sitemap-hub.xml` et `anime/sitemap.xml`, chacun comme une entrée séparée (chacun a alors son propre état et son propre nombre de pages découvertes, ce qui montre tout de suite lequel échoue).
2. Attendu : « Opération effectuée » sous quelques jours. Un « Impossible de récupérer » qui dure plus de 7 jours alors que le test en direct répond 200 est le délai d'affichage connu d'un domaine neuf, pas une erreur.
3. Bing Webmaster Tools : ajoute le site (« Importer depuis Google Search Console »), puis envoie `https://bunnyverse.org/sitemap.xml`.

## 1. Avant la fusion de SEO-2A

1. **R1-G6, la couverture de repli de General K-pop (décision écrite).** `GENERAL_KPOP_FALLBACK_COVER` (`apps/quiz/src/lib/ux-v1/a0/general-kpop-cover.ts`, ton choix du 2026-11-04) est la couverture qu'un créateur a envoyée pour un autre quiz (« K-pop company quiz - match the group to the label ») ; sa licence n'est enregistrée nulle part, et une couverture de quiz sur les labels peut porter des logos de label (règle 6.6). Elle s'affiche sur chaque carte General K-pop sans couverture (lignes de l'accueil, /general-kpop-quiz, pages thématiques), plus dans les images de partage. Réponds par écrit, une des deux :
   - **« Je confirme »**, avec qui l'a envoyée et avec quels droits (et qu'aucun logo n'y figure) : la PR la nomme comme la seule exception connue (la ligne est prête dans `docs/o1/requests/SEO2.md`, section R1-G6) ;
   - **« Retire »** : une ligne de code (`generalKpopFallbackCover` renvoie null, la couverture typographique revient) et les cinq tests qui fixent ton choix changent sous ta demande, dans le même commit.
2. **R1-G4, le nombre de quiz OtakuQuiz sous le plancher.** Les quiz d'OtakuQuiz de moins de 5 questions passent en noindex,follow et sortent de `/anime/sitemap.xml` dès la fusion (A7-12, sans interrupteur ; ils restent jouables et liés). Lance dans l'éditeur SQL de Supabase (lecture seule) : `select count(*) from public.quizzes where site_id = 'anime' and status = 'published' and jsonb_array_length(questions::jsonb) < 5;` et donne le nombre : il remplace N dans la raison (c) du corps de la PR.
3. **A7-04, les fichiers de public/idols** : ton choix A ou B (section « A7-04 » plus bas).

## 2. Après le déploiement de SEO-2A

1. **A7-11, l'index des sitemaps.** Search Console (propriété kpopquiz.org), Sitemaps : ajoute `https://kpopquiz.org/sitemaps/index.xml` (il nomme les 8 segments : quizzes, hubs, blindtest, articles, games, pages, trivia, verse) et garde `/sitemap.xml`. Bing Webmaster Tools, Sitemaps : la même adresse. Le fichier robots.txt de kpopquiz.org la nomme déjà.
2. **R1-G8, les pages /q/ renommées (IndexNow).** Les pages /q/ dont le titre, le H1 et la description changent avec A7-01 gardent leur lastmod, donc le diff d'IndexNow ne les envoie pas. Lance la requête en lecture seule de `docs/o1/requests/SEO2.md` (section R1-G8), exporte le résultat en `retitle-quizzes.csv`, puis depuis `apps/quiz` : `npx tsx src/lib/seo/retitled-list.cli.ts --quizzes retitle-quizzes.csv > retitled-urls.txt`. Envoie le fichier une fois : par l'entrée `kpop_urls` du workflow IndexNow si ORCH l'a ajoutée, sinon dans Bing Webmaster Tools, URL Submission (colle la liste, 100 adresses au plus par envoi).
3. **A6-14, le compte périmé de /quizzes.** Search Console, Inspection de l'URL, « Tester l'URL en direct » sur `https://kpopquiz.org/quizzes` ; lis le titre rendu. Le code lit le compte en direct (`getPublicStatsOrNull`, mis en cache une heure, page en ISR d'une heure) : un titre qui dit encore « 430+ » vient d'une page en cache qui ne se régénère pas. Dans ce cas : Vercel, projet kpopquiz, Deployments, redéploie la production (ou purge le cache de /quizzes), puis refais le test en direct. Si le titre reste périmé, envoie la ligne d'erreur de `/quizzes.rsc` des Runtime Logs : un worker cherche pourquoi la régénération horaire échoue.
4. **A7-14, le sitemap de bunnyverse.org.** Vercel, projet du hub : vérifie que le déploiement de production est au niveau de la PR #254 ou après, et que `NET_CARDS` est réglé comme tu le veux. Le code liste déjà `/about` dans `/sitemap-hub.xml`, et `/kpopcards`, `/kpopcards/odds`, `/kpopcards/help` avec `NET_CARDS=1` (sans lui, ces pages répondent 404 et restent hors du sitemap). Ensuite, ouvre `https://bunnyverse.org/sitemap-hub.xml` : les 4 adresses y figurent. Aucun changement par un agent.
5. **T-11, l'erreur `not iterable`.** L'erreur `(intermediate value) is not iterable` de `/[slug]` a été durcie dans le code (lecture des comptes de l'équipe, liste de l'équipe des commentaires de groupe), sans pouvoir être fixée à une ligne sans les source maps de Vercel. Après le déploiement : Vercel, Runtime Logs ou Errors, filtre `/[slug]` et le texte `not iterable`, et confirme qu'elle cesse. Si elle continue, envoie la ligne de la pile.
6. **A7-18 (facultatif)** : Facebook Sharing Debugger, « Scrape again », sur 2 ou 3 hubs (section « A7-18 » plus bas).

## 3. Tes décisions (rien ne change sans ta réponse)

- **T-05, /daily sur kpopquiz.org.** `DAILY_HUB` est éteint sur kpopquiz.org : `/daily` répond par une redirection 307 vers le quiz du jour (une cible qui change chaque jour), et le pied de page de toutes les pages la lie (« Daily quiz »). Choisis : **allumer `DAILY_HUB=1`** sur le projet kpop (la page existe : un vrai H1, un bloc réponse, le tableau des 7 derniers quiz, un BreadcrumbList ; elle entre seule dans le sitemap et porte le cluster « daily kpop quiz » de TARGETS.md), ou **le laisser éteint** et accepter `/daily` comme un raccourci non indexé (alors les liens internes « daily » devraient viser une page stable ; dis-le et un worker les change). Rien n'a été changé par un agent.
- **A7-05, les pages dérivées restantes.** SEO-2A a rétrogradé les 39 pages dérivées à 0 clic (noindex,follow, hors du sitemap). Les 37 qui ont au moins 1 clic et moins de 300 impressions sont listées dans `docs/o1/reports/SEO2/low-demand-lists.md`, section 1. Réponds « go » ou donne les slugs à garder ; un go est une modification de `DEMAND_DEMOTED` dans `apps/quiz/src/lib/seo/demand-gate.ts`.
- **A7-06, le plancher de qualité des quiz de fans (un interrupteur, éteint).** Codé dans `apps/quiz/src/lib/seo/ugc-quality-floor.ts`, derrière `NET_UGC_FLOOR=1` sur le projet kpop (Vercel, Production). Dans l'ordre : 1. lance les deux commandes de `docs/o1/reports/SEO2/low-demand-lists.md`, section 2, et lis la liste ; 2. change un seuil dans les constantes si tu veux ; 3. charge l'export de Search Console (`--write-data`, un commit) : sans lui, seul le nombre de questions (moins de 5) peut s'appliquer ; 4. règle `NET_UGC_FLOOR=1` et redéploie. Pour l'éteindre, retire la variable. Les pages quittent l'index (noindex,follow) et le sitemap ensemble.
- **A7-06, les doublons exacts.** Les quiz de fans en double exact (même groupe, 80 pour cent des questions égales) sont fusionnés par une 301 via `QUIZ_MERGES`, pas mis sous le plancher. Les étapes : `docs/o1/reports/SEO2/low-demand-lists.md`, section 3. Aucun agent n'a fusionné : une fusion retire une URL pour de bon et demande les données de production.
- **A7-10, l'option noimageindex** (section « A7-10 » plus bas).
- **T-08, avant de lister une page de blind test traduite** (quand `LANDING_REVIEW.fr`, `es` ou `id` sera rempli). Aujourd'hui `LANDING_REVIEW` (`apps/quiz/src/lib/growth/bt-landing.ts`) vaut null pour fr, es et id : les pages traduites sont noindex, hors du sitemap, et le jeu hreflang est l'anglais plus x-default. Rien à faire tant qu'aucune relecture native n'est enregistrée. Avant de remplir `LANDING_REVIEW.fr` (ou es, id), deux conditions : 1. le HTML servi de `/fr/blind-test-kpop` dit `lang="fr"` (aujourd'hui la mise en page commune envoie `lang="en"`) ; 2. la réponse porte `Content-Language: fr` (le build du hub l'envoie déjà sur `/fr/:path*`, A3-09 ; le build kpop non, il lui faut d'abord une règle). Le test `zones.test.ts`, bloc « a reviewed French landing needs Content-Language fr first (T-08) », échoue si `LANDING_REVIEW.fr` est rempli sans cette règle. Le point 1 (lang dans le HTML) n'est pas testé : vérifie-le à la main.

## 4. Le statut des identifiants sans trace (relecture R1-G9)

- **T-05** : laissé au propriétaire (section 3, aucune modification de code).
- **T-06** : rejeté pour le fragment. Le mode du jour reste dans la requête (`?daily=quiz`) : la série (streak) le lit dans `window.location.search` (`quiz-player.tsx`, `quiz-run.tsx`, `results.tsx`), un fragment la casserait. L'audit dit lui-même que si la requête doit rester, il n'y a rien d'autre à faire, la canonique étant juste. Fait : chaque variante `?daily=` nomme l'URL propre `/q/{slug}` comme canonique, ce que fixe `daily-canonical.test.ts` (S3, A3-14). Le paramètre `from=home` reste : la mesure d'audience le lit (`lib/analytics.ts`).
- **A7-14** : le code était déjà juste ; laissé au propriétaire (section 2, point 4 : le déploiement du hub et `NET_CARDS`).
- **A6-14** : la source du compte est le cache de la page, pas son texte ; laissé au propriétaire (section 2, point 3 : test en direct, puis redéploiement ou purge).
- **A7-11** : fait dans le code (`/sitemaps/index.xml` et sa ligne dans robots.txt, commit 16d5dfb) ; l'envoi dans Search Console et Bing est ton clic (section 2, point 1).

## 5. SEO-2B, partie 1 : les têtes figées (à fusionner à partir du jeudi 3 décembre, avant le dimanche 20 décembre)

Ce que la partie 1 change pour Google, page par page, et les captures avant et après : `docs/o1/reports/SEO2/seo2b-heads/` (rendu local sur des données de test, aucune base réelle lue). Les identifiants : A1-04, A4-03 (CORTIS), A4-02, A1-06, A6-08 (les titres « (2026) » et les nombres tapés), A4-05, A4-06, A4-07, A4-09 (ILLIT, Stray Kids, BTS, SEVENTEEN), A4-14 (le mot « albums » dans la description des hubs, ENHYPEN sort de la liste), A4-11 (/quizzes), A4-13 (description de l'accueil), B4-02 (Kpopdle et Otakudle), B4-03 (les séries d'OtakuQuiz), et la suite de S5 (chaque tête de hub lit le nombre de quiz publiés de son corps).

### Avant la fusion

1. **A1-05 et A4-08, BABYMONSTER (facultatif).** L'export E5 (section 0.1) n'est pas dans le dépôt : /babymonster-quiz et /q/babymonster-quiz restent figés et inchangés. Si tu veux qu'un agent les traite : Search Console, Performances, filtre Requête exacte « babymonster quiz », onglet Pages, puis la même chose jour par jour (Comparer) ; exporte en CSV et dépose le fichier dans `docs/seo/` avec la date. Si les deux URL s'échangent (l'une monte quand l'autre baisse), A1-05 et A4-08 se font ; si elles s'affichent ensemble, rien ne change.
2. **Garder ou retenir /quizzes et l'accueil.** L'audit A4 (section 8, étape 5) conseille de ne toucher /quizzes (A4-11) et la description de l'accueil (A4-13) qu'après avoir mesuré les titres des hubs. Ton prompt les met dans SEO-2B : ils y sont, chacun dans son propre commit (`6ee1849` pour /quizzes, `c7280e5` pour l'accueil). Si tu préfères la prudence de l'audit, dis « retiens /quizzes et l'accueil » : ORCH retire ces deux commits de la PR, sans rien toucher d'autre.

### Le jour de la fusion

3. **Fusion de SEO-2B** à partir du jeudi 3 décembre 2026, et avant le dimanche 20 décembre pour retirer les titres « (2026) » d'ILLIT, aespa et TWICE.
4. **Renommer CORTIS.** Admin, groupe `cortis` : remplace le nom « Cortis » par « CORTIS ». Le code écrit déjà CORTIS dans la tête, le H1, le corps du hub et l'image de partage, avant et après ton renommage (`lib/seo/official-name.ts`, sources : Wikidata Q135668928, Wikipedia « stylized in all caps », la boutique officielle). Ton renommage corrige le reste : /cortis-trivia (page figée : son titre passe de « Cortis Trivia » à « CORTIS Trivia », c'est ton renommage qui le fait), les pages /q/ et les cartes. Facultatif : la ligne du groupe n'a pas de vrai nom de fandom aujourd'hui ; si tu renseignes `fandom_name` avec le nom officiel, vérifié dans deux sources dont une officielle ou Wikidata, le titre devient « CORTIS Quiz: N Free K-pop Tests for {fandom} » sans autre changement.

### Après le déploiement

5. **Search Console, kpopquiz.org.** Inspection de l'URL, « Tester l'URL en direct », puis « Demander l'indexation » pour /cortis-quiz, /illit-quiz, /stray-kids-quiz, /seventeen-quiz, /aespa-quiz, /twice-quiz, /bts-quiz, /enhypen-quiz (8 demandes), plus /quizzes et / s'ils sont dans la fusion.
6. **IndexNow.** Ces pages gardent leur lastmod, donc le diff d'après déploiement ne les envoie pas : lance le workflow IndexNow avec l'entrée `kpop_urls` (la liste est dans `docs/o1/requests/SEO2.md`, section SEO-2B partie 1), et pour bunnyverse.org l'entrée `hub_urls` (les pages Kpopdle et Otakudle dont le H1 change, et les hubs de séries d'OtakuQuiz dont le titre change). Sinon, Bing Webmaster Tools, URL Submission.
7. **Annotation.** Search Console, Performances : note le jour de la fusion (« titres des hubs v2 »). Après 28 jours, compare les 28 jours d'après et d'avant, page par page, et lis le taux de clic à position égale (A4 section 8, étape 4).

### Laissé pour une autre étape (rien ne change sans toi ou sans la partie 2)

- **A4-05** : la section H2 « ILLIT songs and albums quizzes » du hub est du contenu (partie 2), pas une tête.
- **A4-06** : fait dans la correction de la relecture (S2B-ADV-01), rien à faire dans l'admin. La bande de chiffres, la réponse « About » et la FAQ (et le FAQPage) du hub Stray Kids disaient « Debut 2017 », « They debuted in 2017. » et répondaient 2017 à « When did Stray Kids debut? » : elles lisaient `inception_date`, que le rafraîchissement hebdomadaire écrit depuis Wikidata (P571, la formation de 2017), alors que Wikipedia date le début officiel du 25 mars 2018 et que le fichier des générations dit 2018 (« formed in 2017 »). Le hub n'affiche plus une année de début que si Wikidata et le fichier des générations donnent la même (`sourcedDebutYear`, `apps/quiz/src/lib/seo/answer-first.ts`) ; sinon il n'en dit aucune, comme l'ouverture du hub. Même chose pour ARTMS, Dreamcatcher et PURPLE KISS. Ne corrige pas la ligne dans l'admin : le rafraîchissement remettrait P571 la semaine suivante (il n'épargne qu'un champ qui a une ligne `entity_sources` d'une autre source que Wikidata), et le code n'en a plus besoin.
- **B4-03, Frieren** : un hub de série prend son titre court seulement si la ligne de la série le porte dans ses alias (Demon Slayer et Kaguya-sama oui). Frieren n'a aucun alias enregistré (Wikidata Q98642652 a pour libellé « Frieren ») : il garde son titre long tant que les données de la série (lane K1) n'ajoutent pas l'alias.

## A7-04 : les photos de public/idols (en français, choix du propriétaire)

Fait dans SEO-2A : aucune page de kpopquiz.org ne montre plus les 211 fichiers de `apps/quiz/public/idols/` (source et licence jamais enregistrées). Les 33 groupes qui avaient une photo de groupe dans ce dossier (BTS, BLACKPINK, Stray Kids, BABYMONSTER, SEVENTEEN et 28 autres) montrent la couverture typographique ; seules restent les 59 photos Wikimedia Commons créditées (`group-photo-credits.ts`). Les visages de membres des listes "Name them all" (rangée des membres du hub) deviennent des monogrammes, et les quatre quiz de départ qui utilisaient ces photos comme réponses se jouent en texte. Une couverture de quiz qui nommerait un de ces fichiers n'est plus affichée ni enregistrée (l'admin copiait la première image d'un quiz dans sa couverture). La liste fichier par fichier, avec le groupe et les pages qui les montraient : `docs/o1/reports/SEO2/unverified-photos.md`. Aucun fichier n'a été supprimé.

Ton choix, une réponse suffit (A ou B) :

- **A. Retirer les fichiers de `public/`** (un commit qui supprime `apps/quiz/public/idols/`). Leurs adresses `https://kpopquiz.org/idols/<fichier>` répondent alors 404, et Google Images abandonne ces URL au fil de ses passages (quelques semaines). Avant : vider les lignes de la base qui les nomment encore (requêtes en lecture seule de la section 3 du rapport : les listes des jeux "Name them all", les quatre quiz de départ, les couvertures de quiz, `idols.photo_url` des pages Verse, que seuls les administrateurs voient tant que `VERSE_PUBLIC` est éteint), sinon ces endroits pointent vers des 404 (les pages publiques n'affichent déjà plus rien). Le script `apps/quiz/scripts/cards/kpopdle-photos/kpopdle-photos.mjs` lit ce dossier : il ne doit plus être lancé.
- **B. Les garder sans référence** jusqu'à la revue des photos Commons. Aucune page ne les montre, mais chaque fichier reste accessible à son adresse, et Google Images peut garder les URL déjà indexées. Rien à faire maintenant.

Dans les deux cas, la suite est la même : trouver pour les 33 groupes une photo Commons CC BY ou CC BY-SA par le circuit de revue existant (vérifiée à l'oeil, enregistrée dans `group-photo-credits.ts` et `docs/design/growth-v12/run/group-photos.json`, créditée sur /credits) ; le hub du groupe la montre alors sans autre changement.

À vérifier aussi (lecture seule, section 3 du rapport, dernière requête) : si `kpopdle-photos.mjs --publish` a été lancé, des copies de ces fichiers sont dans le stockage avec la licence "other", la case "licence vérifiée" cochée et la note "source not recorded". Kpopdle (bunnyverse.org) les montre ; /credits ne les liste pas (licence « other » : la page ne liste que les photos CC BY et CC BY-SA). Les retirer dans l'admin, onglet Photos, Idols.

## A7-10 : l'option noimageindex (non codée, ta décision)

Fait dans SEO-2A : l'image de partage d'un quiz (`/api/og/{slug}`) ne contient plus la couverture du créateur : c'est une carte texte (le titre affiché dans le H1 de la page, le nombre de questions, les couleurs du groupe, aucun logo). Le texte alternatif de la couverture et de og:image:alt devient "{titre affiché}, a {Groupe} fan quiz" ("a {Groupe} quiz" pour un quiz de l'équipe, qui n'est pas un quiz de fan). La couverture du créateur reste sur la page (procédure DMCA). Le partage depuis la page du quiz (« Partager ce quiz », « Défier un ami », « Partager ton score » : l'image Story de 1080 x 1920 et le fichier joint à « More apps ») ne contient plus la couverture non plus, ni aucune photo : sur kpopquiz.org, l'image Story et le fichier joint sont le dégradé seul, avec le titre, le score et l'adresse du site (correction R2-01). La photo Commons du groupe (CC BY ou CC BY-SA) n'y figure plus, car ces images ne dessinent aucune ligne de crédit : une photo CC BY demande son attribution sur le fichier lui-même, et une carte dessinée sur une photo CC BY-SA est une adaptation qui doit porter la licence. La page du quiz montre toujours la photo du groupe, créditée sur /credits. La carte Story du quiz "Which member" ne portait déjà aucune photo.

L'option : ajouter `noimageindex` (balise robots, "Do not index images on this page" selon Google) aux pages /q/ dont la couverture est un envoi d'un créateur ou un hôte tiers. Google Images n'indexerait plus ces images sous kpopquiz.org ; la page elle-même reste indexée et son og:image (la carte texte) n'est pas concernée.

- Pages concernées : chaque quiz publié de kpopquiz.org dont `quizzes.cover_image_url` est rempli. Leur nombre demande une lecture de la base : `select slug, split_part(split_part(cover_image_url, '://', 2), '/', 1) as host from public.quizzes where status = 'published' and site_id = 'kpop' and cover_image_url is not null order by host, slug;` (lecture seule).
- Effet de bord : ces pages ne pourraient plus apparaître dans Google Images ni avec une grande image tirée de la page ; Discover utilise l'og:image, déjà la carte texte.
- Si tu dis oui : une ligne dans `generateMetadata` de `apps/quiz/src/app/(site)/q/[slug]/page.tsx` (`robots: { index: true, follow: true, noimageindex: true }` quand la couverture est remplie), un test, et rien sur les pages de `top-clicks-freeze.ts` avant le 3 décembre (règle de prudence A1-01).

## A7-18 : l'image de partage d'un groupe

Fait dans SEO-2A : `/api/og/group/{slug}` (hubs, pages trivia et jeux d'un groupe) ne dessine plus `groups.logo_url` (un logo hébergé ailleurs) : le nom et les couleurs seulement, et un seul nombre, les quiz publiés que le hub liste (la même lecture que le hub, `getHubQuizzes`). Les compteurs `quiz_count` (qui compte aussi les brouillons) et `total_plays` ne sont plus imprimés ; un nombre que la lecture ne donne pas est omis.

La carte de partage d'un espace KpopVerse (`/api/og/verse/{slug}`) ne dessine plus de logo non plus : les initiales du groupe sur ses couleurs, et la marque KpopVerse. La page /{groupe}-trivia (non sourcée) affiche le même nombre de quiz que sa carte de partage (les quiz publiés que le hub liste), et non plus `quiz_count`.

Correction de la relecture (R1-G2, R1-G3) : ce nombre est lu par une seule fonction, `hubPublishedCount` (`apps/quiz/src/lib/seo/hub-count.ts`). Le bloc réponse de la page /{groupe}-trivia le dit aussi (il disait encore `quiz_count`), et le titre, la description et og:description de chaque hub non figé le disent maintenant, comme son corps ; un hub qui ne liste aucun quiz passe en noindex,follow, comme le sitemap le laissait déjà dehors. Les 12 hubs figés (`top-clicks-freeze.ts`) gardent `quiz_count` dans leur tête jusqu'à SEO-2B : là où le compteur et la liste diffèrent, leur tête et leur corps disent deux nombres jusqu'au 3 décembre.

Après le déploiement, rien à faire pour Google (mêmes URL d'images). Facultatif, pour les messageries : Facebook Sharing Debugger, "Scrape again", sur 2 ou 3 hubs ; Discord et X se mettent à jour seuls.

## Logos de groupe et photos de presse : retirés partout (règle 6.6)

Fait dans SEO-2A : aucun logo de groupe ne s'affiche plus sur kpopquiz.org. La vignette d'un groupe (`GroupLogo`) dessine toujours ses initiales sur sa couleur (plus de `groups.logo_url`, plus le logo BLACKPINK redessiné à la main) : pages /{groupe}-trivia (dont /cortis-trivia, page figée : seul le corps change, ni le titre ni la description), /trivia, /groups, le lecteur des quiz intégrés (/embed/q/{slug}), et les anciennes cartes. La ligne « New quizzes » de l'accueil ne prend plus le logo quand un quiz n'a pas de couverture : l'icône du type de quiz.

/news (noindex, liée depuis le pied de page) n'affiche plus les photos des articles d'allkpop, Soompi et Koreaboo (des photos de presse d'idols, sans licence pour nous) et ne télécharge plus les pages des articles pour en tirer l'image : chaque carte montre le groupe cité sur sa couleur, sinon la mascotte. Les titres, les liens et le reste de la page ne changent pas.

## Crédits des photos Commons (/credits) : à confirmer

Les 59 photos Wikimedia Commons des groupes (`group-photo-credits.ts`, CC BY ou CC BY-SA) s'affichaient sans crédit nulle part : ces licences demandent un crédit visible (règle 6.5). Ta décision CR-021 du 2026-11-02 fait de /credits le seul endroit où un crédit s'imprime, mais la page ne lisait que les photos enregistrées en base. Fait dans SEO-2A : /credits liste aussi chaque photo Commons que le site sert, section « Groups » (nom du groupe, auteur, licence avec son lien exact, page Commons), et le lien « Credits » du pied de page apparaît (dessiné par le navigateur après le chargement : le HTML servi des autres pages ne change pas). La page reste noindex et hors du sitemap. Ta note du 2026-10-06 disait « l'attribution, je m'en occupe » : si tu préfères une autre forme de crédit, dis-le et ce bloc se retire en une ligne (`app/(site)/credits/page.tsx`).

## Points vus en passant (hors du point 1, pour décision)

- La couverture de repli de General K-pop : voir la section 1, point 1 (R1-G6), une décision écrite avant la fusion.

## 6. SEO-2B, partie 2 : le contenu (même fusion que la partie 1, à partir du jeudi 3 décembre)

Ce qui change, page par page (aucune page figée ne change de tête ; aucune nouvelle URL) :
- **Chaque hub de groupe sans `seo_intro`** (A4-04) : la phrase commune (« impossible deep cuts », « N plays and counting ») est remplacée par un paragraphe propre au groupe : ce qu'est le groupe, avec seulement les faits sur lesquels sa page Wikipedia et son élément Wikidata s'accordent (les deux liens sont affichés à côté), ce que couvrent ses quiz (lu dans leurs titres), et par où commencer. ILLIT, CORTIS, Stray Kids, BABYMONSTER et SEVENTEEN reprennent les brouillons de l'audit A4, vérifiés. Un `seo_intro` que tu as écrit reste prioritaire.
- **ILLIT, CORTIS, Stray Kids, BABYMONSTER** (A6-06) : une ligne datée et sourcée dans « About » pour leur émission de fin d'année (Kohaku le 31 décembre, SBS Gayo Daejeon le 25 décembre, Golden Disc Awards les 9 et 10 janvier). Chaque ligne disparaît seule le lendemain de l'émission.
- **Accueil kpopquiz.org et accueil OtakuQuiz** (A4-15, A6-07, B4-04) : un bloc « What is KpopQuiz? » / « What is OtakuQuiz? » de 40 à 60 mots, en bas de page (le haut de page que tu as verrouillé ne bouge pas), avec le nombre de quiz du jour.
- **/articles/kpop-generations-explained** (A1-03, A4-10) : titre « K-pop Generations Timeline: When Each Gen Started », nouvelle description ; le texte ne change pas.
- **/articles/who-is-cortis** (A1-09) : titre « Who Is CORTIS? Members, Debut and Fandom Name », CORTIS partout, une source à côté de chaque fait, correction notée dans /editorial-policy.
- **/trivia** (A6-16) : titre « K-pop Trivia: Questions and Answers by Group », H1 « K-pop trivia questions and answers », un bloc réponse. Chaque page trivia sourcée renvoie vers son hub dès le premier écran (A7-09).
- **/kpop-awards-quiz** (A6-05) : titre « K-pop Awards Quiz and Year-End Shows Calendar » et un tableau sourcé des émissions de l'hiver 2026 à 2027 (MMA, MAMA, KBS, SBS, Kohaku, Golden Disc).
- **Hubs** (A1-08, A4-05) : une section « {Groupe} songs and albums quizzes » quand le hub a au moins deux quiz de chansons ou d'albums, chaque quiz lié par son propre titre ; la phrase d'ouverture nomme un quiz d'albums seulement quand son titre parle des albums ou de la discographie. Le hub possède la recherche « {groupe} discography quiz » (TARGETS.md, sa section #songs ; S2B-ADV-02) : aucune page /q/ n'est liée avec ces mots. **ILLIT et CORTIS** (A6-15, option A, celle que l'audit donne par défaut, en attendant ton choix entre A et B, point 4 plus bas) : la section « {Groupe} games » passe en premier sous l'en-tête et commence par Name them all, le blind test et Which member. **Stray Kids** (A6-09) : la section garde sa place et commence par ces trois formats.

Tes clics et décisions, dans l'ordre :

1. **Avant la fusion (facultatif), le nom de fandom de CORTIS.** L'article /articles/who-is-cortis attribue le nom « Coer » à Wikipedia (la phrase commence par « Wikipedia reports ») : c'est la seule source autorisée qu'un script a pu lire (l'annonce Weverse n° 31881 ne se lit pas sans l'application). Si tu confirmes l'annonce officielle, dis-le : la phrase peut alors l'affirmer, et tu peux aussi renseigner `fandom_name` de la ligne CORTIS (le titre du hub prend alors « for COER », partie 1).
2. **Après le déploiement, IndexNow** : la liste de `docs/o1/requests/SEO2.md`, section « SEO-2B part 2 », point 1 (tous les hubs de `/sitemaps/hubs.xml`, l'accueil, /trivia, /kpop-awards-quiz, les deux articles, les six pages trivia sourcées) par l'entrée `kpop_urls` ; `https://bunnyverse.org/anime` par `hub_urls`.
3. **Search Console, kpopquiz.org** : « Tester l'URL en direct » puis « Demander l'indexation » pour /articles/kpop-generations-explained, /articles/who-is-cortis, /trivia et /kpop-awards-quiz (4 demandes, en plus des 10 de la partie 1).
4. **Ta décision, A6-15 : option A ou B.** L'audit te laisse le choix ; l'option A, celle qu'il donne par défaut, est construite pour que la fusion n'attende pas : sur ILLIT et CORTIS, la section des jeux remonte en premier, sans nouvelle URL. Réponds « A » pour la garder, ou « B » : des pages /illit-games et /cortis-games qui font jouer sur la page même le blind test du groupe, This or That et Name them all, la section du hub réduite à une ligne « ILLIT games » (ou « CORTIS games »), et une ligne dans TARGETS.md (la règle 1.3 le permet : 988 et 839 impressions en 3 mois) ; un worker la fait. Avec A, le blind test d'ILLIT ou de CORTIS n'est pas jouable dans la page du hub (il faudrait charger le jeu sur le hub : un choix produit et de vitesse) : dis « go » si tu le veux, un worker le fait.
5. **Ta décision, A6-04 (KATSEYE)** : une page /katseye-trivia sourcée (questions et réponses avec sources) demande la lecture en base des données du groupe (`apps/quiz/scripts/sourced-trivia-refs.mts --write`) et au moins 12 faits vérifiés dans deux sources ; cette lane n'a pas accès à la base. Un worker avec accès en lecture seule peut la faire ; même chose pour /stray-kids-trivia.
6. **Contenu éditorial, A6-05** : l'audit propose un quiz Team par émission (MAMA, KBS, SBS, Kohaku, Golden Disc), publié après l'émission à partir des résultats officiels, chacun avec le lien « K-pop awards quiz ». Rien n'est publié par un agent (circuit éditorial). La ligne MBC Gayo Daejejeon manque au tableau : aucune source autorisée ne donnait sa date le 28 novembre ; ajoute-la quand MBC l'annonce.
7. **Janvier 2027** : le tableau des émissions porte « winter 2026 to 2027 » ; pour la saison suivante, un worker remplace les lignes (même fichier, `apps/quiz/src/lib/hubs/award-shows.ts`).
