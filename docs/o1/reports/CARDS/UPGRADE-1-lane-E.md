# CARDS-UPGRADE-1, lane E : nouveaux types de cartes (NET_CARDS_NEW_TYPES, off par defaut)

Branche `cards-upgrade-1-e`, coupee de 9f4cfbe. Commits locaux, rien de pousse.

## 1. Ce qui a ete fait

1. SQL 141 (`docs/pending-migrations/cards/141-new-types.sql` + `.rollback.sql`), un bloc DO, `lock_timeout 5s`, garde md5, lignes `-- Verify:`, grants service_role seul, `notify pgrst`.
   - Colonne `cards_catalog.variant` (birthday, debut, quiz, fact). Cle unique remplacee par un index d'expression qui inclut `coalesce(variant,'')`.
   - Trigger `cards_variant_guard` : une ligne a variante n'est jamais `in_packs` (les sets 105, les totaux et le trigger 103 restent intacts).
   - Tables `cards_quiz_answers` (reponses, jamais lues par un role navigateur) et `cards_quiz_tries` (3 essais par carte et par jour de Paris).
   - Fonctions : `cards_quiz_norm`, `cards_variant_today(date, boolean)`, `cards_variant_open(card, date, boolean)`, `cards_quiz_unlock(user, key, card, answer, now)` (idempotente, une bonne reponse ajoute la carte, sans pack ni shards).
   - Anniversaire : lu dans `idol_birth_facts` d'INSTA-1 par SQL dynamique (`to_regclass`), mois et jour seulement via `idol_birthdays_upcoming(date, integer)`, aucune annee lue. Sans la table, le type reste eteint. Adultes seulement (`cards_age_locks`, ferme en cas de doute). Debut : `groups.inception_date`, le jour dit.
   - Graines : fact (aespa, bts, ive, babymonster, C et U) et quiz (un par groupe).
2. Preuves PGlite `apps/quiz/src/lib/kpopcards/new-types-sql.test.ts` : 26 tests (carte datee tiree le jour dit seulement, jamais un mineur, jamais flag false, jamais sans INSTA, tirage de bout en bout sur une copie de `cards_open` 110, quiz, rollback).
3. TypeScript : `CatalogPayload.variants`, `variant` dans `buildCatalog` (signature compatible, cache cle par jour de Paris, flag off = aucun RPC et payload identique), `new-types-data.ts` (faits et questions verifies, copies mot pour mot), `new-types-reveal.ts` (phrases de revelation du quiz, serveur seul), `new-types.ts` (`listQuiz`, `answerQuiz`, `variantPoolCards`), route `app/api/cards/types/quiz` (GET et POST, 404 flag off).
4. Faces : `types-face.tsx` (4 faces), `types-quiz-shelf.tsx` (etagere client), `styles/cards/cards-new-types.css`, seams `CARD_FACE_EXT` et `VARIANT_VIEW` remplis.
5. Aucune nouvelle photo. Faits uniquement des fichiers trivia verifies (source par ligne). CORTIS et ILLIT exclus.

## 2. SQL 141 : ordre et verifications

Ordre d'application : apres 131 a 138 (et apres la 132 de la lane A). md5 du fichier : `91a6ff87caf29cf025b53dcccbfeb1e0` ; rollback : `b9805ee9c48ee4a581e0b50a0c97039c`.
Chaque ligne `-- Verify:` porte sa valeur attendue dans le fichier (colonne variant 1, ancienne cle 0, nouvel index 1, trigger 1, variantes in_packs 0, quiz sans reponse 0, RLS 2, grants anon/authenticated 0, md5 des 5 fonctions `t`, aucun execute anon/authenticated, execute service_role, `cards_variant_today(current_date,false)` 0, birthday sans INSTA 0, invariants wallets et owned 0, repartition en information).
Rollback : colonne 0, ancienne cle 1, fonctions 0, tables 0.

## 3. Faces et captures

`docs/proofs/CARDS-UPGRADE-1-E/faces-390.png` et `faces-1280.png` (idoles inventees, photos SVG inventees). axe : 0 violation serious ou critical aux deux largeurs, pas de debordement horizontal. Scripts : `apps/quiz/e2e/o1/CARDS/upgrade-1/lane-E/` (`lane-e-shots.mjs`, `render-proof.src.txt`). Rendu statique, aucun serveur lance.

## 4. Gates

- `tsc --noEmit` : propre.
- Vitest cible (kpopcards, components/cards, lib/cards, app/api/cards, contract) : 2275 passes, 2 echecs : `catalog-sql.test.ts` (liste de fichiers sans 141, fichier de la lane A, voir requete 4) et `privacy-facts.test.ts` (timeout de charge, rejoue seul avec `--testTimeout=60000` : 6 sur 6).
- Mes tests : `new-types-sql` 26, `new-types` 37, routes `types` 9, tous verts. `upgrade-flags-off.test.ts` vert.
- Grep tirets longs, demi-cadratins et points de suspension sur le diff : vide. Owner guard CARDS : ok.

## 5. Tests modifies volontairement

`components/cards/card-face-ext.test.ts` (lane D) : "les deux registres sont vides" devient "ils contiennent les 4 types" ; les tests "face par defaut" et "face enregistree" retirent puis restaurent l'entree. Raison : la lane E remplit les seams comme prevu.

## 6. Requetes a ORCH (diffs exacts)

1. Lane A, 132 : dans `cards_open`, la garde de carte devient `where c.card_no = v_card and (c.in_packs or public.cards_variant_open(c.card_no, v_today, p_new_types)) and e.active`, et le test de pool `if not public.cards_in_pool(v_card, v_kind, v_group) and not public.cards_variant_open(v_card, v_today, p_new_types) then`.
2. Lane A, `server.ts` : `indexPool([...poolCards(w), ...variantPoolCards(w.variants)])` (import depuis `@/lib/kpopcards/new-types`).
3. Lane D : monter `<TypesQuizShelf />` sur un ecran, et lire `variantView` dans ses composants (non lu aujourd'hui).
4. `catalog-sql.test.ts` (lane A) : entree avant pour 141 dans la liste de fichiers.

## 7. Points ouverts

- Une carte a variante partage le sujet de tirage de son entite.
- `retired` grandit quand le flag est on.
- CORTIS et ILLIT exclus (decision proprietaire en attente), babymonster probablement verrouille.
- Un deblocage quiz n'ecrit pas de ligne `cards_audit` et laisse `first_source` nul.
- Le vrai fichier INSTA 002 n'a pas ete execute contre ma fonction : controle manuel unique prevu.
- Le jour de Paris sert pour tous les types.
- Le texte de revelation d'un quiz ne sort que par la route (il nomme la reponse, absent du bundle navigateur, verifie par test).
