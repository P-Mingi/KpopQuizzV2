# CARDS-WEEK1 : rapport (branche o1/cards-week1)

Statut : tout est fait et verifie (voir section 7). Les deux seuls ecarts de gate sont nommes en section 7.

## 1. Fait, fichier par fichier

1. Bouton invite : `components/cards/lobby-view.tsx` (libelle "Open a free pack, no account needed" si `c.demo` et demo non utilisee, sinon inchange).
2. Pack bonus Kpopdle : voir section 4. `lib/cards/kc-open.ts`, `kc-paths.ts`, `components/cards/opening-mount.tsx`, `app/sites/[site]/(hub)/kpopcards/open/[theme]/page.tsx`, ligne "Bonus pack ready" + bouton "Open" dans `lobby-view.tsx`.
3. Heure locale (affichage seul, apres montage, Intl) : nouveaux `lib/cards/local-time.ts`, `components/cards/use-local-time.ts`, `local-reset.tsx`; `lib/cards/kc-time.ts`, `economy.ts` (restingLine), `lobby-view.tsx`, `missions-view.tsx`, `cards-faq.tsx`, `lib/kpopcards/model.ts`, `seo.ts`. Le jour du serveur reste Paris. "Paris time" n'apparait plus dans un texte joueur.
4. Heures calmes 22:00-08:00 dans la zone du joueur : `lib/cards/push-quiet.ts`, `rules.ts`, `push-client.ts` (envoie `tz`), `app/api/cards/push/route.ts` (appelle `cards_push_set_zone`), `app/api/cron/cards-push/route.ts` (la sortie globale Paris est retiree, le test de route a ete adapte, pas affaibli), SQL 129. Le commutateur d'envoi reste coupe.
5. Compteur "x of cap timer packs today" retire ; "Something shines" retire ; `pack-opening.tsx` hint "<b>{packs} packs</b> opening" et "Tap the pack to open it" ou ligne du pack dore. Lumiere coloree (warnLevel), pack dore tous les 10 et compteur Gold gardes ; commentaires mis a jour (`opening-input.ts`, `opening-plan.ts`).
6. "Done", "No new cards this time" (`pack-opening.tsx`, `mock-api.ts`, `server.ts`, `contract.ts`) ; "Open all (N)" ; "passport" remplace par "account" (lobby, missions, ranking, help-demo, kc-shell, FAQ) ; libelles 11px portes a 12.5px (`styles/cards/kpopcards.css`, `cards-opening.css`) ; raisons visibles sous les boutons desactives ("Open all" invite, pack du jour, bascule de classement).
7. Page idol ouverte : `components/cards/idol-view.tsx`, `lib/cards/kc-idol.ts` (`idolQuizLinks`), `lib/kpopcards/model.ts` (quiz toujours renvoyes). Bouton "Know {group}? Take the quiz". Resume d'ouverture : lien "New to you: meet {name}" (`pack-opening.tsx`). Aucun changement robots, noindex ou sitemap.
8. Accessibilite : puce "Sound on · Turn off" (une fois par visite, `pack-opening.tsx`) ; `odds-box.tsx` caption + scope ; `friends-panel.tsx` boucle de tab, Escape, retour du focus.
9. "KpopCards is for players aged 15 and up." dans la FAQ et au pied du lobby.
10. Drapeau `NET_CARDS_SOCIAL_HIDDEN` (`lib/cards/social-flag.ts`, `registry.ts`, `cards-provider.tsx`, layout kpopcards, `flags-env.md`) ; preference "Show me in the Everyone ranking" (`ranking-view.tsx`, `contract.ts`, `server.ts`, `mock-api.ts`) ; SQL 130.

Ecarts a connaitre :
- "Open all (N)" : `cards_open` n'accepte que 1 ou 5 tirages (interdit d'y toucher). Le bouton apparait donc a partir de 5 packs, "Open 5" au dessus de 5, "Open all (5)" a 5. Pas de bouton entre 2 et 4.
- La puce de son se montre une fois par visite, pour le premier son de la premiere ouverture.
- Tests existants modifies (changement de texte voulu, pas d'affaiblissement) : `cap5-texts.test.ts` (Open 5 invite devient Open all), `catalog-sql.test.ts` (la liste des fichiers SQL accepte 129 et 130, vers l'avant), `push.routes.test.ts`, `economy.test.ts`, `kc-pages.test.ts`.

## 2. A sauter ou rebaser pour CARDS-UPGRADE-1
`lobby-view.tsx`, `pack-opening.tsx`, `opening-mount.tsx`, `economy.ts`, `kc-time.ts`, `push-quiet.ts`, `contract.ts` (Prefs.showInRanking, PrefsRequest), `server.ts` (prefs), `mock-api.ts`, `cards-faq.tsx`, `ranking-view.tsx`, `idol-view.tsx`, `kpopcards.css`. Les textes "Open 5", "Add to collection", "Only copies", "passport", "Paris time" n'existent plus.

## 3. SQL (a lancer par le proprietaire, jamais appliques ailleurs que PGlite)

### 129-push-zone.sql
Raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/129-push-zone.sql
Rollback : meme dossier, fichier 129-push-zone.rollback.sql
Verify (attendu) :
- `select count(*) from information_schema.columns where table_schema='public' and table_name='cards_push_subs' and column_name='tz';` : 1
- `select count(*) from public.cards_push_subs where tz is not null;` : 0 au premier passage
- `select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '52675766f24c05b65bc97baacb5c192c' from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');` : t
- `select count(*) from pg_proc where pronamespace='public'::regnamespace and proname='cards_push_set_zone';` : 1
- anon/authenticated ne peuvent pas executer les deux fonctions : f ; service_role peut executer cards_push_set_zone : t
Garde md5 de l'ancien corps de 108 : eee82cbe0f1dbfe5c4ba2c8d0cf9a0b5.

### 130-ranking-optout.sql
Raw : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/130-ranking-optout.sql
Rollback : meme dossier, fichier 130-ranking-optout.rollback.sql
Verify (attendu) :
- colonne `cards_prefs.show_in_ranking` : 1
- `select count(*) from public.cards_prefs where show_in_ranking is false;` : 0 au premier passage
- md5 de `cards_ranking(uuid, text, integer)` = '13837add9f637748b2419057755c6dae' : t
- `select count(*) from pg_proc where proname in ('cards_ranking_pref_get','cards_ranking_pref_set');` : 2
- `select public.cards_ranking_pref_get('00000000-0000-0000-0000-000000000000');` : t
- aucun droit anon/authenticated sur les trois fonctions : f
Garde md5 de l'ancien corps (124) : d1b841542217541797c7828c9d95ab24.

Preuves PGlite : `apps/quiz/src/lib/cards/week1-sql.test.ts` (14 tests : un seul bloc DO, md5, idempotence, rollback octet pour octet, zone Los Angeles, un rappel par jour, roles navigateur sans droit). Sans 130 appliquee, l'ecriture de la preference repond une erreur serveur et la lecture repond "on". Sans 129, la route push ignore l'echec de `cards_push_set_zone` (le rappel reste en heure de Paris).

## 4. Cause du pack bonus
Le chemin du lobby vers une ouverture "bonus" manquait (corrige) : `lib/cards/kc-open.ts` (`OpenSpec`/`specOf`) n'avait pas de segment "bonus", `opening-mount.tsx` (source) l'ignorait et `lobby-view.tsx` (`goOpen`) ne l'offrait pas, alors que `server.ts` (recordBonus, source 'bonus') et `mock-api.ts` l'acceptent. Preuves : `components/cards/week1-ui.test.ts` (specOf, chemin, mock : bonus ouvre une fois puis erreur "bonus", ligne du lobby) et `app/api/cards/cards.routes.test.ts` (cas "CARDS-WEEK1 point 2" : source bonus repond 200 avec un pack, et 409 `bonus` quand aucun pack bonus n'attend ; le test voisin existant verifie `cards_bonus_sync` puis `cards_open` avec le plafond du jour).

Verifications proprietaire (valeurs de production NON verifiees par moi) : un pack bonus n'existe que si ces trois valeurs sont bonnes :
1. `CARDS_BONUS_PER_DAY` au dessus de 0 (`recordBonus` rend la main plus tot sinon, `server.ts:206-207`) ;
2. `NET_CARDS_BRIDGES` active cote serveur (flags-env.md:52 : sans lui l'allocation vaut 0) ;
3. `NEXT_PUBLIC_NET_CARDS_BRIDGES` active au moment du build (la ligne de victoire Kpopdle, `dle-game.tsx:44`).

## 5. Fichiers aussi touches par les patches ADS
ADS-READY-1-kpopquiz.patch :
- apps/quiz/src/components/cards/cards-faq.tsx
- docs/o1/contracts/flags-env.md

ADS-READY-1-cards.patch :
- apps/quiz/src/components/cards/cards-faq.tsx
- apps/quiz/src/components/cards/kc-shell.tsx
- apps/quiz/src/components/cards/lobby-view.tsx
- apps/quiz/src/components/cards/opening-mount.tsx
- apps/quiz/src/components/cards/pack-opening.tsx
- apps/quiz/src/lib/cards/catalog-sql.test.ts
- apps/quiz/src/lib/cards/economy.test.ts
- apps/quiz/src/lib/cards/economy.ts
- apps/quiz/src/lib/cards/opening-input.ts
- apps/quiz/src/lib/cards/rules.ts
- apps/quiz/src/lib/kpopcards/contract.ts
- apps/quiz/src/lib/kpopcards/mock-api.ts
- apps/quiz/src/lib/kpopcards/model.ts
- apps/quiz/src/lib/kpopcards/seo.ts
- apps/quiz/src/lib/kpopcards/server.ts
- apps/quiz/src/styles/cards/kpopcards.css
- docs/o1/contracts/flags-env.md

## 5b. Precisions
- Le drapeau `NET_CARDS_SOCIAL_HIDDEN` ne cache que l'interface, comme demande : `kc-shell.tsx:150` dit encore "Showcase, badges, friends" et les routes API des amis restent ouvertes.
- "Open all (N)" apparait des 5 packs car `cards_open` prend 1 ou 5 (ecart a "des 2", deja indique).
- Dans `results.json`, la ligne "lobby: bonus line" est maintenant "NOT CAPTURED" (ok = null), plus un succes vide.

## 5c. Corrections de revue
- Bouton principal invite coupe a 390 px : la phrase "Sign in to open several packs at once." sortie de `.openrow` (le lien `aria-describedby` reste valide), bouton qui passe a la ligne (`white-space: normal`, marges reduites) ; controle Playwright "bouton non coupe" a 390 et 1280 (scrollWidth <= clientWidth, dans la fenetre).
- Lien "New to you: meet {name}" : logique extraite dans `meetIdol` (`lib/cards/kc-idol.ts`), qui ignore les cartes de l'ouverture elle-meme, donc meme resultat que `ctx.owned` soit deja a jour ou non. Tests : lien avec le bon href pour une carte nouvelle, aucun lien pour une carte non nouvelle, un idol deja possede ou un pack demo. Capture du resume avec le lien (`opening-summary-meet`).
- Nits : `friends-panel.tsx` dependait de `[open, load]` (focus qui saute), maintenant `open` seul ; `ranking-view.tsx` lisait via `kc.prefs({})` qui ecrivait : une requete vide est maintenant une lecture (`cards_prefs_get`) dans `server.ts`.

## 6. Points ouverts
- NEEDS BUILD : builds kpop et hub, Playwright 390 et 1280 avec reduced motion et axe (mode mock), captures.
- `check-indexability` et `check-metadata-dupes` demandent un serveur sur :3021 : non lancables sans build.
- `src/lib/site/contract.test.ts` (lanes) echoue tant que ORCH n'a pas mis a jour LANES.md : voir Requests to ORCH.
- Recommandation SEO (non appliquee) : la page idol est maintenant lisible par un visiteur ; decider si elle doit etre indexable.

## 7. Resultats des gates (worktree lane-cards-week1)
- Suite unitaire complete par le verrou, sans env.sh offline : 755 fichiers, 12810 tests passes, 1 echec : `src/lib/admin/admin-lock.static.test.ts` (timeout 5 s, scan statique lent, fichier non touche par ce lot). Relance seule avec `--testTimeout=60000` : 285 sur 285 passes. Avec F0 (ddfe0c5), `contract.test.ts` passe. Apres la derniere passe CSS : tsc propre, `src/components/cards` 267 tests passes.
- Lint : ne tourne pas : pas de configuration eslint dans apps/quiz (constat valable pour tout le depot, pas propre a ce lot).
- Build kpop : EXIT 0. Build hub (NET_CARDS=1) : EXIT 0. `.next` supprime apres chaque build.
- Playwright : `apps/quiz/e2e/o1/CARDS/kpopcards/week1-shots.mjs`, 390 et 1280, reduced motion, fuseau America/Los_Angeles, sur `next dev` en mode fixture avec le mock (port 3320). Pas sur un `next start` : le mock est coupe en production (`ui-flag.ts`). Chromium 1243 absent du cache : chromium headless shell 1255 deja installe (aucun telechargement).
- axe : axe-core 4.11.1, resolu comme `e2e/ux-v1/helpers/a11y.ts` runAxe (eslint-config-next, eslint-plugin-jsx-a11y, axe-core ; aucune dependance ajoutee), execute sur chaque ecran capture avant la photo. Violations serious et critical enregistrees par ecran dans `axe.json` (dossier des captures). Premiere passe : 1 violation, `color-contrast` (serious, 1 noeud, `.you`, la pastille du joueur dans le classement et le panneau Friends, a 390 et 1280). Corrigee dans `styles/cards/kpopcards.css` (fond `--brand-btn-h`). Passe finale : 0 violation serious ou critical sur 22 ecrans (guest-lobby, lobby, missions, help, odds, ranking, opening, opening-summary, opening-summary-meet, idol-guest, friends-panel, a 390 et 1280). Seuls serious et critical sont releves, comme le helper.
- Controles structurels du script : 92 reussis, 14 en echec, 2 non captures (ligne bonus), tous sur la regle "pas de texte sous 12.5 px". Hors du perimetre de la consigne 11 px (limitee a `styles/cards`) :
  - hors lot : le libelle du commutateur de site `p.ux-sw-lab` 11 px (fichier `apps/quiz/src/components/site-switch/site-switch.tsx`, non modifie) ;
  - hors lot : le texte mis a l'echelle des cartes et packs dessines (`b.c-name`, `span.c-no`, `span.pk-count`, dimensionne par le conteneur), pas un libelle.
  Corriges dans `styles/cards` : 11, 11.5 et 10.5 px portes a 12.5 px ; `.kc-sub` et `.rung .st` de 12 a 12.5 px.
- Reussis : bouton invite, ligne d'age, heure locale du lobby ("Full again at 15:00, your time."), missions ("starts over on Sunday at 15:00, your time"), puce Sound on, "Done", pas de "Something shines", page idol invitee avec "Take the quiz", boucle de tab, Escape et retour du focus du panneau Friends, pas de defilement horizontal, noms et labels presents.
- Non capturee : la ligne "Bonus pack ready". Le mock est en memoire et se reinitialise a chaque chargement, donc le gain injecte n'atteint pas le lobby. Elle est prouvee par `components/cards/week1-ui.test.ts`.
- Captures : /Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/cards-week1-captures/ (ecrans a 390 et 1280, results.json, axe.json).
- check-indexability et check-metadata-dupes (ORCH, build garde de la tete 9005f77, port 3382, lectures de production par le banc de parite, ecritures refusees) : indexability vert, parcours complet des 1240 URL du sitemap ; metadata-dupes vert, 1240 URL, titres et descriptions uniques.
- check-route-allowlist (552 routes), check-docs-secrets, check-verse-tokens (ORCH, sur 9005f77) : verts.
- Build hub (ORCH, sur 9005f77, NET_CARDS=1, hors ligne, par le verrou) : rc=0, `.next` supprime.
- Parite kpop (ORCH, `scripts/o1/parity.sh ad3d16a 9005f77`, 60 URL) : 13 pages signalees. Apres normalisation du bruit connu (renumerotation des lignes RSC, references $L, identifiants de modules, heure relative ; lignes de texte RSC lues a leur longueur), 54 pages sont identiques. Les 6 restantes sont des pages /q/ qui lisent des donnees vivantes : compteur de parties ("Played 3,584 times" contre 3,587), grille "autres quiz" et palmares. Le meme ecart apparait entre la tete de ce lot et la tete du controle sur un arbre identique (0a9d739), enregistree une heure plus tot. Ce lot ne touche aucune page de quiz : hors de `cards`, il ne change que la route cron cards-push et une ligne du registre des drapeaux. Verdict : aucune difference due au lot. Preuves : `~/kpq-o1/evidence/cards-week1/`.
- Un premier essai de parite sur a7ea891 a echoue au build de tete sur le telechargement d'une police Google (Big Shoulders, deja sur main) : panne reseau, relance sur 9005f77 sans souci.

- Apres la revue : tsc propre ; vitest de src/components/cards, src/lib/cards, src/lib/kpopcards, src/app/api/cards, src/app/api/cron : 138 fichiers, 1952 tests passes, 2 ignores (skipped). Controles du bouton invite non coupe : passes a 390 (bouton 223 px, Open all 97 px dans la fenetre) et 1280.
