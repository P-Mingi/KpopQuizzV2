# INSTA-1, lane A (donnees) : rapport

Branche `insta-1-a`. Aucune ecriture en production, aucun SQL applique hors PGlite, aucun secret, aucune date de naissance dans le code, les tests ou ce rapport.

## 1. Tables et colonnes

Fichier 001 (`docs/pending-migrations/insta/001-insta-core.sql`), 6 tables fermees (RLS active, aucune politique, tout retire a anon et authenticated, service role seulement) :

- `insta_posts` : `id`, `dedupe_key` (unique), `post_type` (quiz, kpopdle, article, explainer, birthday, debate), `format` (carousel, single, story), `lane` (calculee : story ou feed), `status` (draft, to_approve, scheduled, published, published_by_hand, failed, rejected), `template`, `color` (pink, violet, teal), `payload` jsonb, `numbers`, `caption` (2200 max), `hashtags` (5 max, controle SQL), `media`, `media_ready`, `publish_mode` (api ou manual ; un debat est toujours manual), `asset_id`, `idea_id`, `slot_id`, `scheduled_at`, `rights`, `options`, `approved_by/at`, `rejected_reason`, idempotence : `claim_token`, `claimed_at`, `attempts`, `next_attempt_at`, `last_error` (500 max), `ig_container_id`, `ig_child_ids`, `ig_media_id` (unique), `ig_permalink`, `published_via` (api ou hand), `published_at`, `insights`, `insights_at`, dates. Contraintes : un seul post `scheduled` ou `published` par (lane, scheduled_at) ; `scheduled` exige scheduled_at, media_ready, approved_at ; `published` exige published_via api, `published_by_hand` exige hand. Un declencheur interdit de changer le statut d'un post publie.
- `insta_slots` : weekday (1 lundi a 7 dimanche), time_utc, lane, post_type par defaut, label, enabled. Garnie du calendrier par defaut : 7 creneaux feed (lun article 12:00, mar quiz 12:00, mer Kpopdle 12:00, jeu quiz 12:00, ven explainer 19:00, sam article 19:00, dim quiz 19:00) et 21 Stories (Kpopdle 05:00, anniversaires 09:00, debat 16:00, chaque jour).
- `insta_assets` : kind (owner_upload ou commons), file_path (bucket prive `insta-media`), author, licence (cc0, public_domain, cc_by, cc_by_sa, owner), source_url, commons_title, subject_adult, dimensions, sha256, `verified` (+ verified_by/at). La case verifiee est refusee par le SQL sans auteur, licence et (pour Commons) lien.
- `insta_ideas` : source (yg_life_rss, hello82_atom, gdelt), source_title, source_url (https, unique par source), source_date, status (new, accepted, dismissed), post_id.
- `insta_log` : run_id, kind (prepare, plan, render, publish, insights, token, ai, birthdays, admin), post_id, outcome (ok, dry, skip, fail), detail redige, `cost_usd` (somme mensuelle du plafond IA).
- `insta_settings` (1 ligne) : `paused` vrai, `dry_run` vrai, caps `{feed_per_day:2, story_per_day:5, min_gap_hours:3}`, `auto_types` (jamais article, explainer, birthday, debate : controle SQL), `auto_from` (null = tout passe par le tap), `birthday_template` (bday-2), account, quota, token_set_on, token_ok, token_checked_at.
- Fonctions : `insta_claim_post(id, run, stale_minutes)` (prise atomique, fermee a anon et authenticated), declencheurs `updated_at` et garde de statut final. Bucket prive `insta-media` (15 Mo, JPEG, PNG, WebP).

Fichier 002 (`002-idol-birth-facts.sql`), table fermee `idol_birth_facts` (cle `idol_id` vers `idols.id`) : wikidata_qid, musicbrainz_mbid, date et precision de chaque source, `birth_date` (date retenue), `resolution` (sources ou owner), `status` (verified, review), `deceased`, `controversy`, `needs_review`, `review_reason`, `minor_at_check`, dates de controle. Un CHECK impose la regle : une date retenue exige les deux sources identiques en precision jour, ou un arbitrage du proprietaire avec son compte. Fonction `idol_birthdays_upcoming(from, days)` : seule sortie, rend idol_id, mois, jour, date de fete ; jamais l'annee ; seulement verified, vivant, sans controverse, sans drapeau, majeur le jour de la fete.

## 2. Fichiers SQL, liens raw, lignes Verify

Liens (figes par ORCH sur 294def2, la tete de la PR au push) :
- https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.sql
- https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.rollback.sql
- https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.sql
- https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.rollback.sql

Chaque fichier : un seul bloc DO, idempotent (deuxieme passage : notice, rien ne change), sans begin/commit. 002 s'arrete si `public.idols` manque. 001 s'arrete si 1 a 5 des 6 tables existent. Aucun SQL n'est applique avant la sauvegarde du proprietaire.

Verify 001 : 6 tables ; 6 avec RLS ; `paused, dry_run` = true | true ; slots feed/story = 7 | 21 ; grants anon/authenticated = 0 ; privilege execute anon/authenticated sur les fonctions insta_ = false ; bucket `public, file_size_limit` = false | 15728640.
Verify 001 rollback : 0 table `insta_%`, 0 fonction `insta_%` (le bucket se vide et se supprime au tableau de bord).
Verify 002 : 1 table ; RLS = true ; grants anon/authenticated = 0 ; politiques = 0 ; execute anon/authenticated = false ; execute service_role = true.
Verify 002 rollback : 0 table, 0 fonction.

Preuves PGlite : `apps/quiz/src/lib/insta/insta-sql.test.ts` (21 tests : application, fermeture par role, idempotence, etats partiels, contraintes, prise atomique, derniere etape de statut, regle des deux sources, fonction des anniversaires dont mineurs, decedes, controverse, 29 fevrier, rollbacks).

## 3. Anniversaires importables (comptes seulement, aucune date)

Lancement unique de `apps/quiz/scripts/insta/birthdays-dry-run.mts` sur la liste committee `scripts/kpop/k2/data/k2-idols.json` (91 QIDs d'idols adultes du lot K2 ; seul le champ QID lu). Wikidata puis MusicBrainz (74 appels, 1 par seconde) :

| mesure | nombre |
|---|---|
| QIDs demandes | 91 |
| adultes avec accord des deux sources | 73 |
| litiges (dates differentes) | 2 |
| decedes | 0 |
| controverse (drapeau du proprietaire, en base : 0 ici) | 0 |
| needs_review au total (litiges et manques inclus) | 18 |
| mineurs | 0 |
| sans identifiant MusicBrainz | 16 |
| erreur MusicBrainz | 1 |
| non trouves sur Wikidata | 0 |

Cette liste ne couvre qu'une partie de l'effectif (idols du lot K2 seulement) ; le cron hebdomadaire part de `idols.wikidata_qid` en base.

## 4. Le code

- `apps/quiz/src/lib/insta/contract.ts` : types partages (voir section 5). `rows.ts` : types de lignes. `store.ts` : requetes (client service role, serveur seulement). `flags.ts`, `redact.ts`. `fake-db.ts` : double en memoire pour les tests.
- `apps/quiz/src/lib/insta/birthdays/` : `wikidata.ts` (requete de B1 section 3 adaptee a une liste de QIDs, P31, P569 meilleur rang avec precision, P570 en oui/non, P434 ; aucune propriete interdite de `allowlist.ts`), `musicbrainz.ts` (1 requete par seconde, `kpopVerse-birthdays/1.0 (+https://kpopquiz.org)`, aucune adresse personnelle), `decide.ts` (regle pure), `import.ts` (import hebdomadaire : lots de 40 QIDs, MusicBrainz seulement pour les lignes nouvelles, changees ou non resolues, 200 appels par passage au maximum, ne touche jamais `idols`).
- Cron `apps/quiz/src/app/api/cron/insta-birthdays/route.ts` : secret Bearer (ou admin meme origine, comme verse-refresh), `cronForSite(['kpop'])`, `INSTA_ENABLED` et `BIRTHDAYS_IMPORT`, repond `not_live` si le SQL manque ; reponse et journal : comptes seulement.
- Regles : une date passe seulement si Wikidata et MusicBrainz donnent la meme date complete (sinon needs_review avec une raison) ; P570 marque decede (un artiste MusicBrainz de type Person termine aussi, par prudence) ; mineurs stockes dans la table fermee, signales, jamais utilises ; l'arbitrage du proprietaire n'est jamais ecrase ; une date verifiee dont l'accord change passe en revue (`date_changed`) ; le drapeau controverse n'est jamais efface.
- Tests : `birthdays/birthdays.test.ts` (31), `insta-lib.test.ts`, `insta-sql.test.ts` (21), `route.test.ts` du cron. Fixtures inventees, fetch simule, aucun reseau.

## 5. Contrat pour les lanes C et D

Importer depuis `@/lib/insta/contract` (types, constantes, `TRANSITIONS`, `canTransition`, `ALWAYS_APPROVED`, `AUTO_ALLOWED`) et `@/lib/insta/store` (requetes). Charges utiles, union discriminee sur `type` : `QuizPayload` (origin, groupSlug, groupName, hubPath, color, coverTitle, questions[] avec source, answers[] avec source et `playerPercent` nullable), `KpopdlePayload` (gameNo, hints limites aux 5 indices permis, story, playUrl), `ArticlePayload` (title 60 max, summary, tag, source nommee, hubLine, image avec credit ou null pour l'export Canva, draftedBy), `ExplainerPayload`, `BirthdayPayload` (mois et jour seulement, photo creditee ou null), `DebatePayload` (stickerText a copier, a poster a la main).

Pour D (idempotence I3 6.2) : `insertPost` (dedupe_key, deuxieme insertion = null), `claimPost` (RPC atomique, deux crons en parallele : un seul gagne ; reprise apres 20 minutes), `saveContainer` (ids ecrits tout de suite, gardes par le jeton), `transitionPost` (update conditionnel sur le statut), `markPublishedByHand` (meme condition que la voie API), `releaseClaim`, `editPost` (retour en draft, approbation effacee), `logRun` (detail redige, jamais de jeton). Lire le jeton uniquement dans `lib/insta/env.ts` (a creer par D). `flags.ts` : `instaEnabled`, `instaMode`, `dryRun(settings.dry_run)` (le dry run reste actif si l'env ou la base le demande), `aiDraftsOn`, `aiMonthlyCap`, `aiSpendThisMonth` dans le store.
Pour C : `listPosts`, `listSlots/saveSlot/deleteSlot`, `listAssets/insertAsset/setAssetVerified`, `listIdeas/insertIdeas/setIdeaStatus`, `getSettings/updateSettings`, `recentLog`. Anniversaires : lire `idol_birth_facts` par le client service role ; l'usage normal passe par `idol_birthdays_upcoming`. Les litiges se tranchent en ecrivant `resolution='owner'`, `resolved_by`, `birth_date`, `status='verified'`, `needs_review=false`.

## 6. Requests to ORCH

1. Cron hebdomadaire, entree a ajouter dans `apps/quiz/vercel.json` (tableau `crons`) : `{ "path": "/api/cron/insta-birthdays", "schedule": "30 6 * * 1" }` (lundi 06:30 UTC, la route est protegee et inerte tant que les drapeaux sont eteints).
2. Aucune route de page nouvelle : pas de changement de liste blanche (`check-route-allowlist` passe : 553 routes).
3. Section 7 de `flags-env.md` : un bloc "INSTA-1" ajoute en fin de fichier (hors des trois tables du test de contrat).
4. Fixer le SHA dans les liens raw ci-dessus.

## 7. Portes

- `./node_modules/.bin/tsc --noEmit -p .` : vert.
- vitest cible (`src/lib/insta`, route du cron) : 4 fichiers, 74 tests verts. Suite complete (sans env.sh offline) : 12788 verts, 2 rouges hors lane : `kpopdle-photos-script.test.ts` (attend un dossier nomme KpopQuizzV2, le worktree s'appelle autrement) et `site/contract.test.ts` lanes (OWNERSHIP.json contient la lane INSTA, ajoutee par ORCH, que LANES.md ne liste pas : a corriger par ORCH). `series-images.test.ts` a echoue une fois en charge, vert seul.
- `check-route-allowlist.mts` : passe (553 routes). `check-docs-secrets.mts` : passe.
- Aucun tiret long ni demi-cadratin dans les fichiers ajoutes (grep vide).
- Pas de build (panne Turbopack signalee par ORCH ; la lane n'ajoute aucune page).
