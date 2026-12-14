# Communauté Bunnyverse : ce que tu fais, et quand (COMMUNITY-1)

Rien ne s'ouvre tout seul. Le code arrive éteint : tous les drapeaux de la communauté sont absents par défaut, et sans eux
kpopquiz.org et /anime gardent exactement leurs pages d'aujourd'hui, le `/community` du hub répond 404 et chaque nouvelle route
`/api/community/*` répond 404. Tu ouvres étape par étape : S5 (fusion, sans SQL), S6 (bêta privée sur invitation), S7 (ouverture),
S8 (e-mails puis indexation).

Aucun agent n'a créé de compte KLIPY, vu ou manipulé une clé, changé une variable Vercel ou écrit en production.

## Règles pour coller le SQL

- Supabase, SQL Editor du projet de production, **un fichier à la fois, dans l'ordre** : C01 à C06, puis C06v, puis C07, puis AM01, AM01v et AM02, puis LC01, puis C08 et LC02.
- **Jamais entre 23:50 et 00:30 UTC** (les crons du jour tournent à ce moment-là). AM01, AM01v et AM02 le refusent d'eux-mêmes : dans cette fenêtre, le bloc s'arrête avec "refused between 23:50 and 00:30 UTC" et n'écrit rien ; recolle-le après 00:30.
- Les liens bruts, figés sur le SHA de la PR, sont dans le corps de la PR. Colle le contenu du lien, pas une copie locale.
- Chaque fichier est un seul bloc `DO` : s'il échoue, il n'écrit rien. Il est rejouable : un second passage ne change rien.
- Après chaque fichier, lance ses lignes Verify (section "Le SQL, fichier par fichier" ci-dessous, les mêmes qu'en tête du
  fichier) et colle les résultats dans la PR.
- Retour arrière : le fichier `.rollback.sql` du même nom, dans l'ordre inverse. C01 à C06 et LC01 refusent de tourner tant
  que leurs données existent (membres, messages, posts, signalements, notifications de la communauté) ; LC02 refuse dès qu'un
  membre a le badge ; C07 enlève seulement le déclencheur ; C08 supprime exactement les posts importés et ce qui a été écrit
  sous eux depuis. Pour AUTOMOD-1 : AM02, puis AM01v (ne change rien), puis AM01, et seulement ensuite C04 et C05, qui
  refusent tant que AM01 est appliqué.

## Les clics, dans l'ordre (K-01 à K-14 du plan 12.3, puis K-G1 à K-G7 du plan 17.15)

**Les GIF restent éteints (ta décision du 12 décembre 2026 : non à KLIPY).** La clé de test est limitée à 100 appels par heure, ses conditions disent "personal and non-commercial" et KLIPY met ses pubs dans les résultats. Les clics K-G1 à K-G7 sont donc en attente : ne crée pas de compte KLIPY et ne pose ni `NET_COMMUNITY_GIFS` ni `NET_COMMUNITY_GIF_PROVIDER`. Sans eux, le bouton GIF n'existe pas et les routes GIF répondent 404. Ils restent décrits ici pour le jour où un autre fournisseur, ou une autre offre de KLIPY, sera choisi.

| Clic | Ce que tu fais | Quand |
|---|---|---|
| K-01 | Valider les décisions D-01 à D-39 et répondre à O-1 à O-6. | S0 : fait le 24 novembre 2026. |
| K-02 | Vérifier que la sauvegarde quotidienne du jour existe et que l'usage est loin du quota (le plafond de dépense peut geler le projet). | Juste avant K-03. |
| K-03 | Coller C01 à C06, puis C06v, puis C07, puis AM01, AM01v et AM02 dans le SQL Editor, un par un et dans l'ordre, lancer les lignes Verify de chacun, coller les résultats dans la PR. **Pas avant les lots CM-1b puis AUTOMOD-1** (décision du 13 décembre 2026) : ils changent encore ce SQL (contraintes en NOT VALID, gardes des retours arrière, nouvelles catégories du filtre). Le code fusionné sans le SQL reste fermé. | Après CM-1b et AUTOMOD-1, depuis les liens bruts de leur PR. |
| K-04 | Fusionner la PR avec "Create a merge commit", titre `[deploy: kpop, anime, hub]`, sans aucun SQL et sans aucun drapeau `NET_COMMUNITY*`, vérifier le déploiement (drapeaux éteints), lire le rapport de parité. | S5, maintenant, après les cartes. |
| K-05 | Vercel, projets kpopquiz, otakuquiz et fandomverse : `NET_COMMUNITY=1`, `NEXT_PUBLIC_NET_COMMUNITY=1`, `NET_COMMUNITY_CHAT=1`, puis redéployer (une variable `NEXT_PUBLIC_` ne prend effet qu'au build). | S6. |
| K-06 | Lire et signer l'évaluation des risques du UK Online Safety Act : `docs/community/RISK-ASSESSMENT.md` (contenus illégaux, accès des enfants). | Avant S6. |
| K-07 | Faire valider par ton conseil les brouillons des conditions et de la confidentialité des 3 sites : `docs/community/LEGAL-DRAFTS.md` (CM-1b MOD4 et MOD5 : 13 et 14 ans, accord parental, modération, recours, durées de conservation). Ils ne s'affichent qu'avec `NET_COMMUNITY` ; une correction du conseil se reporte dans `apps/quiz/src/lib/community/legal/` (un test vérifie que les deux disent la même chose). Mettre à jour les dates "last updated" le jour de la mise en ligne. Approuver aussi la page des règles (`PR-TEXT.md`, bloc c). | Avant S6, avant tout `NET_COMMUNITY`. |
| K-08 | Recruter : approuver l'annonce aux 100 meilleurs joueurs, poster sur le serveur Discord, faire passer les entretiens, nommer dans la console (`/admin/community`, onglet Roles). Chaque modérateur crée lui-même son compte et active lui-même la double authentification : personne ne le fait à sa place, aucun agent ne crée de compte. Un espace de fandom n'ouvre jamais sans 2 bénévoles formés (O-3). Avec un seul bénévole, seules les Lounges de kpopquiz.org et de /anime peuvent ouvrir : BTS, Stray Kids et la Lounge du hub en demandent 2 (C01-core.sql:1503). Un bénévole en probation (30 jours) compte aujourd'hui : à toi de dire si cela te va. | Avant S6. |
| K-09 | Vérifier que chaque modérateur nommé a activé la double authentification (TOTP) : colonne "Two-step" de l'onglet Roles de la console. Sans elle, un modérateur ne voit la file qu'en lecture, et depuis CM-1b il ne compte plus pour ouvrir un espace (il faut un facteur vérifié). | S6, avant d'ouvrir un espace. |
| K-10 | Coller `launch/LC01-launch-spaces.sql` (ta ligne de propriétaire et les 5 espaces prévus, tous en `planned` et sur invitation) et lancer ses lignes Verify. Puis `launch/LC02-founding-badge.sql`, avant d'ouvrir le premier espace (fichier 10 ci-dessous). Créer les codes d'invitation dans la console (onglet Spaces ; un code ne s'affiche qu'une fois) et les envoyer au groupe de bêta. | S6. |
| K-11 | Vercel Firewall, sur chacun des trois projets : une règle de limite de débit sur `/api/community/*`, par exemple 120 requêtes par minute et par IP (pas à pas dans `PR-TEXT.md`). | S6. |
| K-12 | Lire chaque semaine le rapport Realtime de Supabase. Le plafond de dépense reste activé (500 connexions, alerte à 350, O-4). Après 2 semaines au-dessus de 350 connexions au pic, décider du plafond. | À partir de S6. |
| K-13 | Passer l'accès des espaces ouverts à `open` dans la console. Plus tard `NET_COMMUNITY_EMAIL=1` après une semaine propre, puis `NET_COMMUNITY_INDEXING=1` après 4 semaines et 5 posts mis en avant éligibles, chaque fois avec un redéploiement. | S7 pour l'accès, puis S8 pour les deux drapeaux. |
| K-14 | Chaque semaine : la file des déblocages, les propositions de repos, les appels de plus de 7 jours, les escalades (pas à pas dans `PR-TEXT.md`). | À partir de S7. |
| K-15 | Allumer les règles automatiques une par une (AUTOMOD-1). Toutes les nouvelles démarrent en shadow : elles écrivent dans le journal ce qu'elles auraient fait et ne changent rien pour le fan. Console, onglet Filters, panneau "Automatic rules" : lis le compte sur 7 jours de chaque règle, regarde dans la file ce qu'elle aurait attrapé, puis passe-la en `on`. Commence par le grooming et `contact_handle_weak`. Les 980 lignes de termes en shadow (dont LDNOOBW) ne changent pas avec ce bouton : la console ne montre pas encore le mode d'une ligne, il se change dans le SQL Editor, une catégorie à la fois, par exemple `update public.cm_filter_terms set mode = 'on' where created_by is null and mode = 'shadow' and category = 'grooming';`. | À partir de S6, après une semaine de shadow. |
| K-G1 | Créer toi-même le compte partenaire KLIPY (bouton "Create API Key" de https://docs.klipy.com/, ton e-mail, ton mot de passe). Créer une plateforme "Bunnyverse" et une clé de test avec "Advertisements" désactivé. Régler le contenu au niveau le plus strict proposé. | Avant la fin de S2 : le fournisseur fixture couvre le build et les tests jusque-là. S2 est passée, donc maintenant. |
| K-G2 | Écrire au support KLIPY depuis ce compte et demander un oui ou un non écrit sur : (1) appeler l'API seulement depuis notre serveur ; (2) faire passer les médias par notre domaine sans transmettre l'IP du visiteur, avec un cache navigateur de 24 h ; (3) garder les résultats de recherche 10 à 15 minutes et les métadonnées 24 heures ; (4) l'attribution exacte pour un chat web et un post web ; (5) leurs conditions de traitement des données au sens du RGPD et le lieu de traitement ; (6) si un `customer_id` par utilisateur est obligatoire. Colle la réponse (sans clé) dans `docs/community/GIF-PROVIDER.md`. **Sans le oui écrit de KLIPY sur le proxy des médias (question 2), les GIF restent éteints.** | Avant S6. |
| K-G3 | Seulement après un oui à K-G2. Vercel, les trois projets : `KLIPY_API_KEY` en variable Sensitive (clé de production en Production, clé de test en Preview) et `NET_COMMUNITY_GIF_PROVIDER=klipy`, puis redéployer. | S6. |
| K-G4 | Dans le panneau KLIPY, demander l'accès production de la clé : catégorie "community chat", utilisateurs actifs mensuels "under 1,000", un enregistrement d'écran de moins de 25 Mo du sélecteur sur le déploiement de preview. | Pendant la semaine de bêta S6. |
| K-G5 | Vercel Firewall : une règle sur `/api/community/gifs/m/*`, 600 requêtes par minute et par IP, à côté de K-11. | S6. |
| K-G6 | Approuver avec K-07 le paragraphe de confidentialité des GIF (17.10) et le texte de la règle R7 (17.9), dans le même fichier `PR-TEXT.md`. | Avant S6. |
| K-G7 | `NET_COMMUNITY_GIFS=1` sur les trois projets après une semaine de bêta propre avec les GIF sur o1-dev et sur la preview, puis redéployer. | S7. |

### Les mêmes clics, dans le temps

- **Maintenant :** rien pour les GIF (en attente, voir plus haut).
- **Avant S6 :** K-06, K-07, K-08.
- **S5 :** K-04 (fusion sans SQL, drapeaux éteints).
- **Après CM-1b et AUTOMOD-1 :** K-02, K-03 (C01 à C06, C06v, C07, AM01, AM01v, AM02).
- **S6 :** K-10 (LC01, puis LC02 avant la première ouverture), K-09, K-05, K-11 ; K-12 chaque semaine dès S6.
- **S7 :** K-13 (accès `open`) ; K-14 chaque semaine dès S7 ; K-15 une règle à la fois, après une semaine de shadow.
- **S8 :** K-13 (`NET_COMMUNITY_EMAIL`, puis `NET_COMMUNITY_INDEXING`), et C08 en option.

### Ce que l'audit du 13 décembre laisse avant chaque étape (CM-1b)

Fait dans CM-1b : MOD1, MOD3, MOD6, UX1, UX2, UX3, UX6, SEC1, SEC3, SEC4, OPS2 à OPS7, REG1 à REG4, et les brouillons MOD4
et MOD5. Ce qui reste, rangé avant l'étape qu'il bloque :

- **Avant le SQL (K-03) :** le lot AUTOMOD-1 (il change encore C04 et ajoute ses fichiers AM). MOD7, MOD8, MOD9, MOD10, MOD11,
  MOD12 et le mode nuit de MOD2 sont dans AUTOMOD-1.
- **Avant S6 (bêta) :** K-07 avec ton conseil (MOD4 et MOD5). SEC2 : le texte d'un fan effacé reste dans la copie d'un
  signalement jusqu'à 365 jours après sa clôture (C05-growth.sql, purge du snapshot), décision RGPD à prendre avec ton
  conseil. MOD2 : recruter au moins 1 bénévole (K-08).
- **Avant l'ouverture publique (K-13, accès `open`) :** rien de plus côté code. Les entrées depuis les quiz n'apparaissent
  que pour un espace `open` en accès `open` (UX1).
- **Avant l'email (`NET_COMMUNITY_EMAIL`) :** OPS8 (non détaillé dans l'audit).
- **Avant l'indexation (`NET_COMMUNITY_INDEXING`) :** REG5 à REG8 (non détaillés). Pour un vrai passage e2e de la
  communauté, lance Playwright avec `COMMUNITY_E2E=1` : une condition manquante échoue au lieu de sauter (REG3).
- **Avant les GIF :** OPS1.
- **Plus tard :** UX5, UX7 à UX14, SEC5 à SEC10, OPS9, OPS11, OPS12. L'audit ne donne que leurs numéros : il faut les notes
  des auditeurs pour les traiter.

## Le SQL, fichier par fichier

Dossier `docs/pending-migrations/community/`, dans cet ordre :

| Ordre | Fichier | Quand |
|---|---|---|
| 1 | `C01-core.sql` | K-03, après CM-1b et AUTOMOD-1 |
| 2 | `C02-chat.sql` | K-03 |
| 3 | `C03-posts.sql` | K-03 |
| 4 | `C04-safety.sql` | K-03 |
| 5 | `C05-growth.sql` | K-03 |
| 6 | `C06-notifications.sql` | K-03 |
| 7 | `C07-deletion.sql` | K-03 |
| 7 bis | `AM01-automod.sql` | K-03, juste après C07 |
| 7 ter | `AM01v-validate.sql` | K-03, juste après AM01, collage à part |
| 7 quater | `AM02-terms.sql` | K-03, juste après AM01v |
| 8 | `launch/LC01-launch-spaces.sql` | S6 (K-10) |
| 9 | `C08-legacy-import.sql` (option) | S8, sur ton go |
| 10 | `launch/LC02-founding-badge.sql` (option, oui à O-6) | S6 (K-10), juste après LC01 |

Les valeurs attendues sont celles d'une base de production qui n'a encore rien de la communauté. Les lignes "pas une requête"
décrivent un test qui tourne dans un bloc annulé : ces tests (`tests/*.sql`) ne tournent que sur la base de test, jamais en
production ; ils sont passés sur o1-scratch au S4.

### 1. `C01-core.sql`

**Quand :** S5 (K-03), après la sauvegarde (K-02).

**Ce qu'il crée :** Les 10 tables du cœur : le personnel (`cm_staff`), les espaces, les salons, les membres, les profils de communauté, la tranche d'âge (`cm_age`, illisible par le navigateur), le journal de modération en ajout seul (avec sa séquence `cm_bundle_seq`), les sanctions, les notes des modérateurs et les compteurs de débit (`cm_rate_hits`). Les fonctions d'aide de tous les fichiers suivants, les miroirs SQL de la matrice 6.2 et des limites 6.3, et les fonctions d'onboarding, d'acceptation des règles, d'adhésion, de rôles et d'administration des espaces. L'attribution du badge "Founding member" à l'adhésion (sans effet tant que LC02 n'est pas collé). Aucune ligne insérée, aucune table existante modifiée.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 9 tables du cœur ont la RLS. Attendu : 9

   ```sql
   select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_staff','cm_spaces','cm_channels','cm_members','cm_profiles','cm_age','cm_mod_actions','cm_sanctions','cm_member_notes') and relrowsecurity;
   ```

2. Aucun espace n'existe encore. Attendu : 0

   ```sql
   select count(*) from public.cm_spaces;
   ```

3. `cm_viewer_state` renvoie la date des règles acceptées et de l'âge déclaré. Attendu : t

   ```sql
   select pg_get_functiondef('public.cm_viewer_state(text)'::regprocedure) like '%age_declared_at%' and pg_get_functiondef('public.cm_viewer_state(text)'::regprocedure) like '%rules_accepted_at%';
   ```

4. Le titre de la notification `cm_mod`. Attendu : `A moderator removed your message. See why.`

   ```sql
   select public.cm_notif_title('cm_mod', '[]'::jsonb);
   ```

5. Le titre de la notification `cm_appeal`. Attendu : `Your appeal was decided.`

   ```sql
   select public.cm_notif_title('cm_appeal', '[]'::jsonb);
   ```

6. Aucune notification de la communauté n'a son code pour titre. Attendu : 0

   ```sql
   select count(*) from public.creator_notifications where type like 'cm\_%' and title = type;
   ```

7. `cm_rate_hits` a la RLS. Attendu : 1

   ```sql
   select count(*) from pg_class where relname = 'cm_rate_hits' and relrowsecurity;
   ```

8. `anon` n'a aucun privilège de lecture ou d'écriture sur les colonnes privées de `cm_staff` et `cm_members`. Attendu : 0

   ```sql
   select count(*) from information_schema.column_privileges where grantee = 'anon' and table_name in ('cm_staff', 'cm_members') and column_name in ('note', 'granted_by', 'last_seen_at', 'probation_until', 'last_staff_action_at') and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE');
   ```

9. Le déclencheur du badge "Founding member" existe. Attendu : 1

   ```sql
   select count(*) from pg_trigger where tgname = 'cm_members_founding_trg' and tgrelid = 'public.cm_members'::regclass;
   ```

10. Pas une requête à lancer en production : avec le badge défini, un fan qui rejoint un espace 29 jours après son ouverture a le badge du site une fois, un fan qui rejoint au jour 31 ne l'a pas ; sans badge défini, rien n'est inséré. Prouvé par `tests/t02-identity-and-membership.sql` sur la base de test.

11. Le déclencheur d'ajout seul du journal de modération existe. Attendu : 1

   ```sql
   select count(*) from pg_trigger where tgname = 'cm_mod_actions_append_only' and tgrelid = 'public.cm_mod_actions'::regclass;
   ```

12. `cm_onboard` : `anon` non, `authenticated` non, `service_role` oui. Attendu : f, f, t

   ```sql
   select has_function_privilege('anon', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute'), has_function_privilege('authenticated', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute'), has_function_privilege('service_role', 'public.cm_onboard(uuid,date,smallint,boolean,boolean)', 'execute');
   ```

13. Les 6 politiques des tables du cœur. Attendu : 6

   ```sql
   select count(*) from pg_policies where schemaname = 'public' and tablename in ('cm_spaces','cm_channels','cm_members','cm_staff','cm_profiles','cm_sanctions');
   ```

14. Les miroirs de la matrice et des limites répondent. Attendu : 3, 1000, 2

   ```sql
   select public.cm_min_rank('ban_permanent'), public.cm_const('chatBody'), public.cm_rank('moderator');
   ```

15. Le nombre de fonctions `cm_`. Attendu : 50 ou plus (les fichiers suivants en ajoutent)

   ```sql
   select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_%';
   ```

### 2. `C02-chat.sql`

**Quand :** S5 (K-03), juste après C01.

**Ce qu'il crée :** Les 8 tables du chat : messages, historique des modifications, réactions (avec leur compteur), épingles, marqueurs de lecture, événements (avec l'auteur et la note d'une annulation), rappels d'événement et métadonnées des GIF (`cm_gif_media`, aucune politique : le navigateur n'y lit rien). Les fonctions du chat (envoi, modification, suppression, réactions, épingles, historique, recherche de membres, événements), `cm_topic_ok` et la politique Realtime `cm_receive` sur `realtime.messages` ; la politique du mode Live (`live_rooms_receive`) reste en place. Le côté chat des GIF (forme stricte du champ `gif`, jamais une URL venue du client).

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 8 tables du chat ont la RLS. Attendu : 8

   ```sql
   select count(*) from pg_class where relname in ('cm_messages','cm_message_edits','cm_reactions','cm_pins','cm_reads','cm_events','cm_event_reminders','cm_gif_media') and relrowsecurity;
   ```

2. La politique Realtime `cm_receive` existe. Attendu : 1

   ```sql
   select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'cm_receive';
   ```

3. `cm_events` a les colonnes `cancelled_by` et `cancel_note`. Attendu : 2

   ```sql
   select count(*) from information_schema.columns where table_name = 'cm_events' and column_name in ('cancelled_by', 'cancel_note');
   ```

4. Une seule fonction `cm_event_upsert`, à 13 arguments. Attendu : 1, 13

   ```sql
   select count(*), max(pronargs) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_event_upsert';
   ```

5. La politique du mode Live est toujours là. Attendu : 1

   ```sql
   select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'live_rooms_receive';
   ```

6. `cm_messages.gif` est en jsonb. Attendu : jsonb

   ```sql
   select data_type from information_schema.columns where table_name = 'cm_messages' and column_name = 'gif';
   ```

7. Les 3 contraintes du GIF et du contenu d'un message. Attendu : 3

   ```sql
   select count(*) from pg_constraint where conname in ('cm_messages_gif_shape','cm_messages_gif_kind','cm_messages_has_content');
   ```

8. Aucune politique sur `cm_gif_media`. Attendu : 0

   ```sql
   select count(*) from pg_policies where tablename = 'cm_gif_media';
   ```

9. `cm_topic_ok` : `anon` non, `authenticated` oui. Attendu : f, t

   ```sql
   select has_function_privilege('anon', 'public.cm_topic_ok(text)', 'execute'), has_function_privilege('authenticated', 'public.cm_topic_ok(text)', 'execute');
   ```

10. `authenticated` ne peut pas lancer `cm_send` (tout envoi passe par le serveur). Attendu : f

   ```sql
   select has_function_privilege('authenticated', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute');
   ```

11. Les trois lectures internes du chat sont réservées à `service_role`. Attendu : t

   ```sql
   select bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_message_ctx', 'cm_message_out', 'cm_room_state');
   ```

12. Pas une requête à lancer en production : un message dont le GIF porte une clé `url` est refusé par `cm_messages_gif_shape`. Prouvé par `tests/t05-gifs.sql` sur la base de test.

### 3. `C03-posts.sql`

**Quand :** S5 (K-03), juste après C02.

**Ce qu'il crée :** Les 6 tables des posts : posts (avec l'index de recherche GIN et la série d'un post du Lounge), historique des modifications, commentaires (avec leur GIF), cœurs, sondages et votes. Les 15 fonctions des posts, du forum, des commentaires, des cœurs, des sondages, de la lecture d'un ancien post importé et de l'export des données d'un fan.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 6 tables des posts ont la RLS. Attendu : 6

   ```sql
   select count(*) from pg_class where relname in ('cm_posts','cm_post_edits','cm_comments','cm_hearts','cm_polls','cm_poll_votes') and relkind = 'r' and relrowsecurity;
   ```

2. L'index GIN de la recherche. Attendu : 1

   ```sql
   select count(*) from pg_indexes where tablename = 'cm_posts' and indexdef ilike '%using gin%';
   ```

3. Les 2 contraintes des commentaires (GIF et contenu). Attendu : 2

   ```sql
   select count(*) from pg_constraint where conname in ('cm_comments_gif_shape','cm_comments_has_content');
   ```

4. La colonne `series_group_id` de `cm_posts`. Attendu : 1

   ```sql
   select count(*) from information_schema.columns where table_name = 'cm_posts' and column_name = 'series_group_id';
   ```

5. `cm_legacy_post` est ouvert à `anon`, `cm_my_export` ne l'est pas. Attendu : t, f

   ```sql
   select has_function_privilege('anon', 'public.cm_legacy_post(text)', 'execute'), has_function_privilege('anon', 'public.cm_my_export(uuid)', 'execute');
   ```

6. Les 15 fonctions des posts. Attendu : 15

   ```sql
   select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_post_create','cm_post_edit','cm_post_delete','cm_post_pin','cm_comment','cm_comment_edit','cm_comment_delete','cm_heart','cm_poll_vote','cm_board','cm_get_post','cm_post_comments','cm_comment_children','cm_my_export','cm_legacy_post');
   ```

7. `cm_post_create` fermé à `authenticated`, `cm_board` ouvert à `anon`. Attendu : f, t

   ```sql
   select has_function_privilege('authenticated', 'public.cm_post_create(uuid,bigint,text,text,text,jsonb,text,text,jsonb,smallint,boolean,jsonb,text,text,integer)', 'execute'), has_function_privilege('anon', 'public.cm_board(bigint,text,text,text,text,text,integer)', 'execute');
   ```

8. Aucun post. Attendu : 0

   ```sql
   select count(*) from public.cm_posts;
   ```

9. Pas une requête à lancer en production : un post à 4 GIF au premier niveau est refusé (`cm:gif_limit`), un commentaire dont le GIF porte une clé `url` est refusé par `cm_comments_gif_shape`. Prouvé par `tests/t05-gifs.sql` sur la base de test.

### 4. `C04-safety.sql`

**Quand :** S5 (K-03), juste après C03.

**Ce qu'il crée :** Les 9 tables de sécurité : signalements, appels, blocages, termes des filtres (238 termes de départ), traces des filtres, liste blanche des liens (8 domaines de base), blocages de GIF, compteurs de débit des GIF et propositions de termes des modérateurs ; plus `cm_notice_hits`, le limiteur du formulaire d'avis public (une empreinte du jour, jamais l'adresse IP). La fonction interne `cm_mod_apply` (correction 1), la modération groupée en un seul avis (correction 2), les appels avec leur juge (correction 3), les avis, la lecture du journal, les filtres, les liens et le blocage d'un GIF partout.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 9 tables de sécurité ont la RLS. Attendu : 9

   ```sql
   select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_reports','cm_appeals','cm_blocks','cm_filter_terms','cm_filter_hits','cm_link_allow','cm_gif_blocks','cm_rate_buckets','cm_filter_proposals') and relrowsecurity;
   ```

2. Les termes de départ par catégorie. Attendu : contact 36, private_life 71, sasaeng 45, self_harm 45, sexual_idol 34, spam 7 (plus si tu as déjà ajouté des termes)

   ```sql
   select category, count(*) from public.cm_filter_terms group by category order by category;
   ```

3. Pas une requête à lancer en production : quand deux propositions identiques sont en attente, la seconde est refusée (`cm:duplicate`), elle est acceptée de nouveau après la décision sur la première. Prouvé par les cas partagés du contrat, lancés sur ces fichiers SQL.

4. Les 8 domaines de base. Attendu : 8 (plus si tu en as déjà ajouté)

   ```sql
   select count(*) from public.cm_link_allow where site_id is null;
   ```

5. `cm_gif_block` fermé à `authenticated`. Attendu : f

   ```sql
   select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute');
   ```

6. `cm_mod_apply` est interne : ni `authenticated` ni `service_role`. Attendu : f, f

   ```sql
   select has_function_privilege('authenticated', 'public.cm_mod_apply(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb,jsonb)', 'execute'), has_function_privilege('service_role', 'public.cm_mod_apply(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb,jsonb)', 'execute');
   ```

7. La liste des actions du journal contient `gif_block`. Attendu : t

   ```sql
   select pg_get_constraintdef(oid) like '%gif_block%' from pg_constraint where conname = 'cm_mod_actions_action_check';
   ```

8. Les 4 index uniques. Attendu : 4

   ```sql
   select count(*) from pg_indexes where schemaname = 'public' and indexname in ('cm_reports_one_per_reporter_idx', 'cm_appeals_bundle_user_key', 'cm_gif_blocks_gif_active_idx', 'cm_gif_blocks_term_active_idx');
   ```

9. Chaque ligne de `cm_staff_list` porte `appeals_against` et `appeals_reversed` (R-D-31). Attendu : t

   ```sql
   select pg_get_functiondef('public.cm_staff_list(uuid,bigint)'::regprocedure) like '%''appeals_against'', v_ap, ''appeals_reversed'', v_rev%';
   ```

10. Pas une requête à lancer en production : `cm_gif_block` sur un GIF utilisé par 1 message, 1 commentaire et 1 post répond `places = 3` et ne laisse aucune ligne avec ce GIF sans `removed`. Prouvé par `tests/t05-gifs.sql` sur la base de test.

### 5. `C05-growth.sql`

**Quand :** S5 (K-03), juste après C04.

**Ce qu'il crée :** Les 6 tables de croissance : demandes d'espace, candidatures de modérateur, codes d'invitation (seule leur empreinte est gardée), statistiques du jour, envois du résumé hebdomadaire et repos écartés. Les 17 fonctions : votes, forum des demandes, candidatures, invitations, lectures de la console, statistiques, et `cm_daily`, le travail du jour appelé par le cron Vercel (statistiques, fans de confiance, tranches d'âge, repos, purge des durées de conservation).

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 6 tables de croissance ont la RLS. Attendu : 6

   ```sql
   select count(*) from pg_class where relname in ('cm_space_requests','cm_mod_applications','cm_invites','cm_stats_daily','cm_digest_sends','cm_rest_dismissals') and relrowsecurity;
   ```

2. Aucune demande d'espace. Attendu : 0

   ```sql
   select count(*) from public.cm_space_requests;
   ```

3. L'index `NULLS NOT DISTINCT` des statistiques du jour. Attendu : 1

   ```sql
   select count(*) from pg_indexes where indexname = 'cm_stats_daily_day_key' and indexdef like '%NULLS NOT DISTINCT%';
   ```

4. Les 17 fonctions. Attendu : 17

   ```sql
   select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_invite_create','cm_redeem_invite','cm_vote_request','cm_request_board','cm_apply','cm_apply_withdraw','cm_apply_status','cm_rest_dismiss','cm_application_decide','cm_application_list','cm_admin_spaces','cm_site_facts','cm_stats','cm_daily','cm_daily_thread','cm_digest_batch','cm_digest_mark');
   ```

5. `cm_daily` : `authenticated` non, `service_role` oui. Attendu : f, t

   ```sql
   select has_function_privilege('authenticated', 'public.cm_daily(date)', 'execute'), has_function_privilege('service_role', 'public.cm_daily(date)', 'execute');
   ```

6. `cm_request_board` ouvert à `anon`. Attendu : t

   ```sql
   select has_function_privilege('anon', 'public.cm_request_board(text)', 'execute');
   ```

### 6. `C06-notifications.sql`

**Quand :** S5 (K-03), juste après C05.

**Ce qu'il crée :** Les 7 types de notification de la communauté dans `creator_notifications_type_check`, et la porte des préférences `gate_notification_prefs()` : mentions, réponses, commentaires et espaces vont dans la catégorie "community" (un fan peut la couper), rôles, modération et appels passent toujours. Protégé par les empreintes md5 de la production lues le 24 novembre 2026 : si la contrainte ou la porte a changé depuis, le fichier refuse et n'écrit rien. **Avec les corrections de quiz :** `docs/pending-migrations/quiz-corrections-schema.sql` (#140, pas encore collé) touche la même contrainte et la même porte. C06 passe en premier. Pour les corrections, colle désormais `community/QC-quiz-corrections-schema.sql` à la place de l'ancien fichier, qui refuse après C06. Le nouveau ne se colle qu'après C06 : avant C06 il refuse avec un message qui le dit et n'écrit rien (CM-1b CMB6). Il garde les types de la communauté. Si l'ancien a déjà été collé avant C06, C06 refuse sans rien écrire : colle `community/QC-quiz-corrections-schema.rollback.sql` (il défait aussi l'ancien), puis C06, puis `QC-quiz-corrections-schema.sql`. QC se colle seulement après C06 (CM-1b SEC4), et chaque fois suivi de `C06v-validate.sql`.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. La contrainte des types est exactement la liste attendue (sans le suffixe NOT VALID). Attendu : t

   ```sql
   select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID
2. La porte range `cm_mention` dans "community" et garde `community_comment` dans "social". Attendu : t

   ```sql
   select prosrc like '%WHEN ''cm_mention'' THEN ''community''%' and prosrc like '%WHEN ''community_comment'' THEN ''social''%' from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;
   ```

3. Le déclencheur de la porte existe une fois. Attendu : 1

   ```sql
   select count(*) from pg_trigger where tgrelid = 'public.creator_notifications'::regclass and tgfoid = 'public.gate_notification_prefs()'::regprocedure and not tgisinternal;
   ```

, '') = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;
   ```

   Puis : `select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;` Attendu : f, jusqu'à C06v.

2. La porte range `cm_mention` dans "community" et garde `community_comment` dans "social". Attendu : t

   ```sql
   select prosrc like '%WHEN ''cm_mention'' THEN ''community''%' and prosrc like '%WHEN ''community_comment'' THEN ''social''%' from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;
   ```

3. Le déclencheur de la porte existe une fois. Attendu : 1

   ```sql
   select count(*) from pg_trigger where tgrelid = 'public.creator_notifications'::regclass and tgfoid = 'public.gate_notification_prefs()'::regprocedure and not tgisinternal;
   ```

### 6 bis. `C06v-validate.sql` (CM-1b SEC3)

**Quand :** juste après C06, et à nouveau juste après QC si tu colles QC.

**Ce qu'il fait :** C06 ajoute la contrainte des types en NOT VALID : la table n'est verrouillée que le temps de l'ajout. Ce
collage à part vérifie les lignes existantes ; pendant ce contrôle, lectures et écritures de `creator_notifications`
continuent. Il ne change aucune ligne. Le retour arrière ne change rien.

**Lignes Verify :**

1. La contrainte est validée. Attendu : t

   ```sql
   select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;
   ```

2. Après C06 et C06v (QC non collé), la liste est celle de C06 : la requête 1 de C06 ci-dessus, attendu t. Après QC et C06v,
   la liste de QC. Attendu : t

   ```sql
   select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text, ''quiz_correction''::text])))' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;
   ```

### 7. `C07-deletion.sql`

**Quand :** S5 (K-03), juste après C06, puis K-04.

**Ce qu'il crée :** La suppression d'un compte (passeport et `admin_delete_account`) emporte la communauté : un déclencheur avant suppression sur `profiles` laisse des pierres tombales sans auteur ni texte pour les messages et les commentaires, et supprime le reste. Aucune fonction de suppression de la production n'est modifiée ; le fichier est protégé par les empreintes md5 des trois fonctions de suppression.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Le déclencheur avant suppression sur `profiles`. Attendu : 1

   ```sql
   select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete' and tgrelid = 'public.profiles'::regclass and not tgisinternal;
   ```

2. Aucune clé étrangère `cm_` en `no action` ou `restrict` vers `profiles` ou `auth.users`. Attendu : 0

   ```sql
   select count(*) from pg_constraint c join pg_class t on t.oid = c.conrelid where c.contype = 'f' and t.relname like 'cm\_%' and t.relnamespace = 'public'::regnamespace and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and c.confdeltype in ('a', 'r');
   ```

3. `cm_erase_user` est interne : ni `service_role` ni `authenticated`. Attendu : f, f

   ```sql
   select has_function_privilege('service_role', 'public.cm_erase_user(uuid)', 'execute'), has_function_privilege('authenticated', 'public.cm_erase_user(uuid)', 'execute');
   ```

4. Pas une requête à lancer en production : la suppression d'un compte de test qui a écrit des messages, des commentaires et un post ne laisse que des pierres tombales. Prouvé par `tests/c07-erase.sql` sur la base de test.

### 7 bis. `AM01-automod.sql` (AUTOMOD-1)

**Quand :** K-03, juste après C07, après une sauvegarde.

**Ce qu'il fait :** les modes des règles du filtre (`cm_automod_rules` : on, shadow ou off), les réglages (`cm_automod_settings` :
la nuit hors 08:00 à 24:00, heure de Paris ; 7 jours de présence dans l'espace pour qu'un signalement compte ; 3 signalements
`minor_risk` et 3 signalements `sasaeng` par signaleur et par jour au plus, sur le même réglage), le journal des décisions automatiques (`cm_automod_decisions` : en ajout
seul, aucun texte, 730 jours sauf blocage légal ; une carte d'aide en automutilation n'est jamais sous blocage légal), la table du dépistage de l'historique (`cm_legacy_screen`, lue par C08), la
colonne `mode` de `cm_filter_terms` et les quatre catégories grooming, doxxing, scam et rumour (contraintes élargies en NOT
VALID). Il remplace aussi `cm_filter_report` (chaque catégorie du filtre crée une ligne de file, un P0 est sous blocage
légal, sauf `self_harm`) et `cm_report` (les 13 et 14 ans peuvent signaler, un P0 est sous blocage légal sauf `self_harm`, la présence et le plafond
ci-dessus, et la nuit un seul signalement `minor_risk` ou `sasaeng` d'un signaleur compté masque le contenu). Il ne change
aucune ligne existante.

**Lignes Verify** (celles de l'en-tête du fichier) : 4 tables avec RLS ; la colonne `mode` ; les 4 contraintes avec
`rumour` ; la nuit `Europe/Paris, 08:00, 24:00` ; `cm_automod_is_night` donne `f, t, f` pour 12:00, 01:30 et 23:59 ;
les droits `f, f, t` ; `cm_report` accepte `13_14` et lit la nuit (`t`) ; le déclencheur d'ajout seul (`1`).

**Retour arrière :** `AM01-automod.rollback.sql`, refusé tant que AM02 est appliqué, qu'un terme a un autre mode que on,
qu'une ligne d'une nouvelle catégorie existe, ou que le journal ou `cm_legacy_screen` a une ligne. C04 et C05 refusent leur
retour arrière tant que AM01 est appliqué.

### 7 ter. `AM01v-validate.sql` (AUTOMOD-1)

**Quand :** juste après AM01, dans un collage à part (comme C06v).

**Ce qu'il fait :** valide les 4 contraintes de catégorie que AM01 a ajoutées en NOT VALID. Il ne change aucune ligne, et son
retour arrière ne change rien.

**Ligne Verify :** les 4 contraintes sont validées. Attendu : 4

```sql
select count(*) from pg_constraint where connamespace = 'public'::regnamespace and conname in ('cm_filter_terms_category_check','cm_filter_hits_category_check','cm_reports_filter_category_check','cm_filter_proposals_category_check') and convalidated;
```

### 7 quater. `AM02-terms.sql` (AUTOMOD-1)

**Quand :** juste après AM01v.

**Ce qu'il fait :** met `cm_filter_terms` aux listes d'AUTOMOD-1 : 1207 lignes, 227 en on (la liste de départ de C04 avec
ses corrections de faux positifs) et 980 en shadow (les listes relues du lot et la liste LDNOOBW filtrée, sous CC BY 4.0,
attribution dans `docs/community/THIRD-PARTY.md`). Il est généré depuis le code (`DEFAULT_FILTER_ROWS`) : ne le modifie
pas à la main. Il ne touche jamais une ligne que tu as ajoutée ou modifiée dans la console.

**Lignes Verify** (celles de l'en-tête du fichier) : `227, 980, 0` par mode ; le compte par catégorie de l'en-tête ;
`1207` lignes notées ; `0` terme ou langue hors minuscules.

**Retour arrière :** `AM02-terms.rollback.sql` remet les 238 lignes de départ de C04.

### 8. `launch/LC01-launch-spaces.sql`

**Quand :** S6 (K-10), avant de nommer les modérateurs.

**Ce qu'il crée :** Ta ligne de propriétaire (le profil `mingi`, refusé si c'est un compte Team) et les 5 espaces de lancement : K-pop Lounge, BTS (ARMY) et Stray Kids (STAY) sur kpopquiz.org, Anime Lounge sur OtakuQuiz, Bunnyverse Lounge sur bunnyverse.org (construit mais fermé, O-3). Tous en `planned` et sur invitation, chacun avec son forum et son `#general`, plus un salon de modération par site. Aucun modérateur n'est écrit dans le SQL : tu les nommes dans la console.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 5 espaces de lancement. Attendu : 5

   ```sql
   select count(*) from public.cm_spaces where (site_id, slug) in (('kpop','lounge'),('kpop','bts'),('kpop','stray-kids'),('anime','lounge'),('hub','lounge'));
   ```

2. Les forums. Attendu : 5 (plus quand tu crées d'autres espaces)

   ```sql
   select count(*) from public.cm_channels where kind = 'board';
   ```

3. Les salons `#general`. Attendu : 5

   ```sql
   select count(*) from public.cm_channels where kind = 'chat' and slug = 'general';
   ```

4. Les salons de modération. Attendu : 3

   ```sql
   select count(*) from public.cm_channels where kind = 'mod';
   ```

5. Ta ligne de propriétaire. Attendu : 1

   ```sql
   select count(*) from public.cm_staff where role = 'owner' and user_id = (select id from public.profiles where username = 'mingi');
   ```

6. Les espaces en `planned` et sur invitation. Attendu : 5

   ```sql
   select count(*) from public.cm_spaces where status = 'planned' and access = 'invite';
   ```

### 9. `C08-legacy-import.sql`

**Quand :** S8, en option, sur ton go (12.2).

**Ce qu'il crée :** Copie dans les posts les fils et les blogs que les fans ont postés sur `/community` avant ce lot, avec leurs commentaires visibles ; les anciennes adresses `/community/thread/{id}` et `/community/blog/{id}` redirigent ensuite vers le nouveau post. Les anciennes lignes ne sont pas touchées. Depuis AUTOMOD-1 (MOD10), rien n'est importé sans dépistage : lance d'abord, depuis ton terminal, le script `apps/quiz/src/lib/community/legacy/screen-run.ts` (commande en tête du fichier : à blanc par défaut, il n'affiche que des comptes ; puis `--write` remplit `cm_legacy_screen`). C08 ignore un texte bloqué, importe en retenu (avec une ligne de file) un texte retenu ou signalé, et n'importe pas un texte sans verdict. Avant : lance les deux requêtes de comptage à blanc de l'en-tête du fichier, et la ligne Verify 4 pour noter le nombre de départ. Le retour arrière supprime aussi ce que les fans ont ajouté sous les posts importés depuis.

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les posts importés. Attendu : le premier nombre du comptage à blanc (moins les posts ignorés annoncés par la notice)

   ```sql
   select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%';
   ```

2. Aucun fil importé d'un compte Team ou banni. Attendu : 0

   ```sql
   select count(*) from public.cm_posts p where p.legacy_ref like 'thread:%' and p.author_id is not null and (public.is_editorial(p.author_id) or exists (select 1 from public.profiles x where x.id = p.author_id and x.banned_at is not null));
   ```

3. Aucun post importé dont l'auteur n'est pas un fan. Attendu : 0

   ```sql
   select count(*) from public.cm_posts where legacy_ref is not null and legacy_ref not like 'daily:%' and author_kind <> 'fan';
   ```

4. Les fils d'origine sont intacts. Attendu : le même nombre qu'avant le fichier

   ```sql
   select count(*) from public.verse_threads where origin = 'community';
   ```

### 10. `launch/LC02-founding-badge.sql`

**Quand :** S6 (K-10), juste après LC01 et avant d'ouvrir le premier espace.

**Ce qu'il crée :** Le badge "Founding member", une ligne par site (O-6) ; il ne donne aucun XP. Un fan le gagne en rejoignant un espace dans ses 30 premiers jours. Le badge est donné au moment où le fan rejoint et n'est jamais rattrapé ensuite : collé après l'ouverture d'un espace, les fans déjà entrés ne l'ont pas. C'est pourquoi il passe ici et pas à S8 comme l'écrit le plan 12.2 (point ouvert à confirmer).

**Lignes Verify**, une requête à la fois dans le SQL Editor, dans l'ordre de l'en-tête du fichier :

1. Les 3 badges, chacun sur son site. Attendu : `anime_founding_member | anime`, `founding_member | kpop`, `hub_founding_member | hub`

   ```sql
   select id, site_id from public.badge_definitions where id like '%founding\_member' order by site_id;
   ```

2. Aucun badge sur le mauvais site. Attendu : 0

   ```sql
   select count(*) from public.badge_definitions where id like '%founding\_member' and site_id <> case id when 'founding_member' then 'kpop' when 'anime_founding_member' then 'anime' else 'hub' end;
   ```

## Les drapeaux

| Drapeau | Rôle | Éteint |
|---|---|---|
| `NET_COMMUNITY` | les pages, routes et crons de la communauté | pages d'aujourd'hui, routes en 404, crons `disabled` |
| `NEXT_PUBLIC_NET_COMMUNITY` | son jumeau public : la pastille du menu, les entrées depuis les quiz, les îlots client | rien n'est rendu, les pages gardent leurs octets |
| `NET_COMMUNITY_CHAT` | les salons de chat et Realtime | des forums seulement |
| `NET_COMMUNITY_EMAIL` | le résumé hebdomadaire seulement. Les alertes P0 et d'escalade, les avis de sanction lourde et les e-mails DSA art. 16 et 17 partent dès `NET_COMMUNITY` (CM-1b MOD1) | aucun résumé n'est envoyé |
| `NET_COMMUNITY_INDEXING` | un post mis en avant et éligible est indexable, dans le sitemap et IndexNow | tout est noindex |
| `NET_COMMUNITY_GIFS` | les GIF | routes GIF en 404, GIF existants en "GIF unavailable" |
| `NET_COMMUNITY_GIF_PROVIDER` | `klipy` en production, `fixture` pour le développement et les tests | GIF éteints |

## Retour arrière d'urgence (CM-1b OPS6)

Du plus léger au plus fort. Éteindre un drapeau n'est pas instantané : la variable ne prend effet qu'au build suivant, donc
après un redéploiement complet du projet.

1. **Un seul espace pose problème.** Console `/admin/community`, onglet Spaces : passe l'espace en `resting`. Tout reste
   lisible, et chaque écriture est refusée (`space_resting`, C01-core.sql:988, C02-chat.sql:443, C03-posts.sql:566). Pour un
   salon ou un espace entier, le lockdown du menu de modération coupe les envois : 7 jours au plus pour toi ou un admin
   global, 24 heures pour un admin d'espace, 15 minutes pour un modérateur (C04-safety.sql:820).
   Ne choisis pas `closed` : un espace fermé ne rouvre jamais (C01-core.sql:1492).
2. **Tout un site pose problème : Instant Rollback, projet par projet** (kpopquiz pour kpopquiz.org, otakuquiz pour
   bunnyverse.org/anime, fandomverse pour bunnyverse.org). Chaque projet se fait à part, dans cet ordre si les trois sont
   touchés : celui qui casse d'abord.
   - Vercel, le projet, page d'accueil du projet : sur la tuile "Production Deployment", bouton **Instant Rollback**.
   - Choisis le dernier déploiement d'avant le problème. En plan Pro, **Choose another deployment** donne la liste de tous les
     déploiements déjà passés en production ; en plan Hobby, seul le déploiement juste avant est possible. Pour couper la
     communauté, prends un déploiement construit **avant** que tu poses `NET_COMMUNITY=1` : un retour arrière garde les
     variables avec lesquelles l'ancien build a été fait, pas celles de tes réglages actuels.
   - Vérifie la liste des domaines affichée, puis **Continue** et **Confirm Rollback**.
   - Le SQL n'est pas annulé : il est additif, l'ancien code l'ignore. Ne lance aucun `.rollback.sql` dans l'urgence.
   - Les crons suivent le déploiement choisi : ceux de la communauté disparaissent si tu reviens avant la fusion.
3. **Après le retour arrière.** Vercel coupe l'attribution automatique des domaines de production : un nouveau push sur
   `main` ne remplace plus le déploiement revenu en arrière. Quand le correctif est prêt et construit, sur la même tuile,
   **Manage**, choisis le nouveau déploiement, **Confirm** : l'attribution automatique revient. Un seul retour arrière ou une
   seule promotion à la fois par projet.
4. Un déploiement supprimé par la politique de rétention ne peut plus servir de cible : garde au moins le déploiement de la
   fusion de la communauté (S5), drapeaux éteints, tant que la communauté n'a pas passé S8.

Source : documentation Vercel "Instant Rollback" et "Promoting a deployment", lue le 13 décembre 2026.

## Ce qu'il faut savoir

- Âge (ta décision du 13 décembre 2026, CM-1b MOD5) : la communauté est ouverte dès 15 ans. Les 13 et 14 ans gardent leur
  compte, avec l'accord d'un parent qu'ils confirment en utilisant le site, et la communauté reste verrouillée pour eux : ils
  la lisent, mais ne rejoignent aucun espace, donc ne postent, ne commentent et ne chattent pas (C01-core.sql:975). Depuis
  AUTOMOD-1 (MOD12), ils peuvent signaler un contenu (AM01-automod.sql:404). Un fan qui
  déclare moins de 13 ans voit la communauté fermée, et la suppression de son passeport démarre avec la fenêtre d'annulation de
  7 jours qui existe déjà (O-2). Aucune étape ne demande ni n'enregistre l'accord du parent : si ton conseil l'exige, c'est un
  lot à part.
- Filtre automatique (AUTOMOD-1) : chaque nouvelle règle démarre en shadow (K-15). La nuit, hors 08:00 à 24:00 heure de Paris,
  un message que le filtre aurait seulement signalé (P0 à P2) est retenu, et un seul signalement `minor_risk` ou `sasaeng`
  d'un signaleur compté (3 par jour et par motif au plus) masque le contenu. Un message qui mêle grooming et contact est refusé au fan, et son texte est gardé
  comme preuve sous blocage légal dans un signalement P0, avec une alerte au propriétaire. Le journal des décisions ne garde
  aucun texte, 730 jours. Pseudos, noms affichés et bios passent le filtre dès `NET_COMMUNITY`. Les numéros d'aide exclus de
  la détection des téléphones (3114 et 09 72 39 40 50 en France, 988 aux États-Unis, 116 123 au Royaume-Uni, 1393 et 109 en
  Corée, 024 en Espagne, 188 au Brésil) ont été écrits de mémoire : vérifie-les avant S6 (`filters/contact.ts`).
- Un appel contre une décision que tu as prise toi-même t'est assigné : tu la réexamines, et l'avis le dit au fan (CM-1b MOD3).
- Les 9 comptes Team ne participent jamais à un espace. Les espaces n'ont pas de logo, seulement des initiales.
- Aucun compteur de présence n'est affiché, et chaque chiffre public respecte les seuils du plan 13.3.
- Le guide des modérateurs est `docs/community/MOD-HANDBOOK.md`.
