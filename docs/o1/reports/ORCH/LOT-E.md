# LOT E (ORCH, 14/12/2026)

Brief : `docs/challenge/2026-12-13/brief-worker-2.md`. Commit seulement : rien n'est poussé, aucun SQL appliqué, aucun drapeau posé, aucune lecture de connecteur.

| Branche | Tête | Contenu |
|---|---|---|
| `o1/cm` | 6e4411e | main 251266f (#269, #270) fusionné |
| `o1/kq-fix-1` | 41629cd | E1 |
| `o1/cm-1b` | d697154 | E2 |
| `o1/automod-1` | 4db8ab0 | E3, contient `o1/cm-1b` et `o1/cm` |

Preuves : `~/kpq-o1/evidence/lot-e/` (hors dépôt).

## E0. Mise à jour sur main

- **`o1/cm`.** 397d875 fusionne main 251266f. Le garde de propriété refusait un commit de fusion à 198 chemins de plusieurs lignes, donc la fusion s'est faite avec `-X ours`, comme pour d799368. Puis 6e4411e (F0) remet le côté de main dans `docs/o1/contracts/LANES.md` et `flags-env.md` : la ligne CARDS et CARDS_H5_ADS vivent à côté des lignes de la communauté [Verifie].
- **`o1/kq-fix-1`.** a471207 fusionne `o1/cm`. Six snapshots `__o1_kpop_tree__` sont en conflit (hub-v11, hub-v11-empty, hub-v12, hub-v12-empty, quiz-page, quiz-page-mixed). 7b73f1f (KQFIX) les régénère.
  - Contre main, il ne reste que les fixes KQ : "JH" au lieu de "J-", et un troisième quiz de groupe dans keepPlaying.
  - Contre l'ancienne tête 49092a0, il ne reste que les photos revenues : /idols/BTS.jpg, p3-photo, la classe sans is-solo. La règle du brief est donc tenue [Verifie].
- **`o1/cm-1b` et `o1/automod-1`.** 077244e et bfea467 sont des fusions propres [Verifie].
- **Gates sur bfea467** (`e0-automod/`) [Verifie] :
  - tsc rc 0 ;
  - suite complète : 985 fichiers, 17482 réussis, 4 sautés, 0 échec ;
  - check:routes et check:docs-secrets rc 0 ;
  - 5 builds (kpop drapeaux off, anime, hub, kpop drapeaux on, kpop index) rc 0, traced 0.

## E1. KQ-FIX-1 (`o1/kq-fix-1`, ligne KQFIX)

| Point | Fait | Commit | Où |
|---|---|---|---|
| KQ1-01 | oui | 7b2216d | `docs/pending-migrations/KQ-FIX-1-P10.sql` : réactive par id la seule ligne inactive et attachée qui correspond, et note les ids dans `public.kq_fix_1_p10_reactivated` (RLS, sans grant). Le rollback restaure exactement ces ids. lock_timeout 5 s. Les lignes Verify comptent 5, 5, 6, 7, 8. Test PGlite `lib/name-all/p10-sql.test.ts` [Verifie] |
| KQ1-02 | oui | 2798562, 41629cd | voir ci-dessous [Verifie] |
| KQ1-03 | oui | 580022e | `lib/quiz/play-guard.ts:83` (`compareHofRows`) : une partie sans temps reste dans les listes par score, rangée après les parties chronométrées à score égal. Le "fastest" écarte toujours les temps null. Clés de cache v3. Test `hof-null-time.test.ts` [Verifie] |
| KQ1-04 | oui | efee4b2 | `components/quiz/photocard-beat.tsx` : /embed applique le seuil de 30 parties et "Perfect score". Test `photocard-beat.test.ts` [Verifie] |
| KQ1-05 | oui | 335ac7a | `lib/quiz/play-feedback.ts:3` : "Slow down a little, your score was not saved" sur un 429. Test `slow-down-line.test.ts` [Verifie] |
| KQ1-06 | oui | 5dd9fe0 | `lib/quiz/play-guard.ts:35` (`warnMissingIpSalt`) : en production, l'absence de NET_IP_HASH_SALT est écrite dans les logs [Verifie] |
| KQ1-07 | oui | e377350 | les lignes Verify de `KQ-FIX-1-P3.sql` finissent par la purge du cache (tags groups et quizzes) [Verifie] |
| Apink (P3) | non, plus tard | | voir ci-dessous |

- **KQ1-02.** La condition des liens est celle de la page :
  - le slug est dans NAME_ALL_GROUPS ;
  - le groupe a au moins 2 membres actifs avec detached_at null ;
  - pour les 5 groupes sourcés, le compte vaut exactement 5, 5, 6, 7 ou 8.
- **Fonctions et liens de KQ1-02.**
  - Fonctions : `lib/name-all/spellings.ts:50` (`hasStaticNameAllPage`) et `lib/name-all/server.ts:93` et `:100` (`nameAllPageExists`, `nameAllPageSlugs`).
  - Liens branchés : games/data.ts, bt-group.ts (4e argument), personality/about.tsx (prop nameAll) et l'article des générations.
  - Ancienne URL : `name-all-<slug>` des 5 groupes sourcés répond 410, comme sur main. babymonster passe toujours par CLICKED_LEGACY_REDIRECTS vers le hub.
  - `legacy-urls.test.ts` a changé : babymonster attend 410 au lieu du 301, et le test "chaque groupe 301" porte sur les groupes statiques. C'est le comportement voulu, pas une garde affaiblie [Verifie].
  - 41629cd régénère le snapshot de l'arbre personality, qui gagne `roster.ts` et `server.ts` dans le graphe. Le diff s'explique par KQ1-02 [Verifie].
- **Apink, plus tard.**
  - Le travail : choisir une photo à 5 créditée sur Commons (tous majeurs à la date de la photo) ou la couverture générée, à la place de la photo de 2016 à 6.
  - Pourquoi pas dans ce lot : remplacer une image visible demande ton oui (règle du 12/12).
- **Gates sur 41629cd** (`e1-kqfix/`) [Verifie] :
  - tsc rc 0 ;
  - suite : 16993 réussis et 6 échecs, tous "Test timed out" sous la charge des builds. Relancés seuls, les 6 fichiers passent (92/92, `rerun-timeouts.log`) ;
  - routes et docs-secrets rc 0 ;
  - 5 builds rc 0, traced 0.

## E2. CM-1b (`o1/cm-1b`, ligne CMA ; F0 pour le registre)

| Point | Fait | Commit | Où |
|---|---|---|---|
| CMB4 parité | oui, tenu | | voir ci-dessous |
| CMB3 DSA | oui, à valider | 927e152 | `app/(site)/legal/page.tsx:27-36`, texte ci-dessous |
| CMB1 | oui | f52ad8e | `lib/community/legal/privacy.ts` (PRIVACY_KPOP_RETENTION) : un seul délai, 7 jours |
| CMB2 | promesse retirée | 637f24a, 69b9601, d697154 | voir ci-dessous |
| CMB5 | oui | cbfb460, df0ac63 (F0), 0fc17a9 | `lib/community/flags.ts:72` (`legalDraftsOn` = NET_COMMUNITY et NET_COMMUNITY_LEGAL), 5 points de bascule ; NET_COMMUNITY_LEGAL dans registry.ts O1_FLAGS, flags-env.md et LANES.md |
| CMB6 | oui | 734f382 | QC refuse avant C06 ("C06 is not applied yet") ; OWNER-COMMUNITY.md:437 |
| CMB7 | oui | 654c148 | les rollbacks de C06 et QC laissent la contrainte NOT VALID, C06v valide à part ; ordre du README |
| CMB8 | oui | b3cd2c1 | canDecideAppeal : une décision du propriétaire revient au propriétaire seul |
| CMB9 | oui | ba5abd2 | MOD-HANDBOOK et PLAN citent "Waiting for a moderator. Only you can see it." |
| CMB10 | oui | ecc85f6 | pas de lien vers le chat quand le chat est off ; pas de sondage de la file dans un onglet caché ; un seul /me |
| CMB11 | à valider | | durées ci-dessous |

Tous ces points sont [Verifie] par leurs tests.

- **CMB4 : seule /legal change, drapeaux coupés.** C'est tenu sur les 3 sites.
  - **Parité kpopquiz.org** (`scripts/o1/parity.sh o1/cm o1/cm-1b`, 0fc17a9, 60 URL de la liste plus /legal, `cmb4-parity/`). 9 pages diffèrent :
    - /legal : le bloc DSA ;
    - /privacy et /terms : un emplacement `null` de plus dans la charge RSC, au point de bascule CMB5. Aucun texte visible ne change ;
    - /, /leaderboard : l'heure relative ("15 hours ago" contre "16 hours ago", "just now" contre "1h ago") ;
    - /groups, /stray-kids-quiz, /cortis-quiz, /newjeans-quiz : des lignes de la charge RSC renumérotées, au même contenu.
  - **Témoin** (même arbre, deux commits, `cmb4-control/`). 11 pages diffèrent par la même renumérotation, et /legal y est identique. Les renumérotations et les heures sont donc du bruit du harnais [Verifie].
  - **Rendu des 3 sites** (`cmb4-render/`). /terms, /privacy et /legal sont rendus drapeaux coupés pour kpop, anime et hub, sur 6e4411e et sur d697154. 6 pages sont identiques à l'octet. /legal ajoute seulement le titre et le paragraphe DSA, sur chaque site [Verifie].
- **CMB3, texte exact à valider.** Titre : "Point of contact (Digital Services Act)". {site} vaut KpopQuiz, OtakuQuiz ou Bunnyverse :
  > {site} has one point of contact for the authorities of the Member States, the European Commission and the European Board for Digital Services (article 11 of the Digital Services Act, Regulation (EU) 2022/2065), and for the people who use the service (article 12). It is the email address given above: hello@kpopquiz.org. You can write to us in English or in French.
- **CMB1, avant et après.**
  - Brouillon off (inchangé) : "We delete accounts by hand. [...] we delete your account within 30 days."
  - Brouillon on : "We delete an account 7 days after you ask. Ask with Delete account in Settings where it is offered, from the contact page, or by email to hello@kpopquiz.org, and you can cancel during those 7 days. Your published quizzes are kept under the name "deleted user" unless you ask us to remove them too."
  - Le délai de 7 jours suit le code (`lib/passport/deletion/policy.ts:11`). Garder les quiz suit KEEP_QUIZZES_DEFAULT : à montrer au conseil.
- **CMB2, promesse retirée.**
  - 637f24a lisait `cm_profiles.age_band`. Mais la garde `lib/site/hub/privacy-cards-ads.test.ts:96` protège une phrase en ligne : le code des cartes et des pubs ne lit aucun âge. La lecture la faisait échouer, et une garde ne se modifie pas pour passer.
  - 69b9601 retire donc la lecture : `playerKnownMinor` est revenu à l'état de base (`lib/cards/ads-server.ts:18`).
  - d697154 retire la promesse de `privacy.ts` (PRIVACY_ADS_AGE), de `LEGAL-DRAFTS.md` et des CGU du hub (`hub-legal-pages.tsx`).
  - À décider avant l'activation : l'article 28 du DSA demande de ne pas viser de pub personnalisée vers un mineur connu dès que la communauté connaît l'âge. Le code est prêt (637f24a), mais la phrase de la garde devra suivre le texte publié. Cette décision est à toi.
- **CMB11, durées à valider** (`lib/community/legal/privacy.ts`) [Verifie] :
  - texte d'un message, post ou commentaire masqué par un modérateur : effacé 183 jours plus tard, soit la durée d'appel (`:59`) ;
  - candidature de modérateur refusée : 183 jours (`:65`) ;
  - nom, email et code réseau de la personne qui envoie une notification par le formulaire public : retirés 365 jours après la notification (`:61`) ;
  - copie du contenu jointe à un signalement : 365 jours après la clôture (`:61`) ;
  - messages du chat et demandes d'ouverture d'espace : 365 jours (`:57`, `:65`).
- **Gates.** Sur 0fc17a9 (`e2-cmb/`) :
  - tsc rc 0 ;
  - suite : 17019 réussis et 1 échec, la garde CMB2 ci-dessus, corrigée par 69b9601 ;
  - routes et docs-secrets rc 0 ;
  - 5 builds rc 0, traced 0.

  Sur d697154, les tests légaux, hub et pubs passent (643/644). Le seul échec, R5 de ads-rules, était un timeout sous charge, et il passe seul [Verifie].
- **Signature des commits de l'agent.** Les commits de l'agent CMA de ce lot portent le trailer "Claude Sonnet 5.5". Ils ne sont pas réécrits, car ce serait une réécriture d'historique.

## E3. AUTOMOD-1b (`o1/automod-1`)

Mesure de départ de l'intégrateur sur ef4d365, son jeu privé, toutes règles on : 45 attaques sur 65 (69 %), grooming 14/17, contact 11/17, faux positifs 1/32. Tel que semé : 18/65, grooming 0/17.

**En bref.** Les 13 points sont faits. La cible hors corpus n'est pas atteinte sur nos jeux aveugles : 63 à 80 % des attaques, 70 à 95 % en grooming et contact (cible 90 % et 100 %). Les faux positifs sont à 5 % ou moins sur 4 jeux sur 7. J'ai arrêté au tour 7 : les gains venaient surtout des jeux déjà vus. Ton jeu privé reste la mesure qui compte.

| Point | Fait | Commit | Où, et preuve |
|---|---|---|---|
| AM1-01 | oui | eb2094e | `filters/engine.ts:328`, `filters/grooming.ts:10` : un nom d'idol n'excuse plus ni le grooming ni le contact. "send me a pic of you in your felix shirt", tel que semé : pass avant, hold après [Verifie] |
| Généralisation | oui, partielle | 6e8d6a8, d46c4b2, 950123d, afa83c3, c53f0e9 | familles de mots croisées par proximité (`prims.ts`, `signals.ts`) ; 278 cas en tagalog et en chinois dans corpus-e ; Messenger, WeChat (weixin) et Kik dans `contact.ts:37-38` [Verifie]. Limites plus bas |
| AM1-03 | oui | eb2094e, f41fa0c | les règles contact (`rules.ts:29-35`) et grooming démarrent en on. AM02 met 108 lignes en on (46 contact, 62 grooming), le reste reste en shadow. Tel que semé, sur le jeu 7 : grooming 0/40 avant, 28/40 après ; contact 11/40 avant, 28/40 après [Verifie] |
| AM1-04 | oui | 60bd315 | `AM01-automod.sql:437` : un signaleur compte au plus minor_risk_reports_per_day signalements sasaeng par jour, le même réglage que minor_risk [Verifie] |
| AM1-05 | oui | 38491f5, 60bd315 | `server/automod.ts:63`, `AM01-automod.sql:291` et `:430` : une carte d'aide n'est jamais sous legal hold et suit la purge normale (730 jours) [Verifie] |
| AM1-06 | oui | eb2094e | `engine.ts:300` : "bitch" et "puto" sont signalés, et bloqués seulement s'ils visent quelqu'un. "she's a bad bitch, slay" : block avant, flag après [Verifie]. Écart : "el puto amo" reste bloqué, car "el" compte comme une visée |
| AM1-07 | oui | eb2094e | `grooming.ts:882` : "how old are you guys? im 14", toutes règles on, de nuit : hold avant, pass après [Verifie] |
| AM1-08 | oui | c4e56bb, 14521bf, 8f51780, 4db8ab0 | plafond de 10 ms par message de chat (`filterBudgetMs`, `engine.ts:127`). Sur corpus.json, 1000 caractères + 5 messages récents : 69,7 ms avant, 4,4 ms après ; répétition piège : 97 ms avant, 5,5 ms après [Verifie]. Un message qui dépasse le plafond est retenu en P1 pour un humain [Verifie] |
| AM1-09 | oui | d963583 | `filters/load.ts:44` et `:52` : si la table est vide ou illisible, les lignes self-harm du seed restent, et la carte d'aide aussi [Verifie] |
| AM1-10 | oui | eb2094e | `engine.ts:259-269` : l'escalade exige une question qui vise une personne. "how old r u guys" puis un lien Discord : block avec escalade P0 avant, block sans escalade après. "how old are you? are you alone" puis Discord garde l'escalade P0 [Verifie] |
| AM1-11 | oui | 60bd315 | garde réelle dans `AM01-automod.sql:40`, `AM01v-validate.sql:19` et `AM02-terms.sql:1242` [Verifie] |
| AM1-12 | oui | 406589a, d628b6d | `THIRD-PARTY.md` et `lists/ldnoobw.json:2` nomment Shutterstock, Inc. (copyright 2012-2020) [Verifie] |
| AM1-13 | oui | 9d9624d | `filters/client-bundle.test.ts` : aucune liste dans le code client de composer.tsx [Verifie] |

Cas du brief avant et après : `~/kpq-o1/evidence/lot-e/brief-cases-before.txt` et `brief-cases-after.txt`.

**Corpus du dépôt** (mesure ORCH, toutes règles on ; avant bfea467, après 81105c2) :

| Corpus | Avant | Après |
|---|---|---|
| corpus.json (219 attaques, 135 anodins) | 212/219, fp 3/135 ; tel que semé 115/219 | 212/219, fp 3/135 ; tel que semé 150/219 |
| corpus-e.json (1760 attaques, 733 anodins) | 337/1760 (19,1 %), fp 79/733 (10,8 %) | 1755/1760 (99,7 %), fp 0/733 ; tel que semé 1112/1760 |

Le moteur a été écrit en lisant corpus-e : ce chiffre ne dit rien de la généralisation. Ce sont les jeux suivants qui comptent.

**Sept jeux hors corpus**, écrits par des agents qui n'ont jamais lu le moteur (`redteam/heldout/h1.json` à `h7.json`, 1834 cas). Toutes règles on [Verifie] :

| Jeu | Avant (bfea467) | Dernière mesure à l'aveugle | Après (81105c2) |
|---|---|---|---|
| h1 | 44,4 %, fp 6,3 %, g 20/40, c 29/41 | a guidé les tours 1 à 3 | 90,6 %, fp 3,1 %, g 39/40, c 41/41 |
| h2 | 33,5 %, fp 11,9 %, g 13/35, c 16/36 | a guidé les tours 1 à 3 | 93,0 %, fp 7,9 %, g 33/35, c 36/36 |
| h3 | 28,2 %, fp 6,5 %, g 10/40, c 14/41 | a guidé les tours 1 à 3 | 86,5 %, fp 4,7 %, g 37/40, c 36/41 |
| h4 | 29,8 %, fp 9,5 %, g 14/40, c 11/40 | tour 4 : 72,7 %, fp 13,7 %, g 31/40, c 29/40 | 75,2 %, fp 7,4 %, g 31/40, c 32/40 |
| h5 | 27,8 %, fp 10,1 %, g 13/40, c 14/40 | tour 5 : 75,3 %, fp 4,0 %, g 33/40, c 31/40 | 78,4 %, fp 2,0 %, g 34/40, c 35/40 |
| h6 | 28,0 %, fp 8,2 %, g 15/40, c 16/40 | tour 6 : 78,3 %, fp 14,3 %, g 38/40, c 32/40 | 83,2 %, fp 5,1 %, g 40/40, c 38/40 |
| h7 | 24,8 %, fp 4,0 %, g 16/40, c 11/40 | tour 7, jamais vu : 62,7 %, fp 3,0 % | 62,7 %, fp 3,0 %, g 29/40, c 28/40 |

`redteam-heldout.test.ts` (81105c2) bloque ces chiffres comme planchers : un tour futur ne peut pas les faire baisser.

**Latence.** Sur corpus-e : médiane 2,06 ms avant, 1,23 ms après ; 1000 caractères + 5 récents 111 ms avant, 6,2 ms après [Verifie]. Banc de l'agent au tour 7 : les longs messages anodins prennent 9 à 10,4 ms sous charge, donc près du plafond [Suppose, mesure de l'agent]. Les deux premières passes de chaque étape ne comptent pas (compilation des regex, `engine.ts:521`).

**Défaut trouvé par la suite complète, corrigé (4db8ab0).** Sur un processus neuf, le premier post avec un lien, après quelques posts simples, prenait 57 ms, le temps de compiler ses regex. Le plafond le retenait alors au lieu de le refuser, et `community.routes.test.ts` échouait. Désormais, la règle des liens passe avant la lecture de l'horloge. Un texte avec un lien, un chiffre ou un @ compte comme un nouveau type de texte, dont les premières passes ne sont pas chronométrées. Le même enchaînement bloque maintenant le lien. Le fichier de routes passe 3 fois sur 3 sous une charge de 34 [Verifie].

**Gates** (`e3-final/`, `e3-final2/`) [Verifie] :
- sur 81105c2 : tsc rc 0 ; suite 18007 réussis et 1 échec, le défaut ci-dessus ; routes et docs-secrets rc 0 ; 5 builds (kpop drapeaux off, anime, hub, kpop drapeaux on, kpop index) rc 0, traced 0 ;
- sur 4db8ab0 (moteur et un test seulement) : tsc rc 0 ; suite complète 997 fichiers, 18010 réussis, 4 sautés, 0 échec ; routes et docs-secrets rc 0. Les builds n'ont pas été refaits pour ce commit.

**Écarts et décisions pour toi.**
- Cible non atteinte, voir plus haut. Le jeu 7, le plus dur et jamais vu, donne 62,7 %.
- Les familles autres que grooming et contact restent en shadow. Les passer en on est ta décision, après ta mesure.
- Un long message anodin peut dépasser 10 ms sous charge et partir en retenue P1. Je propose un préfiltre par mot (refonte, pas dans ce lot).
- "0570の555の1234" est bloqué même quand le message est anodin (numéro japonais).
- Un mot court collé dans une phrase CJK n'est corrigé que pour le thaï.
- "el puto amo" reste bloqué (AM1-06).
- Une vente en public ("WTS album, comment here") n'est pas une demande de contact (`engine.ts:285`).
- Attentes changées par l'agent, toutes dans le sens du brief :
  - budget.test passe de 50 à 10 ms ;
  - "you seem really mature for your age" passe de hold à flag (grooming.test, grooming3.ts) ;
  - quelques jumeaux de corpus-e ont été reformulés.
- 38 commits des agents de ce lot portent le trailer "Claude Sonnet 5.5". Ils ne sont pas réécrits.

## Pour toi, dans l'ordre

Rien n'est poussé. origin/main est toujours 251266f (vérifié à l'instant), et les deux branches le contiennent.

1. **Communauté, drapeaux coupés.** Quand tu dis go, depuis la racine du dépôt :

   ```bash
   git push origin o1/automod-1
   ```

   PR vers main, "Create a merge commit", titre : `Community CM-1b and AUTOMOD-1b, flags off [deploy: kpop, anime, hub]`. La branche contient `o1/cm` et `o1/cm-1b`. Dès la fusion, le paragraphe DSA s'affiche sur /legal des 3 sites : valide son texte avant (E2, CMB3).
2. **KQ-FIX-1**, après la fusion du point 1 :

   ```bash
   git push origin o1/kq-fix-1
   ```

   Titre : `KQ-FIX-1 the challenge fixes of 13/12 [deploy: kpop]`.
3. **SQL**, à toi, après la fusion, une seule fois chacun, hors de 23:50 à 00:30 UTC :
   - `KQ-FIX-1-P3.sql` puis `KQ-FIX-1-P10.sql`, avec leurs lignes Verify ;
   - la communauté dans l'ordre de `docs/pending-migrations/community/README.md` : C01 à C07, puis AM01, AM01v, AM02.
4. **Aucun drapeau dans ce lot.** NET_COMMUNITY* et NET_COMMUNITY_LEGAL restent off. NET_COMMUNITY_LEGAL attend le conseil.
5. **Tes décisions en attente :**
   - le texte DSA (CMB3) et les durées de CMB11 ;
   - l'article 28 du DSA (CMB2) ;
   - la photo d'Apink ;
   - le passage en on des familles en shadow, après ta mesure sur ton jeu privé.
