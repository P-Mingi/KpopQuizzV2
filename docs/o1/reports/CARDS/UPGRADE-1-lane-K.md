# CARDS-UPGRADE-1, voie K (correctifs de revue sur le SQL de la voie A)

Branche `cards-upgrade-1-k`, coupee de 9837122. Jamais poussee. Rien ne tourne.

## 1. Points traites

- **R2-3** `131-zone-and-group.rollback.sql`: refuse aussi tant que `cards_wait_start` (136) existe (136 utilise `cards_credit` et `cards_local_day`). Message: "135-welcome-week, 136-wait-game or 137-invites is still applied". Test: `upgrade-rollback` (boucle 135, 136, 137 sans 132).
- **R2-4** `133-craft-prices.rollback.sql`: refuse tant que la fonction `cards_wishlist` (138) existe. La garde est placee APRES le controle des cartes Full Art craftees, pour que le test existant "1 Full Art cards were crafted" garde son message. Test: refus avec 138, puis rollback propre apres 138, 137, 136, 135, 134.
- **R2-5** `131-zone-and-group.rollback.sql`: un fuseau stocke n'est plus une donnee joueur. Le rollback le supprime avec un NOTICE "N stored time zones are dropped (a zone is a preference...)". Il refuse toujours pour My group et les starter claims (message sans les zones). Test: zone + groupe = refus ; groupe retire = rollback passe, notice "1 stored time zones", colonne `tz` disparue.
- **R2-6** `136-wait-game.sql`: la table `cards_wait_rounds` gagne `picked text` et `result jsonb` (table neuve de 136, aucune base ne l'a encore). `cards_wait_answer` stocke le resultat sur la ligne; la meme reponse sur une manche finie renvoie ce resultat (`replayed: true`, aucun credit en double, vrai pour gagne, perdu et en retard); une autre reponse reste `wait_done`. `server-upgrade.ts` NON modifie: `toWaitAnswer` lit seulement won, late, answer, shards, left et ignore `replayed`, la forme reste bonne. Tests: `upgrade-sql` (retry gagnant, retry perdant, autre reponse refusee) et `upgrade-concurrency` (6 appels en meme temps: 6 succes, un seul non rejoue, un seul credit dans `cards_audit`, 5 shards au plus, une autre reponse refusee). Demi-point "bot (card_no lisible)": hors perimetre, risque accepte borne par ORCH.
- **R2-7** `137-invites.sql`: l'age du joueur vient de `auth.users.created_at` (la fonction est security definer), plus du wallet que `cards_invite_accept` cree lui-meme. Un compte sans `created_at` ne recoit pas de recompense (coalesce false). Test: compte ancien sans wallet = `none`, compte recent sans wallet = `pending`, bord des 48 h.
  - Fixture: `auth.users` du harness n'a que `id`. `upgrade-fixture.ts` ajoute `created_at timestamptz not null default '2026-12-10T10:00:00Z'` (aucune ligne existante modifiee) et `setWallet(created_at)` met aussi a jour `auth.users`. `upgrade-concurrency.test.ts` ajoute la meme colonne sur le cluster jetable. `sql-fixture.ts` et `cards/sql-harness.ts` non touches.
- **R2-8** `132-open-upgrade.sql`, `cards_open`: calcule une fois par requete `v_fa_n` (fenetre Full Art), `v_has_var` (colonne `variant` existe) et `v_has_vopen` (`p_new_types` et `cards_variant_open` existe). `cards_fa_count` passe de 2 appels par pack (jusqu'a 10 pour 5 packs, 100 paquets chacun) a 1 + 1 par pack: la valeur lue apres l'insertion d'un pack est reutilisee pour le controle du pack suivant (meme etat, rien n'insere entre les deux, donc resultat strictement identique, sans hypothese sur `seq`). Les appels par carte a `cards_is_variant` et `cards_variant_drawable` sont gardes par les drapeaux (CASE pour le second) et `cards_is_variant` lit `pg_attribute` au lieu de `information_schema` (meme reponse, pas de jointure de privileges). Aucun resultat change: `upgrade-open-sql`, `upgrade-variant-sql` (141 present: 9 sur 9) et `upgrade-concurrency` verts sans modification. Pas de test neuf (pas de changement de comportement).
- **R3-6** `136-wait-game.sql`: `and not e.age_lock` dans la premiere requete des distracteurs, et aussi dans la requete de repli du catalogue (meme fuite, meme colonne, definie par 116 `boolean not null default false`). Test: un idol verrouille que le jeu Kpopdle donnerait seul (answer + 3 candidats) n'apparait jamais en 6 manches.

## 2. Preuves d'echec (corps non corriges)

Les 4 fichiers corriges (131 rollback, 133 rollback, 136, 137) ont ete remis a HEAD une fois, les nouveaux tests lances, puis les fichiers corriges remis (copies du bloc scratchpad, md5 verifies). Resultat sur les corps non corriges: 6 echecs, un par point R2-3, R2-4, R2-5, R2-6 (`wait_done` sur la reprise), R2-7, R3-6. Avec les corps corriges: tout vert. R2-8: pas de test neuf (equivalence prouvee par les tests existants inchanges).

## 3. md5 avant et apres

Fichiers (md5 du fichier):

| fichier | avant | apres |
|---|---|---|
| 131-zone-and-group.rollback.sql | 2490946fe575ab3c9f08c4f84196385a | 51a89bb79bbbf226f221794bc260b16d |
| 132-open-upgrade.sql | 9439352e3d6173d3cde62cbc14478457 | 9109cc2e06b69bedb8231ad9cf53266d |
| 132-open-upgrade.rollback.sql | 53ec122ecd06d8644a1146b2d2f49c38 | 3f260442a6e47012e0949c94ad685d7b |
| 133-craft-prices.rollback.sql | 4569bdf9ef7f555edeefb2d93b21cd84 | 93d0a0b01b0dc956b62ceaf226827618 |
| 136-wait-game.sql | 61c8e3cd0624e3205a8d8fa9a6d88084 | 5c694dd50916fd6cd90f040caa94dd99 |
| 137-invites.sql | 5bded8bfffaae62ea245cd7b78bfb2c6 | 3737217bd89e1314f438a1a8827b629f |

Les autres fichiers de 131 a 138 sont inchanges.

Corps de fonction (md5 replie):

| objet | avant | apres | ou il est epingle (mis a jour) |
|---|---|---|---|
| cards_open 132 | c4e68bbf2391a938d9403c6c5b9d4a73 | dab1e35d8f17c6bff5b6a0e0cb096128 | 132 (en-tete, Verify, garde de fin, garde "deja applique"), 132 rollback (garde) |
| agregat 136 (cards_wait_start + cards_wait_answer) | 592c29aaf9827b535bf8e7ee11de2948 | d52c3a111db7408b4977ae18de013420 | Verify de 136 |
| agregat 137 (5 fonctions invite) | ed72175f738946fb27dd9593e0ab25c1 | 48e772d3735c33d1b91410957a8f3913 | Verify de 137 |
| cards_is_variant, cards_variant_drawable | (non epingles seuls) | corps change pour cards_is_variant | aucun md5 propre; 141 n'epingle pas 132 |

Aucun md5 de `catalog-sql.test.ts` n'a change (verifie par grep: les trois anciennes valeurs n'existent plus ailleurs que dans les docs ci-dessous). Le Verify de 132 (cards_open) et ceux de 136 et 137 sont rejoues par `upgrade-sql.test.ts` et passent.

## 4. Tests existants changes volontairement

- `upgrade-sql.test.ts`, test 136 "a right answer in time...": la ligne qui attendait `wait_done` pour la MEME reponse attend maintenant la reprise (`replayed: true`, shards inchanges); `wait_done` reste attendu pour une autre reponse. (decision R2-6)
- `upgrade-rollback.test.ts`: le message de 131 ("135-welcome-week, 136-wait-game or 137-invites"), la boucle ajoute 136, le test des zones (le zone n'est plus une donnee joueur; message "(N groups chosen, N starter claims)").
- `upgrade-concurrency.test.ts`, "a wait answer given 6 times at once is counted once": 6 succes (un seul non rejoue, un seul credit) au lieu d'un succes et 5 `wait_done`. (decision R2-6)
- `upgrade-fixture.ts`: colonne `created_at` sur `auth.users` et `setWallet` (voir R2-7).

## 5. Portes

- `upgrade-*` et `new-types-sql`: sql 42, open-sql, invites-sql 10, variant-sql, rollback 6, concurrency 12 (vrai Postgres), tous verts. Chaque fichier modifie appliquer deux fois de suite est couvert par `upgrade-sql` (seconde passe sans changement, notice "already applied") et `upgrade-rollback` ("already rolled back").
- `tsc --noEmit`: propre. Controle des tirets: vide. `o1-owner-guard`: ok.
- Lot cible `src/lib/kpopcards src/components/cards src/lib/cards src/lib/site/contract.test.ts`: 156 fichiers, 2223 passes, 2 ignores.

## 6. Demandes a ORCH

- Synchroniser `OWNER-CARDS-UPGRADE.md` (script): les trois md5 ci-dessus changent (cards_open 132, agregats 136 et 137). `CONTRACT.md`, `UPGRADE-1-lane-A.md` et `UPGRADE-1-lane-H.md` citent encore l'ancien md5 de cards_open 132 (c4e68bbf...) et les anciennes valeurs de 136 et 137: non touches (hors de mes fichiers).
- Ordre de rollback inchange mais plus strict: 138, 137, 136, 135, 134, 133, 132, 131.

## 7. Points ouverts

- La reprise d'une reponse tardive ou perdante renvoie aussi le resultat stocke (voulu: meme reponse, meme resultat).
- Le `card_no` lisible par un bot reste un risque accepte (decision ORCH).
- `cards_is_variant` reste un appel de fonction par carte quand la colonne `variant` existe (apres 141); seul le test de colonne est devenu leger.
