# INSTA-1, couloir D : publication et planification

Branche `insta-1-d` (depuis `insta-1` 351e5c4). Aucun SQL nouveau : tout repose sur les tables et la fonction `insta_claim_post()` du couloir A. Aucun appel reseau reel, aucun secret, aucune donnee reelle dans les tests.

## Modules (tous sous `apps/quiz/src`)

| module | role |
|---|---|
| `lib/insta/env.ts` | seul lecteur du jeton et de l'identifiant de compte (plus `INSTA_GRAPH_VERSION`, `INSTA_TOKEN_SET_ON`, `VERCEL_ENV`) |
| `lib/insta/meta/client.ts` | client Meta (API Instagram avec connexion Instagram, `graph.instagram.com`), fetch injecte |
| `lib/insta/publish/media.ts` | interfaces injectees : `SlideRenderer`, `MediaHost`, `RightsGate` |
| `lib/insta/publish/guard.ts` | legende finale, garde de droits integree, controle JPEG et nombre de diapos |
| `lib/insta/publish/caps.ts` | plafonds par jour (2 feed, 5 Stories) et ecart de 15 minutes entre deux Stories |
| `lib/insta/publish/run.ts` | `runPublisher` : la logique de publication |
| `lib/insta/publish/wire.ts` | le seul fichier que l'ORCH branche (rendu, hebergement, garde de droits) |
| `lib/insta/publish/cron.ts` | prevol commun des routes (secret, drapeau, production, SQL appliquee) |
| `lib/insta/schedule/{types,quiz-pool,plan,sources,run}.ts` | planificateur hebdomadaire (plan pur, lectures reelles, ecriture) |
| `lib/insta/insights/run.ts`, `lib/insta/alerts/alerts.ts` | statistiques, controle du jeton, alertes |
| `app/api/cron/insta-publish`, `insta-schedule`, `insta-insights` | les trois routes cron |

Client Meta : conteneurs image et Story, carrousel de 10 elements au plus, lecture du statut d'un conteneur avant tout nouvel essai, lecture du quota de publication avant chaque post, permalien, medias recents, statistiques de compte et de post. Le jeton ne passe que dans l'en-tete `Authorization` ; les ecritures sont en corps de formulaire ; les erreurs sont expurgees. `createMetaClient({ allowWrites: false })` leve `MetaWriteBlocked` : en essai a blanc, aucune ecriture ne peut partir meme par erreur.

## Crons

| route | horaire | comportement |
|---|---|---|
| `/api/cron/insta-publish` | `7,22,37,52 * * * *` | publie les posts approuves dont l'heure est dans les 45 minutes ; un post manque de plus de 6 h passe en `failed` (`missed_slot`), jamais publie en retard |
| `/api/cron/insta-schedule` | chaque dimanche (voir demandes ORCH) | cree les brouillons de la semaine suivante, tourne meme en pause, n'appelle jamais Meta |
| `/api/cron/insta-insights` | `17 */6 * * *` | lectures seules : compte (sert aussi de controle du jeton), quota, statistiques des posts a +24 h et +7 jours (Stories a +20 h), alertes, retention (journal 180 jours, statistiques 2 ans) |

Toutes : 404 sans le secret cron, `{ ok: true, skipped: 'disabled' }` sans `INSTA_ENABLED`, `not_production` hors production, `not_live` si le SQL n'est pas applique. La publication exige en plus `INSTA_MODE=api`, la pause levee et un jeton.

## Calendrier du planificateur

Lundi article, mardi quiz, mercredi Kpopdle, jeudi quiz, vendredi explicatif, samedi article, dimanche quiz. Chaque jour : Story indice Kpopdle et Story debat (le debat est marque `manual`, a poster a la main). Stories d'anniversaire depuis `idol_birthdays_upcoming()` (jour et mois seulement) ; anniversaire en feed seulement pour les 30 groupes les plus joues, 3 par semaine au plus, avec 3 h d'ecart minimum. Articles et explicatifs seulement depuis les idees `accepted` (le titre de la source n'est jamais copie : titre et resume restent vides pour le proprietaire). Quiz : 5 questions, chacune avec sa source, issues des fichiers de trivia verifies et des quiz Team ; aucune question reprise ; le pourcentage de joueurs est toujours omis (aucun assistant existant). Kpopdle : seulement generation, annee de debut, agence, position, taille du groupe ; jamais de date ni d'annee de naissance, jamais la reponse ; aucun post si l'idole du jour a moins de 18 ans ou si son age est inconnu. Tous les brouillons ont une legende vide et le statut `draft`.

## Preuve d'idempotence (publication)

Sept couches, chacune testee (`publish/run.test.ts`, `publish/e2e-dry-run.test.ts`) :

1. `dedupe_key` unique en base : le planificateur lance trois fois en parallele cree chaque brouillon une seule fois.
2. `insta_claim_post()` (couloir A) : une seule prise gagne ; deux crons en parallele, un seul publie, l'autre repond `skip`.
3. Les identifiants de conteneur sont ecrits en base des leur creation : un essai suivant reprend le meme conteneur, jamais un second.
4. Avant tout essai, lecture du statut du conteneur (`FINISHED`, `IN_PROGRESS`, `ERROR`, `EXPIRED`) ; seuls `ERROR` et `EXPIRED` recreent un conteneur.
5. Avant `media_publish`, controle « deja publie ? » : identifiant media connu, sinon recherche dans les medias recents.
6. Crash simule apres `media_publish` et avant l'ecriture en base : l'essai suivant retrouve le media et marque `published` sans republier (test `crashOnPublishedWrite`).
7. Garde de statut final : la mise a `published` ne s'applique qu'a un post encore `scheduled` tenu par le meme jeton de prise ; une prise perimee est reprise apres expiration.

Test de bout en bout : planificateur, brouillon, approbation, essai a blanc (rien ne part, un seul `dry` journalise), publication reelle sur Instagram factice, `published` ; deux executions en parallele : exactement un `media_publish` et un seul carrousel cree ; executions suivantes : toujours un.

## Plafonds

2 posts feed et 5 Stories par jour (UTC, lus dans `insta_settings.caps`), 15 minutes entre deux Stories, marge de 5 sur le quota Meta lu avant chaque post, 3 echecs maximum par post (puis `failed` et alerte).

## Interrupteurs

Dans l'ordre : `INSTA_ENABLED` (tout est inerte sans lui), production seulement, `INSTA_MODE` (`kit` par defaut : jamais d'appel Meta), `insta_settings.paused` (vrai par defaut), jeton present, essai a blanc (`INSTA_DRY_RUN` et `insta_settings.dry_run` doivent tous deux etre leves), garde de droits rejouee juste avant chaque appel Meta, plafonds. L'essai a blanc execute tout sauf les deux appels d'ecriture Meta.

## Ce qui attend le branchement du rendu (ORCH)

`publish/wire.ts` exporte `slideRenderer()` qui leve `RendererNotWired` tant que le couloir B n'est pas fusionne : le cron refuse alors de publier, compte un echec et ecrit l'alerte `renderer_not_wired` (testee). `mediaHost()` (seau prive `insta-media`, URL signees 7200 s) et `rightsGate()` (garde integree, actifs stockes, anniversaires) sont deja fournis. A faire : remplacer le corps de `slideRenderer()` par le rendu du couloir B et, si B fournit sa propre garde, l'enchainer avec `allOf` (les commentaires de `wire.ts` le detaillent).

## Demandes a l'ORCH

1. Entrees `apps/quiz/vercel.json` :
   - `{ "path": "/api/cron/insta-publish", "schedule": "7,22,37,52 * * * *" }`
   - `{ "path": "/api/cron/insta-schedule", "schedule": "0 18 * * 0" }` (dimanche 18 h UTC, avant le lundi qui est rempli)
   - `{ "path": "/api/cron/insta-insights", "schedule": "17 */6 * * *" }`
2. Brancher `slideRenderer()` (voir ci-dessus).
3. Liste blanche des routes : `check-route-allowlist.mts` passe sans modification (556 routes) ; les trois routes sont sous `/api/cron/`, deja protegees par le secret.
4. Couloir C : les brouillons du planificateur ont legende et hashtags vides, `slot_id` renseigne, `numbers` vide ; le panneau doit permettre de rediger la legende avant l'approbation. Le gabarit de la Story Kpopdle attend `story.{hintIndex, hintCount, clueLabel, clueValue}` dans la charge utile.
5. Le proprietaire pose `INSTA_TOKEN_SET_ON` (ou `insta_settings.token_set_on`) a la creation du jeton, sinon l'alerte `token_date_missing` se leve.

## Points ouverts

- Revue d'application Meta (App Review) : publier sur son propre compte professionnel avec un jeton genere dans le tableau de bord de l'application fonctionne en mode developpement pour les comptes testeurs ajoutes a l'application ; l'acces avance (`instagram_business_content_publish`) n'est exige que pour des comptes tiers. A confirmer par le proprietaire dans le tableau de bord Meta ; non verifiable hors ligne.
- Les noms de metriques d'insights et la version `v23.0` suivent la documentation connue ; a reverifier a la premiere lecture reelle (les valeurs absentes restent `null`, jamais 0).
- Le jeton longue duree dure 60 jours : alertes a 45, 52 et 60 jours ; le renouvellement reste manuel.
- Pas de specification Playwright pour ce couloir (aucune interface).

## Portes (hors ligne)

Resultats exacts (depuis `apps/quiz`, hors ligne sauf mention) :

- `tsc --noEmit -p .` : 0 erreur.
- Vitest cible (`lib/insta/{publish,schedule,insights,meta}` et les trois routes cron) : 10 fichiers, 126 tests, tous passes ; apres l'ajout de la porte `isCronAuthorized(req)` dans les routes : 5 fichiers, 46 tests passes (gardes R1 et routes insta).
- Suite unitaire complete via le verrou (sans enveloppe hors ligne) : 765 fichiers sur 767 passes, 12983 tests passes, 4 echecs, tous expliques :
  - `r1-source-guards` (porte `isCronAuthorized(req)` litterale dans chaque route cron) : corrige dans mes trois routes, rejoue : passe.
  - `admin-lock.static` MFA (delai de chargement de 12,5 s) : passe seul.
  - `admin-lock.static` (deux tests, route `insta-birthdays` du couloir A) : corrige par l'ORCH sur `insta-1` (commit 489503b), rien a faire de mon cote.
- `check-route-allowlist.mts` : passe, 556 routes de pages. `check-docs-secrets.mts` : passe, 6584 fichiers suivis.
- Build kpop via le verrou, hors ligne : `BUILD_EXIT=0` (compilation en 68 s ; les lectures Supabase echouent hors ligne comme prevu). `.next` supprime ensuite.
- Aucun tiret cadratin, demi-cadratin, point de suspension ni emoji dans le texte ajoute.
