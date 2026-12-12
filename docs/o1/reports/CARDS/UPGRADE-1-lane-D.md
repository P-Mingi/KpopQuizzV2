# CARDS-UPGRADE-1, lane D (collectionneur) : rapport

Branche `cards-upgrade-1-d`, coupee de 54819be, A0 (6226696) fusionne sans conflit. Tout est derriere `NET_CARDS_COLLECTOR` (la revue de conversion aussi derriere `NET_CARDS_AUTO_SHARDS` avec `v7Opening`). Rien n'est pousse.

## Ce qui a ete fait, point par point

- **Coutures pour la lane E (premier commit)** : `lib/cards/ui-model-ext.ts` (`VARIANT_VIEW` vide, `variantView`) et `components/cards/card-face-ext.tsx` (`CARD_FACE_EXT` vide, `faceOf`), plus `variant` sur `CatalogCard` et `SlimCard`. Test `card-face-ext.test.ts` (4).
- **C2#3 Dos par edition** : `collector-back.tsx` (serveur-safe), un dos par edition (Standard, Stage, Holo, Era billet perfore, Gold, Full Art en fond flou), avec le numero, le credit et "Pulled 3 Dec 2026 · pack 41" (ou "Crafted ..."), heure Europe/Paris. Branche dans `card-detail.tsx`.
- **C2#4 Era et Full Art** : Era lisible (annee sur carte etroite, ligne entiere sur carte large, bascule a 150 px, texte minimum environ 9 px), grain mat sans teinte; Full Art sans bordure (art au bord, liseret arc-en-ciel, nom flottant a contour, onglet de coin). Dans les poches du classeur Era imprime "ERA" seul (voir lacunes).
- **C2#5 / D-18 Numeros** : "S1 · 042/1050", total de serie compte sur le catalogue charge (cards + retired), il grandit avec lui. Page d'une carte : "BV1-0042 · Series 1 · 42 of 1,050".
- **C2#6 / D-17 Vues de set** : `collector-sets.tsx`, affichage seul : set de base, sets de membres, rangees d'edition ("ATEEZ Holo row: 4 of 8"), set du groupe. Aucune recompense attachee.
- **C2#7 Wishlist** : page `/kpopcards/wishlist` (404 serveur hors flag, `robotsFor(false)`), "Looking for: N cards · N shards to craft them", plafond de 100 lu dans `WISHLIST_CAP` (le mock est encore a 50, lane A), tri "Added" / "Cheapest craft", lien depuis le classeur. Textes `no_craft` et `wish_limit` de `economy-api.ts` alignes sur le SQL (6.4).
- **C2#8 / D7 Revue des copies** : `collector-review-sheet.tsx`. Le bouton "Review N extras" ouvre la feuille; deux interrupteurs ("Keep 1 spare of Holo and up", actif par defaut, et "Keep spares of my wishlist groups"), lignes groupees par edition avec case a cocher, confirmation "Recycle N cards for N shards". Mode convert (autoShards) : `GET/POST /api/cards/convert`, une seule fois; une carte laissee de cote reste entiere. Mode recycle : `recycle()` en bloc si la selection est celle par defaut, sinon un appel `kc.recycle` par copie.
- **C2#9 Toploaders, panoramas** : `collector-toploaders.tsx` (choisir 3 cartes, ordre, vider pour revenir aux cartes etoilees), `pageShowcase` dans `ranking-view.tsx`; panoramas etoilees (`PanoStarContext`, Favorites montre les etoilees); une panorama manquante s'ouvre sur ses parties (`collector-pano.tsx`), le filtre Wishlist garde les panoramas manquantes avec une partie souhaitee.
- **C2#10 Une regle pour les cartes manquantes** : art grise + puce "Missing", partout (classeur, grille, page carte, page idole, parties de panorama, souhaits). La page idole montre aussi les editions emises en grise, avec lien.
- **D3 Bouton Craft** : ligne fixe "You have N of N shards." (et " Kept shards only open packs." si besoin) sous le bouton.
- **Regle du panneau Amis (message ORCH)** : `ranking-view.tsx` utilise `friendsPanelOn(socialHidden, useUpgrade())`, helper deja present dans `use-upgrade.ts` sur ma branche (aucune copie locale). Le classement "Everyone" suit toujours social-hidden seul.

## Tests et gates (chiffres exacts)

- `tsc --noEmit -p .` : propre.
- Groupe vitest (src/lib/kpopcards, src/components/cards, src/lib/cards, contract.test.ts) : 139 fichiers, 138 verts, 1931 tests verts sur 1934 (2 ignores). Un seul echec : `privacy-facts.test.ts` (timeout de 5 s sous charge), 6/6 vert relance seul avec --testTimeout=60000.
- `upgrade-flags-off.test.ts` : 6/6 vert, aucun pin touche.
- Nouveaux tests : `collector-ui.test.ts` (23), `ui-model-collector.test.ts` (26), `card-face-ext.test.ts` (4).
- Grep tirets et points de suspension sur `git diff -U0 54819be` : vide.
- Playwright (`apps/quiz/e2e/o1/CARDS/upgrade-1/lane-D/lane-d-shots.mjs`), serveur de dev en mode fixture sur le port 3333, 390 et 1280, reduced motion, axe : 165 controles, 161 passes, 4 en echec (voir lacunes). Axe : la legende `.moment small` a ete corrigee (contraste); l'echec de contraste de `.hub-h2-brand-tail` dans l'entete du shell (hors perimetre) est a signaler au proprietaire du shell.
- Captures : `docs/proofs/CARDS-UPGRADE-1-D/` (47 fichiers, dont `results.json`), laissees sur disque, non commitees (garde du proprietaire), a commiter par ORCH.

## Tests existants modifies a dessein

1. `components/cards/cards-landing.test.ts` : le compte des pages KpopCards non indexees passe de 10 a 11 (nouvelle page `wishlist`, decision C2#7). ORCH mettra 12 a l'integration (la lane C ajoute aussi une page).

Aucun pin d'`upgrade-flags-off` ni script `check-*`, `_*`, `test-*` touche.

## Requests to ORCH

- Commiter `docs/proofs/CARDS-UPGRADE-1-D/**` a l'integration (chemin donne a CARDS sur la branche train, 328564d).
- `cards-landing.test.ts` : 11 sur ma branche, 12 a l'integration.
- Aucun diff de fichier d'une autre lane demande.

## Lacunes de contrat et points ouverts

1. Le catalogue ne porte ni l'evenement ni l'annee de la photo (`UiPhoto.eventName` existe, non rempli) : la ligne Era complete n'existe que sur la page carte (via le moment `kc.card(n)`); dans les poches elle imprime "ERA".
2. Toploaders de panorama : absents du contrat (`ToploadersRequest.cards: number[]`), non faits.
3. Image de partage de la wishlist (idee C2#7) : hors perimetre, non faite.
4. Recyclage a la carte : un appel `kc.recycle` par copie quand la selection s'ecarte du defaut; risque de limite de debit, a surveiller.
5. Le total de serie grandit avec le catalogue (D-18) : les numeros affiches changent a chaque ajout de cartes.
6. Plafond wishlist : le mock reste a 50 tant que la lane A ne le monte pas; mon code lit `WISHLIST_CAP` (100).
7. Playwright : 4 echecs de script, pas de l'app. Les poches Gold et Full Art du fixture menent a la page de la carte Standard 127 (non possedee, donc sans "Pulled"); les dos Gold et Full Art ne sont donc pas capturables avec ce fixture. Leurs dos sont couverts par `collector-ui.test.ts` (6 editions). Le fixture n'a pas de panorama possedee : l'etoile de panorama n'est pas capturee (ignoree).
8. Le bouton Review est masque quand la conversion est faite et qu'il ne reste aucune copie en trop.
9. Sans client `kcu` (contexte moque) les composants restent a l'identique d'aujourd'hui; le picker de toploaders ne s'affiche qu'avec `kcu`.
