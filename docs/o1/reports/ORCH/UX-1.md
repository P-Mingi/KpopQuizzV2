# UX-1 (ORCH, 14/12/2026)

Brief : `docs/ux-review/2026-12-14/brief-worker-UX-1.md`. Pixel pour pixel depuis les prototypes A, B, C, D. Commit seulement : rien n'est poussé, aucun SQL appliqué, aucun drapeau posé, aucune lecture de connecteur.

| Branche | Tête | Contenu |
|---|---|---|
| `o1/ux-1` | e945de8 | part de `o1/kq-fix-1` (E1), contient main 251266f et les 4 lots |

Fusions dans `o1/ux-1` [Verifie] : lot D 7482c3c, lot B 075b07c, lot A 5382e14, lot C b8536f9. Puis 6e06a24 (F0, contrat des jumeaux) et e945de8 (UXC, sources du SQL T1). 56 commits au-dessus de `o1/kq-fix-1`, 334 fichiers [Verifie].

Preuves : `~/kpq-o1/evidence/ux-1/` (hors dépôt). Captures après / maquette : `docs/ux-review/2026-12-14/after/<ITEM>.png`, 40 fichiers (dossier ignoré par git), copies de `~/kpq-o1/evidence/ux-1/after/` [Verifie]. Captures brutes : `~/kpq-o1/evidence/ux-1/raw/<ITEM>/`.

Les lignes de chaque lot ont regardé chaque capture et vérifié chaque commit (tsc, dossiers vitest touchés, garde de propriété, contrôle des tirets). Ce qui suit vient de leurs rapports [Suppose, rapport de ligne], sauf ce qui est marqué [Verifie].

## Gates sur e945de8 (`gates-final/`) [Verifie]

- tsc rc 0.
- Suite complète : 1012 fichiers, 17348 réussis, 4 sautés, 1 échec. L'échec est `src/lib/cards/demo.test.ts:27` ("a changed signature") : la signature changée garde par hasard les mêmes octets (le dernier caractère base64url ne porte que 4 bits), environ une fois sur mille. Relancé seul : 3 sur 3 réussis. Le test n'est pas touché par UX-1. Une tâche à part est proposée pour le rendre déterministe.
- check:routes et check:docs-secrets rc 0.
- 5 builds sous build-lock (kpop drapeaux off, anime, hub, kpop drapeaux on, kpop index) rc 0, traced 0 (aucun avertissement "whole project was traced").
- ESLint ne tourne pas : le dépôt n'a pas de configuration ESLint.
- Aucun e2e n'a été relancé après les fusions. Les lots B (journeys, lobby-cls, overflow, ads-shards) en ont lancé sur un serveur de fixtures ; A, C et D ont modifié des specs sans les lancer.

## Lot D (ligne UXD, 16 points, fusion 7482c3c)

| Point | Commit | Ce qui change | Métrique |
|---|---|---|---|
| Q11 | a3d59e7 | champ de recherche et éditeur de questions | aucun événement de recherche |
| Q12 | 4ecbaaf | `viewportFit: 'cover'`, zones sûres | aucune ; à vérifier sur un vrai iPhone |
| Q13 | cc743fa | blind test, réponses au toucher | `trackBtRun` (`lib/tracking/bt.ts:92`) |
| Q14 | b58b088 | mode détendu | `game_start` détendu (`analytics.ts:307`) |
| Q15 | 5e10fd3 | démarrage de partie | `game_start` (`analytics.ts:307`) |
| Q16 | 0e4d5b3, 5027689 | feuille de partage de fin | `share_click` (`analytics.ts:312`), tentatives de défi |
| Q18 | d289d62 | | aucune |
| A6 | 1b7d80f, 165f2a3 | /groups ; `legacy.css` anime régénéré | aucune |
| A8 | b6dc75f | titre d'onglet "Sign in \| KpopQuiz" | aucune (page noindex) |
| IA12 | 4c812fa, 5ebf080 | blocs A à Z, `lib/groups/sort-key.ts` | aucune |
| W14 | fba8163, b130ea8 | nombres exacts, `lib/format.ts` | aucune |
| HE13 | 61cc58a | toast "Undo" de 6 s | aucune |
| A3 | ccbbe20 | interrupteur des raccourcis clavier (KpopCards et /settings) | aucune |
| W15 | 5232407 | erreurs avec action : "We could not save your score." et Retry, délai des signalements par `Retry-After` | une relance réussie écrit une partie (`play/route.ts:102`) |
| Glossaire D | a08c8c7 | /login : "The same free account on KpopQuiz and KpopCards." | aucune |
| P1 en-têtes | 6ee302b | `.ux-sec-h` sur une ligne, "See all" | aucune |

## Lot B (ligne UXB, KpopCards, fusion 075b07c)

| Point | Commit | Ce qui change | Métrique |
|---|---|---|---|
| Q3 | 59c5356 | en-tête compact jusqu'à 480 px (choix du propriétaire) | aucune |
| Q4 | 822854c | une carte invité, un bouton, "A pack every 10 min." | les réclamations de démo (`api/cards/demo/claim`) |
| Lien Sign in | d0dde00 | "I have an account. Sign in" en lien texte | aucune |
| T4 | e071f6e | le lobby réserve ses tailles au chargement ; 4 polices passent à 3 | CLS du lobby, voir plus bas |
| Q19 | 43c4f0a | "Opened with shards", compte à rebours des pubs | `api/cards/ad/claim/route.ts:35` |
| Glossaire B | e0ba6df, 3225a5a | "duplicate" et "Recycle" partout, ouverture et feuille de tri compris | `api/cards/recycle/route.ts:12` |
| e2e | 467f6e5 | correctif du test de la barre collante (attentes inchangées) | |

CLS du lobby (3 essais, avant puis après T4) : visiteur 390 de 0,0568 à 0 ; visiteur 1440 de 0,0342 à 0,0004 ; connecté 390 de 0,153 à 0 ; connecté 1440 de 0,1063 à 0,0001.

Conflit à la fusion : `__cards_upgrade_off__/shell.html` (épingle). J'ai pris la version du lot B, puis régénéré l'épingle : elle garde la rangée des raccourcis du lot D. Ensuite : 183 fichiers, 2457 tests réussis sur cards, kpopcards et contrat [Verifie].

## Lot A (ligne UXA, partie et fin de quiz, fusion 5382e14)

| Point | Commit | Ce qui change | Métrique |
|---|---|---|---|
| Q1 | e3f4869 | carte "Save my score" pour l'invité | côté serveur seulement (claim-runs) |
| Q2 | db30292 | rang et percentile sur une même base | aucune |
| Q5 | 5c6d48e | retour pendant une partie : pause et "Leave this quiz?" | 2e partie (`quiz-run.tsx:348`) |
| Q6 | ce3e6d2 | retour au toucher (pop, halo, "+1") | aucune |
| Q7 | 6cdac2d | statistiques de l'intro | aucune |
| Q8 | de5c29e | "Next quiz" jamais joué depuis 24 h (pool de 12) | 2e partie |
| Q10 | 3a5cf96 | ton selon le palier, 화이팅! | aucune |
| T2 | d01d9e2 | fin instantanée | `gameComplete` (`quiz-run.tsx:399`) dès la fin |
| T3 | 3a5fd93 | minuteur après les images, images servies plus petites (415 Ko JPEG à 52 Ko AVIF sur un exemple) | aucune |
| T8 | 80515fe | minuteur réglable, entraînement non classé, bouton Pause | `game_start` blind test (`use-run.ts:314`) |
| T10 | b852826 | hiérarchie de l'écran de jeu, anneau de 40 px dans la barre | aucune |

## Lot C (ligne UXC, navigation et recherche, fusion b8536f9)

| Point | Commit | Ce qui change | Métrique |
|---|---|---|---|
| T1 | 70d5985 | la recherche comprend surnoms, hangul et fautes | aucun événement de recherche |
| T5 | 8569a40, e7f5b74 | groupes dans la barre, "Find a group", générations | aucune |
| T7 | f00a9f2, 15023b3 | /daily devient "Today" | aucune ; DAILY_HUB est éteint en prod |
| Q9 | a4503d2 | rangée "Play {Group}" et "Also for {Group}" | aucune |
| T9 | 6a745e2 | le passeport invité montre les parties du navigateur et les garde à la connexion | claim-runs |
| Glossaire C | 2f78acd | "Blind test" en deux mots, "K-pop fandom leaderboard", onglet "Fandoms", "Your passport" | aucune |

## Ce que j'ai fait en plus (ORCH) [Verifie]

- **Contrat des jumeaux (6e06a24, F0).** Après la fusion de C, `contract.test.ts` échouait sur la ligne 22 (/search) : la recherche kpop ne charge plus `quiz-card` ni `mascot`. Je les ai retirés de la ligne 22 de `docs/o1/contracts/TWINS.md` et `twins.json`, avec une note. 96 sur 96 réussis ensuite. La recherche OtakuQuiz garde l'ancien affichage : la porter à T1 reste à faire.
- **SQL des alias T1 (e945de8, UXC).** `docs/pending-migrations/UX-1-T1-aliases.sql` : un seul bloc DO, refus entre 23:50 et 00:30 UTC, RLS en lecture seule, idempotent, 47 lignes, aucune date de naissance. La ligne C l'avait écrit sans réseau. J'ai comparé chaque ligne à l'API Wikidata (29 éléments, libellés et alias) et au texte des 13 articles Wikipédia anglais, hors titres de références. Les 29 QID sont les bons groupes et les 47 lignes sont attestées. 4 sources sont corrigées : le hangul de NCT, ITZY et RIIZE est dans l'intro Wikipédia, pas dans Wikidata, et (여자)아이들 est un alias Wikidata. Le test PGlite `ux1-t1-aliases-sql.test.ts` et `src/lib/search` : 49 sur 49.
- **Contrat des routes.** T9 ajoute un GET à `/api/claim-runs`. `docs/o1/contracts/routes.md` ne liste pas les routes kpop une à une et la liste blanche kpop est inchangée, donc pas de ligne ajoutée. Ligne proposée par UXC : `/api/claim-runs | GET (read only) | unclaimed plays of the proven browser; empty without the nq_anon cookie; private, no-store`.

## Écarts restants contre les maquettes

- **Partout :** l'épaisseur des icônes reste à 2 contre 1,5 dans le kit. Les valeurs de la maquette sont gardées sur le kit quand elles diffèrent, sauf pour le H1 du leaderboard, ses onglets (38 px contre 40) et le haut de Q9, où le kit est gardé (lot C).
- **A :**
  - T3 n'est fait ni pour le blind test ni pour le classé (minuteur sur l'événement "playing").
  - Pas de largeur de 360 px : l'ajouter à `next.config` changerait tous les srcset du site.
  - Pas de file d'attente des sauvegardes (elle demande du SQL).
  - "Play again" est gardé en Q1, la formulation SEO en Q7, et la casse majuscule du lecteur legacy en Q10.
- **B :**
  - Le catalogue n'est pas chargé à la demande (35 fichiers l'utilisent).
  - Les textes de la tuile pub sont laissés à E-tuile-pub.
  - La page des conditions dit encore "Extra copies".
- **C :**
  - "Fandom war" reste à 6 endroits (`passport.tsx:140`, `pins.tsx:77`, `settings.tsx:431`, `rules.tsx:83`, `p5/view.ts:94`, méta /verse/community).
  - "blindtest" en un mot reste ailleurs (fichiers du lot A, bandeau de l'accueil, `notifications.ts:214`).
  - Le renommage KpopCards "Quiz of the day" est bloqué par l'épingle `__cards_upgrade_off__`.
- **D :**
  - Q12 n'est pas vérifié sur un appareil.
  - Le toast de HE13 peut chevaucher sur une page courte.
  - La rangée de A3 passe sur 2 lignes dans le panneau KpopCards de 300 px.
  - L'espacement sous les en-têtes de P1 reste à 20 px (14 dans le prototype).
- **Analytics :** aucun événement de recherche, de bascule de minuteur ni d'origine de connexion. La métrique de T1 (recherches sans résultat) ne peut pas être suivie sans un nouvel événement.

## Décisions pour le propriétaire

1. Appliquer `UX-1-T1-aliases.sql` dans le SQL Editor, après la fusion. Puis revalider le tag de cache `group-aliases` ou attendre 10 minutes.
2. W15 : une relance après une sauvegarde écrite mais sans réponse peut compter la partie deux fois. L'XP ne double pas. Le vrai correctif demande une colonne d'id de partie avec un index unique, donc du SQL.
3. Les textes inventés par les lignes, faute de maquette :
   - "(practice, not ranked)" et "Back to ranked" (T8) ;
   - les textes de Pause en FR, ES et ID (T8) ;
   - la ligne "Your passport" sur /me ;
   - "Keyboard shortcuts (1 to 4, Enter)" sur /settings.
4. Ajouter une configuration ESLint, ou accepter que ce contrôle ne tourne pas.
5. Le coût de l'optimiseur d'images (T3) : les images des questions passent par `/_next/image`, ce qui compte dans le quota Vercel des transformations d'images [Suppose].
6. Allumer DAILY_HUB pour que T7 se voie en prod (drapeau, propriétaire seulement).

## Poussée (propriétaire)

`o1/ux-1` contient `o1/kq-fix-1`. Si UX-2 est validé, pousser `o1/ux-2` seul suffit : la branche contient `o1/ux-1` et `o1/kq-fix-1`, et ne coûte qu'un build par site. Sinon :

```bash
git push origin o1/ux-1
```

Titre de PR : `UX-1 pixel pass from prototypes A, B, C, D [deploy: kpop, anime, hub]` (anime à cause de `legacy.css` et des textes partagés, hub à cause de KpopCards sous `sites/[site]/(hub)/kpopcards`).
