# Rapport complet ORCH, 13 et 14 décembre 2026

Ce rapport regroupe tout le travail des deux jours : les lots du brief du 13/12, le lot E, UX-1 et UX-2. Il donne ensuite l'ordre de poussée, l'ordre des SQL, les drapeaux et toutes les décisions qui t'attendent. Le détail de chaque lot est dans son propre rapport (liens en tête de chaque section).

Règles tenues sur les deux jours [Verifie] :
- commit seulement : rien n'est poussé, et origin/main est toujours 251266f ;
- aucun SQL appliqué, aucun drapeau posé, aucune écriture en base, aucune lecture de connecteur ;
- `guard.py` intact ;
- aucun tiret long ni moyen, aucun point de suspension dans les textes du site.

## En bref

- **Tout est prêt sur deux branches locales :**
  - `o1/ux-2` contient KQ-FIX-1, UX-1 et UX-2 ;
  - `o1/automod-1` contient la communauté (COMMUNITY-1, CM-1b, AUTOMOD-1 et 1b), drapeaux coupés.

  Les deux se fusionnent sans conflit. L'arbre combiné passe tous les contrôles (voir la section 7).
- **Ma recommandation :**
  1. pousser `o1/ux-2` maintenant ;
  2. pousser `o1/automod-1` dès que tu as validé le paragraphe DSA de /legal, qui s'affiche à la fusion.
- **Ce qui ne marche pas encore :**
  - Le filtre automatique de la communauté prend 63 à 93 % des attaques sur les jeux jamais vus (cible 90 %). Ton jeu privé reste la mesure qui décide.
  - Le lint du dépôt ne tourne pas : `next lint` a été retiré de Next 16 et il n'y a pas de configuration ESLint.

## 1. Pourquoi les KpopCards et la communauté ne sont pas en ligne

- **KpopCards.** Le design 2 est dans main depuis le 14/12 au matin (#270, et #269 pour les photos revenues) [Verifie]. Ses nouveautés sont derrière 6 drapeaux serveur du projet fandomverse, éteints : `NET_CARDS_V7_OPENING`, `NET_CARDS_RHYTHM`, `NET_CARDS_AUTO_SHARDS`, `NET_CARDS_INVITES`, `NET_CARDS_COLLECTOR`, `NET_CARDS_NEW_TYPES`. Éteints, le site montre l'ouverture et le lobby d'avant.

  À faire par toi, dans l'ordre de `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md` :
  1. une sauvegarde ;
  2. les SQL 131 à 138, un par un ;
  3. `CARDS_DEMO_SECRET` ;
  4. les drapeaux, un par un, avec une vérification après chacun.

  Risque : depuis la fusion, l'aide et la page des chances annoncent déjà les nouveaux prix et la garantie Full Art. Si 132 et 133 ne sont pas appliqués, le serveur applique encore les anciennes règles. Je ne sais pas si 131 à 138 sont en production. Je peux le vérifier par une lecture seule dans Supabase, avec ton oui (pas encore donné).
- **Communauté.** Elle n'a jamais été poussée : `o1/cm`, `o1/cm-1b` et `o1/automod-1` sont locales [Verifie].

## 2. Branches prêtes [Verifie]

| Branche | Tête | Contient | Rapport |
|---|---|---|---|
| `o1/ux-2` | le commit de ce rapport | origin/main 251266f, `o1/cm` (COMMUNITY-1, drapeaux coupés), `o1/kq-fix-1` (41629cd), `o1/ux-1` (354dcd1), UX-2 | `UX-2.md`, `UX-1.md`, `KQ-FIX-1.md` |
| `o1/automod-1` | 391cc45 | origin/main 251266f, `o1/cm`, `o1/cm-1b`, AUTOMOD-1 et 1b | `LOT-E.md`, `AUTOMOD-1.md`, `CM-1b.md` (sur cette branche) |

Les rapports sont dans `docs/o1/reports/ORCH/` de chaque branche. Les preuves sont hors dépôt, dans `~/kpq-o1/evidence/` (`kq-fix-1/`, `cm-1b/`, `lot-e/`, `ux-1/`, `ux-2/`).

## 3. Brief du 13/12 : KQ-FIX-1, CM-1b, AUTOMOD-1

**KQ-FIX-1** (`o1/kq-fix-1`, rapport `KQ-FIX-1.md`). 8 correctifs, un commit et une métrique chacun [Verifie] :

| Correctif | Ce qui change | Métrique |
|---|---|---|
| P8 | pas de défilement latéral à 390 px | le mot long passe de 749 à 390 px |
| P9 | /daily dans le kit | titre, H1, meta, JSON-LD identiques à la prod |
| P5 | "Next {group} quiz" en tête de l'écran de fin | le bouton remonte de 1059 à 634 px |
| P7 | plus de percentile inventé | "You beat X%" sous 30 parties : de 100 % à 0 |
| P4 | les quiz courts ne passent plus devant | quiz du haut de hub sous 7 questions : de 11 à 6 |
| P6 | limite de parties, temps impossibles | les temps sous 1 s par question ne classent plus |
| P3 | line-ups à jour (NCT 9 à 8, ENHYPEN 7 à 6, NewJeans 5 à 4), i-dle, la réponse ENHYPEN | les 17 jeux correspondent aux idols actives |
| P10 | Name them all pour ILLIT, CORTIS, KATSEYE, BABYMONSTER, Hearts2Hearts | 22 pages jouables au lieu de 17, après le SQL |

Décision du 13/12 (P10) : les 11 membres manquants sont insérés actifs, mineurs compris, sans date de naissance.

**CM-1b** (`o1/cm-1b`, rapport `CM-1b.md`) [Verifie] :
- les alertes P0 et les mails DSA partent avec `NET_COMMUNITY` seul ;
- un appel contre une décision du propriétaire revient au propriétaire ;
- le point de contact DSA est sur /legal ;
- les brouillons de CGU et de confidentialité des 3 sites ne s'affichent qu'avec le drapeau ;
- l'entrée dans un espace n'est possible que s'il est ouvert ;
- les rollbacks sont gardés ;
- la contrainte de C06 est validée à part.

Gates : 945 fichiers, 16 865 tests, 0 échec.

**AUTOMOD-1** (`o1/automod-1`, rapport `AUTOMOD-1.md`). Mesures sur le corpus du dépôt, toutes règles on [Verifie] :
- attaques : de 59/219 à 212/219 ;
- faux positifs : de 48/135 à 3/135 ;
- contact : 48/48 ;
- grooming : 28/28.

## 4. Lot E du 14/12 (rapport `LOT-E.md` sur `o1/automod-1`)

- **E0.** main 251266f fusionné dans les 4 branches. Gates : 17 482 tests, 0 échec, 5 builds sans trace [Verifie].
- **E1 KQ-FIX-1** (7 points, KQ1-01 à KQ1-07) :
  - `KQ-FIX-1-P10.sql` réactive les lignes par id, avec un rollback exact ;
  - les liens Name them all n'apparaissent que si la page existe ;
  - une partie sans temps reste classée par score ;
  - /embed applique le seuil de 30 parties ;
  - un 429 affiche "Slow down a little, your score was not saved" ;
  - l'absence du sel d'IP est journalisée ;
  - P3 purge le cache.

  Apink est reporté : changer sa photo demande ton oui [Verifie].
- **E2 CM-1b** (11 points). Seul /legal change, drapeaux coupés, sur les 3 sites (parité et témoin) :
  - CMB1 : délai de suppression de 7 jours ;
  - CMB2 : la promesse sur les pubs aux mineurs est retirée ;
  - CMB3 : texte DSA ;
  - CMB5 : `NET_COMMUNITY_LEGAL` ;
  - CMB6 et CMB7 : gardes du SQL ;
  - CMB8 à CMB10 : appels, textes, chat ;
  - CMB11 : durées de conservation.

  [Verifie]
- **E3 AUTOMOD-1b** (13 points faits) :
  - un nom d'idol n'excuse plus le grooming ;
  - contact et grooming démarrent en on ;
  - plafond de 10 ms par message : sur 1000 caractères, de 69,7 à 4,4 ms ;
  - repli sur le seed si la table est vide ;
  - aucune liste dans le code client.

  Sur 7 jeux jamais lus par le moteur (1834 cas) [Verifie] :

| Jeu | Avant | Après |
|---|---|---|
| h1 | 44,4 % | 90,6 % (fp 3,1 %) |
| h2 | 33,5 % | 93,0 % (fp 7,9 %) |
| h3 | 28,2 % | 86,5 % (fp 4,7 %) |
| h4 | 29,8 % | 75,2 % (fp 7,4 %) |
| h5 | 27,8 % | 78,4 % (fp 2,0 %) |
| h6 | 28,0 % | 83,2 % (fp 5,1 %) |
| h7, jamais vu | 24,8 % | 62,7 % (fp 3,0 %) |

  Ces chiffres sont devenus des planchers dans `redteam-heldout.test.ts`. Gates sur 4db8ab0 : 18 010 tests, 0 échec.

## 5. UX-1 (rapport `UX-1.md`)

Pixel pour pixel depuis les prototypes A, B, C, D. 4 lignes Sonnet en parallèle, 39 points (D 16, A 11, B 6, C 6), 56 commits [Verifie].

- **D :**
  - recherche ;
  - zones sûres de l'iPhone ;
  - blind test au toucher ;
  - mode détendu ;
  - feuille de partage ;
  - /groups de A à Z ;
  - nombres exacts ;
  - toast "Undo" ;
  - erreurs avec action ("We could not save your score." et Retry) ;
  - en-têtes de section sur une ligne.
- **A :**
  - carte "Save my score" pour l'invité ;
  - rang et percentile sur une même base ;
  - pause et "Leave this quiz?" au retour ;
  - "Next quiz" jamais joué depuis 24 h ;
  - fin instantanée ;
  - images de question plus légères (un exemple de 415 Ko JPEG à 52 Ko AVIF) ;
  - minuteur réglable et Pause dans le blind test.
- **B, KpopCards :**
  - en-tête compact ;
  - une carte invité avec un bouton ;
  - "duplicate" et "Recycle" partout ;
  - CLS du lobby à 390 connecté de 0,153 à 0 [Verifie].
- **C :**
  - la recherche comprend surnoms, hangul et fautes (SQL des alias à appliquer, 47 lignes, sources vérifiées une à une) ;
  - les groupes dans la barre ;
  - /daily devient "Today" ;
  - rangée "Play {Group}" ;
  - le passeport invité garde les parties à la connexion.

Gates sur e945de8 : 17 348 tests et 1 échec sans rapport (`cards/demo.test.ts:27`, une fois sur mille). 5 builds sans trace [Verifie].

## 6. UX-2, la nouvelle page d'accueil (rapport `UX-2.md`)

Source : `docs/ux-review/2026-12-14/home/FINAL-accueil.html`. Base A "Jouer d'abord", plus la mémoire du groupe de B et le bloc Today de C.

**Sections, un commit chacune :**
1. en-tête ;
2. Today ;
3. Pick your group ;
4. Trending ;
5. All time best ;
6. New et communauté ;
7. What is KpopQuiz? ;
8. Continue et le coin du groupe ;
9. performance.

**Mes 3 corrections :**
- la moyenne du coin suit la règle du site (un quiz guess-from-clues affichait 100 % au lieu de 60 %) ;
- le sous-titre compte les jeux offerts au lieu d'un "Three" en dur ;
- la route du coin est inscrite au contrat.

**SEO** (HTML servi par le build de production) [Verifie] :
- un H1 "Play today's K-pop quiz" ;
- titre inchangé ;
- bloc de réponse de 59 mots ;
- les 21 groupes en plus dans un `<details>` fermé ;
- 63 liens internes, dont 29 hubs ;
- une seule image prioritaire : 74,8 Ko en AVIF, 82,4 Ko en WebP, 102 Ko en JPEG de repli ;
- metadata-dupes, orphans et indexability passent sur 1249 URL.

**LCP et CLS, avant puis après**, builds de production, médiane de 5 essais [Verifie] :

| Cas | LCP avant | LCP après | CLS avant | CLS après |
|---|---|---|---|---|
| 390, 1re visite | 4236 ms | 3688 ms (-13 %) | 0 | 0 |
| 390, retour | 3680 ms | 3688 ms | 0 | 0 |
| 1440, 1re visite | 100 ms | 104 ms | 0,0001 | 0,0019 |
| 1440, retour | 108 ms | 104 ms | 0,0258 | 0,0027 |

Gates sur la tête 6474158 : tsc ; suite complète (1022 fichiers, 17 381 tests, 0 échec) ; 5 builds ; check:trace [Verifie].

**Métrique à suivre :**
- La part des visiteurs qui lancent une partie depuis l'accueil (`game_start` avec `from=home`). Elle sous-compte aujourd'hui : seul le bouton du quiz du jour porte `from=home`.
- Le taux de 2e partie. Aucun événement ne le mesure encore. Deux petits ajouts sont proposés dans `UX-2.md`.

## 7. Contrôle de l'arbre combiné (`o1/automod-1` + `o1/ux-2`)

Fusion à blanc (`git merge-tree`) : aucun conflit, base commune `o1/cm` 6e4411e [Verifie]. L'arbre combiné a été contrôlé dans un worktree jetable, sans branche ni commit gardé (`~/kpq-o1/evidence/ux-1/gates-finalcheck/`) :

- tsc rc 0.
- Suite complète : 1072 fichiers, 18 494 tests réussis, 4 sautés, 0 échec.
- check:routes et check:docs-secrets rc 0.
- 5 builds :
  - kpop drapeaux off, anime, hub et kpop index passent du premier coup : rc 0, trace-guard OK, 0 "whole project was traced".
  - kpop avec les drapeaux communauté allumés a d'abord échoué sur la police Google Big Shoulders, introuvable en mode hors ligne (`next/font/google`). C'est l'erreur déjà vue au 1er build de CM-1b. Relancé seul : rc 0, trace-guard OK (`build-kpop-on-rerun.log`).

Conclusion : les deux branches peuvent être fusionnées dans main dans un ordre ou dans l'autre, sans conflit et sans test cassé [Verifie]. Le worktree jetable est retiré.

## 8. Poussée (toi seul, depuis la racine du dépôt)

Les deux branches contiennent origin/main 251266f et se fusionnent sans conflit, dans un ordre ou dans l'autre [Verifie].

1. **Maintenant :**

   ```bash
   git push origin o1/ux-2
   ```

   PR vers main, "Create a merge commit". Titre : `KQ-FIX-1, UX-1 and the new kpopquiz.org home [deploy: kpop, anime, hub]`.
   - Cette branche contient `o1/kq-fix-1` : plus besoin de pousser `o1/kq-fix-1` ni `o1/ux-1`.
   - Elle contient aussi le code de COMMUNITY-1 (`o1/cm`), drapeaux coupés.
2. **Après ta validation du texte DSA :**

   ```bash
   git push origin o1/automod-1
   ```

   Titre : `Community CM-1b and AUTOMOD-1b, flags off [deploy: kpop, anime, hub]`. À la fusion, le paragraphe DSA s'affiche sur /legal des 3 sites.

Coût : 2 PR, soit 2 builds par site. Si tu préfères une seule PR (ta règle du 09/11), dis-le. Je prépare alors `o1/final`, qui fusionne les deux branches, et tu n'auras qu'une branche à pousser après la validation du DSA.

## 9. SQL (toi seul, SQL Editor, un fichier à la fois, jamais entre 23:50 et 00:30 UTC)

1. **Après la fusion de `o1/ux-2` :**
   1. `docs/pending-migrations/KQ-FIX-1-P3.sql`, puis ses lignes Verify ;
   2. `docs/pending-migrations/KQ-FIX-1-P10.sql`, puis ses lignes Verify ;
   3. `docs/pending-migrations/UX-1-T1-aliases.sql`, puis revalider le tag de cache `group-aliases`, ou attendre 10 minutes.
2. **Après la fusion de `o1/automod-1`**, dans l'ordre de `docs/pending-migrations/community/README.md` : C01, C02, C03, C04, C05, C06, C06v, C07, AM01, AM01v, AM02. Puis, au lancement, LC01 (et C08, LC02 si tu les veux). QC seulement après C06.
3. **KpopCards, déjà dans main :** 131 à 138, un par un (voir la section 1).

## 10. Drapeaux (toi seul, dans Vercel)

| Drapeau | Projet | Effet | Quand |
|---|---|---|---|
| `NET_KPOPDLE_HOME` | kpopquiz | Kpopdle dans Today, "0 of 3" | quand tu veux |
| `NET_CARDS_BRIDGES` | kpopquiz | la rangée KpopCards au pied de l'accueil | quand tu veux |
| `DAILY_HUB` | kpopquiz | /daily devient "Today" (UX-1 T7) | quand tu veux |
| `NET_CARDS_*` (6) | fandomverse | design 2 des cartes | après 131 à 138 |
| `NET_COMMUNITY*` | les 3 | la communauté | après C01 à AM02 |
| `NET_COMMUNITY_LEGAL` | les 3 | brouillons de CGU et de confidentialité | après l'avis du conseil |

## 11. Décisions qui t'attendent

**Communauté (lot E) :**
1. le texte DSA de /legal (CMB3), qui bloque la poussée de `o1/automod-1` ;
2. les durées de conservation (CMB11) ;
3. l'article 28 du DSA, pas de pub personnalisée vers un mineur connu (CMB2) ;
4. passer en on les familles de filtres encore en shadow, après ta mesure sur ton jeu privé ;
5. le filtre n'atteint pas la cible : h7 donne 62,7 %.

**KQ-FIX-1 :** la photo d'Apink.

**UX-1 :**
1. appliquer le SQL des alias ;
2. le double compte possible d'une partie relancée (W15 : le vrai correctif demande du SQL) ;
3. 4 textes écrits sans maquette ;
4. une configuration ESLint ;
5. le quota de l'optimiseur d'images ;
6. `DAILY_HUB`.

**UX-2 :**
1. Couvertures typographiques ou photo du groupe pour un quiz sans image. La ligne a gardé les photos, selon ta règle du 12/12. Il faut ton oui pour les remplacer.
2. La mascotte de l'en-tête en chargement différé, sur les 3 sites.
3. Le repli JPEG de l'image du jour, à 102 Ko.
4. Le toast du hub du groupe, hors lot.
5. Les deux ajouts d'analytics : un marqueur "from home" et un rang de partie.

**KpopCards :** la lecture seule dans Supabase pour savoir si 131 à 138 sont appliqués (ton oui).

## 12. Suivi

- **Tâche proposée :** rendre déterministe `src/lib/cards/demo.test.ts:27`, qui échoue une fois sur mille (une signature changée peut garder les mêmes octets). Elle n'est pas faite dans ces branches.
- **Rien ne tourne** : aucun serveur, proxy, agent ni build. Les ports 3172, 3180, 3412 et 4031 sont libres. Les dossiers `.next` sont supprimés [Verifie].
- **Worktrees gardés tant que leurs branches ne sont pas fusionnées :** `o1-ux1` (`o1/ux-1`), `o1-ux2` (`o1/ux-2`), `o1-cm1b` (`o1/automod-1`), `o1-cm` (`o1/cm`). Je les retire après tes fusions. `o1-a11y1` et `o1-ladder6` ne sont pas à moi.
- **Captures :** `docs/ux-review/2026-12-14/after/` contient 40 planches UX-1 et 9 planches UX-2 (dossier ignoré par git).
