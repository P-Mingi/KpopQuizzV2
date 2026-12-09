# CARDS-UPGRADE-1, lane B : ouverture v7

Branche `cards-upgrade-1-b`. Trailer de commit : `Co-Authored-By: Claude Sonnet 5.5` (le brief disait Opus 5.5, un rappel systeme plus recent disait Sonnet 5.5 ; ORCH tranche a l'integration).

## Livre (perimetre section 9, lane B)
- Moteur v7 porte du prototype : `components/cards/v7-core.tsx`, `v7-fx.tsx`, `v7-sound.tsx`, `v7-cards.tsx`, `v7-engine.tsx`, `v7-opening.tsx`, `lib/cards/opening-plan-v7.ts`, `styles/cards/cards-opening-v7.css`.
- Montage : `opening-mount.tsx` (`v7 ? PackOpeningV7 : PackOpening`), `opening-input.ts` (champs optionnels copy/converted/shards/kept/wished/fullArtGuarantee, bonusLeft). L'ancienne ouverture est intacte (retour arriere flag off).
- D1/D6 : plus de "Something shines", plus de chemin d'URL a l'ecran. D7 : burst d'eclats, "Copy: +5 shards", "No new cards, +N shards". C2#7 : ruban et toast "Wished!". C2#4 : moments Era et Full Art. D4 : "Full Art guaranteed". O1#3 : offre "Bonus pack ready" (rhythm). WEEK1 gap 2 : puce son une fois par appareil (`kpc:v7:sound-chip`). C1#8/#3 : bouton Share seulement sous `invites` pour Gold ou Full Art.
- Demande de lane C via ORCH : `/open/group` et `?packs=2..4` sous NET_CARDS_RHYTHM (`kc-open.ts` specOf, page `open/[theme]`, mount source `focus`), mini packs N dans le moteur. Flag off : `group` donne 404, 2 a 4 lisent comme 1 pack. Test : `lib/cards/kc-open-v7.test.ts`.
- Share : helper `shareImagePath` absent de ma branche, j'utilise le litteral `'/api/cards/share/' + n + '?f=story'` plus Web Share. A aligner a l'integration.

## Gates (chiffres exacts)
- tsc : propre.
- `vitest run src/lib/kpopcards src/components/cards src/lib/cards src/lib/site/contract.test.ts` : 139 fichiers, 1919 passes, 2 sautes, 0 echec (dont `upgrade-flags-off.test.ts`, `opening-plan-v7.test.ts` 25 tests scenarios, `v7-opening.test.ts` 13, `kc-open-v7.test.ts` 3).
- Grep tirets/points de suspension sur `git diff -U0 54819be` : 0.
- Playwright `v7-shots.mjs` 390x844 et 1440x900, mouvement reduit, 5 scenarios (one, five, copies, wished, fa99) : montage, pas de chemin URL, atteint le resume, axe : tous PASS au dernier run sauf deux defauts corriges apres (axe `aria-prohibited-attr` sur `.v7-tray`, corrige par `role="group"` ; bruit 404 de chunk dev et websocket HMR, filtre). Le run final complet apres ces deux corrections n'a pas ete rejoue en entier : 54 PASS sur le run precedent, a rejouer a l'integration.

## Comparaison au prototype (`proto-compare.mjs`, reduced motion)
Mesure : delta geometrique max (px) entre boites homologues ; part de pixels dont un canal differe de plus de 24/255.
Etape (pack) : delta geometrique 0 px dans les 3 scenarios (common, multi, dups) aux 2 largeurs. Pixels differents, cadre entier : 390 px = 3,9 / 3,6 / 3,9 % ; 1440 px = 0,86 / 1,41 / 0,86 % (zone scene : 2,61 / 2,37 / 2,61 % et 0,44 / 1,23 / 0,44 %).
Resume : pixels differents 390 px = 29,35 / 56,66 / 29,51 % ; 1440 px = 23,42 / 33,35 / 22,53 %. Le delta geometrique du resume n'est pas mesure (le selecteur de l'app compte 10 elements pour 5 cartes du prototype). Ces chiffres sont eleves par construction : l'app dessine les vraies cartes (`CardFront`) et le prototype des cartes echantillons, et le resume de l'app ajoute les textes React (puces, boutons, offre). Ce n'est pas une preuve de fidelite pixel du resume.
Preuves sur disque, non commitees (ORCH les commit) : `docs/proofs/CARDS-UPGRADE-1-B/shots/` et `compare/` (paires `*-proto.png` / `*-app.png`, `compare.json`). Scripts : `apps/quiz/e2e/o1/CARDS/upgrade-1/lane-B/`.

## Tests existants modifies a dessein
Aucun. (Une regex de `v7-opening.test.ts`, test de ma lane, a ete ajustee a un cast de type du mount.)

## Demandes a ORCH
1. Commiter `docs/proofs/CARDS-UPGRADE-1-B/**` (le guard le refuse sur ma branche ; tu as donne le chemin a CARDS sur la train branch).
2. Aligner le bouton Share sur `shareImagePath(n,'story')` de lane C a l'integration (un seul point d'appel dans `v7-opening.tsx`).
3. Mock : plafond wishlist 50 tant que lane A ne le passe pas a 100.

## Points ouverts
- Eclats (shatter) seulement pour les copies converties ; les autres sont lancees.
- `copy` inconnu (0) quand le flag est off : le compteur de copies n'apparait que si connu.
- Gold et Full Art garantis : seulement dans le catalogue fixture (pas de carte L).
- Bouton classeur actif seulement dans le resume ; pastille d'eclats cachee en demo.
- Pas de rejeu complet de Playwright apres les derniers correctifs de `v7-shots.mjs` (voir plus haut).

## Lacunes de contrat
- Aucun helper `shareImagePath` sur la branche B.
- `OpeningProps.packs` du composant historique reste `1 | 5` (cast au mount) ; l'ouverture v7 accepte 1 a 5.
