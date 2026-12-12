# CARDS-UPGRADE-1, voie A (serveur, SQL 131 a 138, tests)

Branche `cards-upgrade-1-a`. Jamais poussee. Rien ne tourne (aucun agent, serveur, shell ni cluster Postgres).

## 1. Ce qui a ete fait

- **SQL 131 a 138 + rollbacks** (`docs/pending-migrations/cards/`), prouves sur PGlite (etat de production 127) et sur un vrai Postgres jetable pour les courses.
  - 131 fuseau et Mon groupe (objectif de depart, `cards_credit`), 132 `cards_open` a 12 arguments (1 a 5 packs, focus, garantie Full Art, biais, conversion auto, `p_new_types`), 133 prix de craft (C 100, U 150, R 300, SR 600, UR 1500, L 6400), 134 conversion unique, 135 semaine d'accueil, 136 jeu d'attente, 137 invitations, 138 collection (wishlist 100, toploaders, panoramas en etoile).
  - Garde md5 sur chaque corps remplace (127, 104), rollback refuse si un fichier plus recent depend du precedent.
- **Serveur**: `server-upgrade.ts` (une fonction par route), `up-lobby.ts` (`LobbyState.up`), `model-upgrade.ts` (mappeurs purs), `server.ts` (open 1 a 5 et focus, `p_auto` et `p_new_types` seulement si le drapeau est effectif, `settleInvite` apres une ouverture reussie, mots d'erreur), `route.ts` (option `flag`: 404 `not_found` avant tout), 16 routes `app/api/cards/*`, toploaders sur la page joueur, `starred` sur les panoramas de la collection.
- **Changements voulus d'existants (D2/D3)**: `CRAFT_COST`, `WISHLIST_MAX` 100, textes de doublons et de craft, `economySentences().fullArt`.
- Avec tous les drapeaux coupes: aucune fonction 131 a 138 appelee, `cards_open` recoit les arguments nommes de 127 seulement (test d'espionnage, invariant 11).

## 2. Ordre d'application SQL

127 puis 131, 132, 133, 134, 135, 136, 137, 138 (puis 141 de la voie E, qui marche avant et apres 132).
Rollback dans l'ordre inverse: 138, 137, 136, 135, 134 puis 133, 132, 131. Le rollback de 127 se joue apres celui de 132. Le rollback de 133 remet le corps de 127 (da2772...). Le rollback de 132 est refuse tant que 134 est applique; celui de 131 est refuse tant que 132, 135 ou 137 l'est.

## 3. md5 des fichiers (etat final)

```
2490946fe575ab3c9f08c4f84196385a 131-zone-and-group.rollback.sql
9109302af0fff2741c2f616357230940 131-zone-and-group.sql
53ec122ecd06d8644a1146b2d2f49c38 132-open-upgrade.rollback.sql
9439352e3d6173d3cde62cbc14478457 132-open-upgrade.sql
4569bdf9ef7f555edeefb2d93b21cd84 133-craft-prices.rollback.sql
409e9f4bb84c59f96b79eda06f4f83e6 133-craft-prices.sql
953164ebe6b5486e8e4f1ea715b4dbd0 134-convert-once.rollback.sql
7cc85cfb2ae48577b267982b25282818 134-convert-once.sql
ec069ef43820d8459edd98887974b6ab 135-welcome-week.rollback.sql
63b88de24df8ba16fe29f3f116f92ff6 135-welcome-week.sql
961e4543fa8bc0f7c2ae702d4d5b7913 136-wait-game.rollback.sql
61c8e3cd0624e3205a8d8fa9a6d88084 136-wait-game.sql
cbbb7cf1801c4fccddc8b9afb2e7d290 137-invites.rollback.sql
5bded8bfffaae62ea245cd7b78bfb2c6 137-invites.sql
e8463a3961f988b3d224ed045b1df1ef 138-collector.rollback.sql
009305aa018f0c0ea3b4502efbfd46a3 138-collector.sql
```

**ATTENTION, changement depuis 976a0eb**: `132-open-upgrade.sql` et son rollback ont change (demande lane E, voir section 7). Valeurs a reporter dans la page proprietaire de la voie H:

| fonction | md5 de corps (replie) |
|---|---|
| cards_open 127 | 3c16d8a0b03ca9383714f53efc08110a |
| cards_open 132 (NOUVEAU) | c4e68bbf2391a938d9403c6c5b9d4a73 (etait 92972792fb92bae5e4624c8806dd74f3) ; apres la lane K : dab1e35d8f17c6bff5b6a0e0cb096128 |
| cards_craft 127 / 133 | da2772fe0c9eb7ed270457bbdacf06e3 / 69b2286748dce0a459320e93936102fc |
| cards_recycle 127 | 6f1306476880efe6e5ddbd56c668f9ec |
| cards_wish 104 / 138 | 50d2438fff746bd6f5471da003c80428 / d8c4f04e5c90bb6432f64b7ce00a9bf2 |
| agregats Verify 131 / 134 / 135 / 136 / 137 / 138 | 839fd289..., 31dc3d72..., 9219b937..., 592c29aa..., ed72175f... (apres la lane K : 136 d52c3a11..., 137 48e772d3...), 77e42050... (valeurs completes dans les lignes Verify des fichiers) |

Les lignes Verify de 132 attendent maintenant 6 fonctions (ajout de `cards_variant_drawable`) au lieu de 5. Les lignes Verify des autres fichiers n'ont pas bouge.

## 4. Lignes Verify

Toutes les lignes `-- Verify:` de 131 a 138 sont rejouees par `upgrade-sql.test.ts` sur une base neuve, dans l'ordre d'application, avec leur valeur attendue, puis une seconde passe ne change rien.

## 5. Tests et portes (chiffres exacts)

- `tsc --noEmit`: propre.
- Lot cible `src/lib/kpopcards src/components/cards src/lib/cards src/app/api/cards src/lib/site/contract.test.ts`: 147 fichiers, 2277 passes, 1 echec avant correction (focus coupe = 400, voir ci-dessous), 2 ignores. Corrige et relance: `cards.routes.test.ts` + `upgrade.routes.test.ts` 275 passes.
- Apres le changement de 132: `src/lib/kpopcards/upgrade-*` + `src/lib/cards`: 100 fichiers, 1343 passes, 8 ignores.
- Suite complete via `scripts/o1/build-lock.sh run cu1-a-full`: 777 fichiers, 13260 passes, 1 echec (`dle-step4`, limite de debit, charge) repasse seul en 36/36 avec `--testTimeout=60000`. (Lancee avant le changement de 132; ce changement est couvert par la ligne precedente.)
- `upgrade-flags-off.test.ts`: 6 passes, jamais modifie.
- Controle des tirets (grep des tirets longs et moyens dans apps/quiz/src) : vide.
- Nouveaux fichiers de test: `upgrade-sql` (41), `upgrade-open-sql` (19), `upgrade-invites-sql` (9), `upgrade-rollback` (5), `upgrade-concurrency` (12, vrai Postgres), `upgrade-variant-sql` (9, dont 6 sautes tant que 141 n'est pas dans le dossier), `app/api/cards/upgrade.routes.test.ts` (107).
- Preuves d'echec sur copie cassee (fichiers SQL restaures ensuite, md5 verifies), dans `docs/proofs/CARDS-UPGRADE-1-A/` (non commitees, comme demande par ORCH): `mutation-craft-price-L.txt` (prix L 6400 vers 6000: 3 echecs), `mutation-zone-20h.txt` (20 h vers 2 h: 2 echecs), `mutation-copy-shards-L.txt` (L 80 vers 81: 2 echecs). Seules 3 invariants sur 12 ont une preuve d'echec ecrite; les autres tests sont verts mais sans mutation documentee (point ouvert).

## 6. Tests existants changes volontairement

`cards-economy-sql.test.ts` (le corps 104 garde 50, on verifie `WISHLIST_MAX` 100), `craft-cost-sql.test.ts` (L41 garde ses prix litteraux, `CRAFT_COST` aux nouveaux prix), `cards-lot3-ui.test.ts` (prix du texte d'aide), `dup-texts.test.ts`, `ads-rules.test.ts` (200 devient 100, 250/249 deviennent 150/149, 120/80 deviennent 40/60), `economy.test.ts` (prix, `craftView` L 6400, wishlist 100, phrases), `seo.test.ts` (phrase du resume des doublons), `mock-api.test.ts` (cout de craft entre 100 et 150), `safeupdate.test.ts` (fichiers >= 131 appliques apres 127), `catalog-sql.test.ts` (entrees 131 a 138 et 141, regexp 139, 140, 142). Le test existant `cards.routes.test.ts` n'est PAS modifie: le pack focus coupe reste un 400 `bad_request`, la voie A s'y conforme.

## 7. Demandes recues pendant le travail

- **Lane E (141)**: 132 accepte une carte variante du jour. Nouvelle fonction `cards_variant_drawable(card, day, flag)`: faux si `p_new_types` n'est pas vrai ou si `cards_variant_open` n'existe pas (appel dynamique, 132 s'applique avant 141). Le garde de carte et le controle de pool de `cards_open` l'utilisent. Prouve sur PGlite dans les deux etats (132 seul: rien ne change; 132 puis 141 avec le fichier de la branche E: carte du jour tirable avec drapeau, jamais sans, debut seulement le jour de l'anniversaire du groupe, jamais pour un sujet inactif ou verrouille par age). `catalog-sql.test.ts`: entree 141 ajoutee.
  - **Non fait**: point 2 (`server.ts`, `indexPool([...poolCards(w), ...variantPoolCards(w.variants)])`). `variantPoolCards` et `w.variants` ne sont pas sur ma branche. A cabler a l'integration.
- **Lane H**: `mock-api.ts` `help()` devrait suivre `?kcflags=` avec `helpData(flags)`. Non fait: la signature `helpData(flags)` n'est pas sur ma branche (`helpData()` sans argument). A cabler a l'integration.
- Les fichiers de preuve restent sur disque, non commites.

## 8. Demandes a ORCH (diffs exacts)

1. `server.ts` a l'integration: `indexPool([...poolCards(w), ...variantPoolCards(w.variants)])` (import depuis `./new-types`).
2. `mock-api.ts`: `async help() { return helpData(flags); }` avec les drapeaux deja lus par le mock.
3. Lane H: `cards-faq.tsx` et `help-data.ts` disent encore que le Full Art ne se craft pas; il faut les nouveaux prix et la garantie Full Art. La page des cotes doit afficher `economySentences().fullArt`.
4. Reporter le nouveau md5 de `cards_open` 132 dans la page proprietaire (voir section 3).

## 9. Points ouverts

- Avec le rythme coupe et 132 appliquee, une ouverture `focus` leve `group_none` cote SQL (le serveur la refuse deja en 400 avant).
- Le choix de la garantie Full Art a 5 cartes re-tire parmi les quatre premieres cartes.
- Le rollback de 127 doit passer apres celui de 132.
- Preuves d'echec par mutation seulement pour 3 invariants (voir section 5).
- Les 6 tests de `upgrade-variant-sql` sautent tant que `141-new-types.sql` n'est pas sur la branche; ils ont ete executes ici avec le fichier de lane E (d0f7760) copie temporairement, puis retire.
