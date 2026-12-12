# CARDS-UPGRADE-1 lane J (correctifs de revue R1-2 et R1-3)

Branche `cards-upgrade-1-j`, coupée de 9837122. Rien n'est poussé.

## R1-2 (majeur): "Mon groupe" épinglé en haut de la page Collection

Décision 5 de la spec : le classeur du groupe est épinglé en haut. Avant, My group n'existait que dans le lobby.

- Nouveau composant `components/cards/rhythm-group-pin.tsx` : bloc compact (nom du groupe, "N of M cards", barre, lien "Open the {group} binder" vers `/kpopcards/collection/{slug}`, la route existante).
- Montage dans `binder-view.tsx` (4 lignes) : seulement si `up.rhythm`, page complète (`only === null`) et joueur connecté. Le groupe vient de `useCards().lobby.up.myGroup`, déjà lu par le lobby (aucune route serveur ajoutée, aucun appel réseau). Le compte est celui de la ligne du groupe dans la liste des sections (`ns` possédées sur `ns` totales).
- Rien si le drapeau est éteint, si le joueur n'a pas de groupe, si c'est un invité (lobby null), sur une page de groupe, ou si le catalogue n'a pas de section pour ce groupe.
- CSS ajouté à la fin de `styles/cards/cards-rhythm.css`, tout sous `.bvc .kcu-pin`.
- Test : `components/cards/rhythm-group-pin.test.ts` (4 tests) : pas de pin drapeau éteint (même avec d'autres drapeaux), pas de pin sans groupe / invité / page de groupe / section absente, pin avec drapeau et groupe : nom, compte (2 sur N, identique à `<small>2/N</small>` de la liste), lien, ordre avant la liste des sections, aucun tiret interdit.
- `upgrade-flags-off.test.ts` vert, sans `-u`.

## R1-3 (majeur): preuve visuelle des révélations Gold et Full Art

- `lib/cards/ui-fixture.ts` : `withUpgradeCards` ajoute à la fin du catalogue (aucun numéro existant ne bouge) une carte Full Art (L) et une carte "fact" (variant, édition Era), sous `CARDS_UI_FIXTURE_UPGRADE=1` (ou `NEXT_PUBLIC_CARDS_UI_FIXTURE_UPGRADE=1` pour le navigateur), lu comme `CARDS_UI_FIXTURE_PANO`. Sans la variable, rien ne change (test : catalogue identique). Test : `lib/cards/ui-fixture-upgrade.test.ts` (5 tests).
- `mock-upgrade.ts` non modifié : `?kcup=fa99` suffit.
- Constat : le serveur de dev (`next dev`, catalogue prototype) avait déjà des cartes L ; la variable sert surtout au catalogue "small" et aux tests, et donne la carte "fact" (sa face affiche le nom du sujet, le texte de fait n'existe que pour les entités réelles de `new-types-data.ts`).
- Script de lane B non touché (il n'a pas de scénario Gold) : nouveau `e2e/o1/CARDS/upgrade-1/lane-J/v7-gold-full-shots.mjs`. Scénarios : Gold (`?kcpack=C:n,U:n,R:n,SR:n,UR:n`), Full Art (`?kcup=fa99`), drapeaux `v7,invites`, 390x844 et 1440x900, mouvement réduit. Captures : accueil, carte 1, révélation de la meilleure carte, résumé avec le bouton "Share Gold" / "Share Full Art".
- Résultats (`docs/proofs/CARDS-UPGRADE-1-J/results.json`) : tous verts : ouverture montée, résumé atteint, meilleure carte nommée, bouton de partage présent, axe sans violation serieuse ou critique sur l'ouverture (`.kcu-v7`), aucune erreur de page venant de l'ouverture.
- Serveur : `NEXT_PUBLIC_SITE_ID=hub NET_CARDS=1 CARDS_UI_FIXTURE=1 CARDS_UI_FIXTURE_UPGRADE=1` (le `NEXT_PUBLIC_SITE_ID=hub` est nécessaire, sinon /kpopcards répond 404; le serveur doit se lancer depuis apps/quiz avec `node_modules/.bin/next dev`, `npm --prefix` échoue ici avec "Couldn't find any pages or app directory").
- Aucune ligne de journal commitée (pas d'adresse LAN ni de chemin personnel dans docs/proofs, vérifié).

## Points ouverts (hors périmètre, à voir par ORCH)

1. Axe sur toute la page (informatif, dans results.json) : `color-contrast` serieux dans le pied de page du site (`.footer-grid`), sous l'ouverture plein écran. Pas du lane; le script B, sur la page entière, passait chez lui.
2. Avertissement d'hydratation en dev dans `components/layout/top-nav-profile.tsx` (le serveur rend le span "Sign in", le client le lien `/login`) avec l'auth hors ligne. Il fait apparaître le badge "1 Issue" de Next sur les captures. Mon script le sépare des erreurs de l'ouverture; lane B ne le voyait pas (même erreur reproduite sans mon drapeau).

## Requests to ORCH

Aucune.

## Gates

- `tsc --noEmit -p .` propre.
- vitest `src/lib/kpopcards src/components/cards src/lib/cards src/lib/site/contract.test.ts` : 158 fichiers verts, 2230 tests passés, 2 ignorés (inclut `upgrade-flags-off.test.ts`, sans `-u`).
- grep des tirets longs et points de suspension sur le diff : rien.
- Captures : 0 échec dans results.json.
