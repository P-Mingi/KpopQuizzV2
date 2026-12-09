# Tes clics en attente (ORCH, 9 décembre 2026, mis à jour le soir)

Ma recommandation : suis cet ordre, de haut en bas. Chaque point dit sa condition. Aucun agent n'écrit en production, ne touche une console ni une variable Vercel : tout ce qui suit est à toi.

Règles de chaque SQL :
- dans l'éditeur SQL de Supabase, projet de production `rdkgouofytwfdpbxbzio` ;
- jamais entre 23:50 et 00:30 UTC ;
- d'abord la sauvegarde (Database, puis Backups : une sauvegarde quotidienne de moins de 24 heures), puis la première ligne Verify, puis le fichier entier depuis son lien brut figé, puis les autres lignes Verify ;
- une valeur différente de l'attendu : tu t'arrêtes et tu m'envoies la valeur lue, sans rien corriger.

## État au 9 décembre

| PR | Lot | Tête | Tag | Checks (lus le 9 décembre vers 16:00 UTC) |
|---|---|---|---|---|
| [#261](https://github.com/P-Mingi/KpopQuizzV2/pull/261) | SEO-2B | fusionnée, `ad3d16a`, déployée 09:08 UTC | kpop, anime, hub | |
| [#262](https://github.com/P-Mingi/KpopQuizzV2/pull/262) | CI-HOOKS-1 | fusionnée le 9 décembre, `e9942e4` | none | Vercel : aucun build de production (tous annulés), comme prévu |
| [#263](https://github.com/P-Mingi/KpopQuizzV2/pull/263) | NETLINKS-1 | fusionnée le 9 décembre, `f2ed3bf` | anime, hub | Vercel : otakuquiz et fandomverse READY, kpopquiz annulé, comme prévu |
| [#264](https://github.com/P-Mingi/KpopQuizzV2/pull/264) | CARDS-WEEK1 | `3f38b17` | kpop, hub | idem : unit de la pull_request vert, unit du push annulé à 15 min |
| [#265](https://github.com/P-Mingi/KpopQuizzV2/pull/265) | INSTA-1 | `100afa5` | kpop | idem : unit de la pull_request vert, unit du push annulé à 15 min, e2e vert |
| [#266](https://github.com/P-Mingi/KpopQuizzV2/pull/266) | POLISH-1 | `421b8e0` | kpop, anime, hub | en cours au moment de l'envoi |

CARDS-UPGRADE-1 est prête et verte en local : branche `cards-upgrade-1`, tête `b48a284`, jamais poussée. Elle contient les patchs ADS et attend ton GO ADS (point 8.2). Portes vertes sur la tête `37f9b91` (le commit suivant ne touche qu'un script de captures et le contrat) : tsc propre ; suite complète 801 fichiers, 13 579 tests passés et 2 ignorés ; concurrence sur un vrai Postgres, 12 sur 12 ; builds kpop, anime et hub ; parité kpopquiz.org, 60 pages sur 60 identiques après la normalisation déjà utilisée pour INSTA-1 et CARDS-WEEK1 ; indexability, metadata-dupes, orphans et sitemap-hygiene ; captures Playwright à 390 et 1280 avec axe, toutes vertes. Preuves : `~/kpq-o1/evidence/cu1-final4/`.

## 1. Maintenant : les sitemaps dans Search Console et Bing

Condition : aucune.

1. Search Console, propriété kpopquiz.org, Sitemaps : ajoute `https://kpopquiz.org/sitemaps/index.xml` (il nomme les 8 segments). Garde `https://kpopquiz.org/sitemap.xml`.
2. Search Console, propriété bunnyverse.org, Sitemaps : supprime l'ancienne entrée, puis ajoute trois entrées séparées : `sitemap.xml`, `sitemap-hub.xml` et `anime/sitemap.xml`. Un « Impossible de récupérer » pendant quelques jours est normal pour un domaine neuf.
3. Bing Webmaster Tools, kpopquiz.org : envoie les deux mêmes adresses qu'au point 1.
4. Bing Webmaster Tools, bunnyverse.org : ajoute le site (« Importer depuis Google Search Console »), puis envoie `https://bunnyverse.org/sitemap.xml`.

Détails : `docs/seo/OWNER-SEO-2.md`, section 0.4 et section 2 point 1.

## 2. Aujourd'hui : SEO-2B après son déploiement

Condition : remplie (#261 déployée le 9 décembre à 09:08 UTC).

1. Search Console, kpopquiz.org, Inspection de l'URL, « Tester l'URL en direct » puis « Demander l'indexation » : aujourd'hui les 8 hubs (/cortis-quiz, /illit-quiz, /stray-kids-quiz, /seventeen-quiz, /aespa-quiz, /twice-quiz, /bts-quiz, /enhypen-quiz) ; demain 10 décembre, les 4 pages de la partie 2.
2. IndexNow : fait par moi pour kpopquiz.org, bloqué pour bunnyverse.org.
   - `kpop_urls` : 95 adresses (les hubs de `/sitemaps/hubs.xml` et les pages de la partie 2, sans doublon), 1 lot, run 48368928614, réponse `{"ok":true,"submitted":95,"batches":1,"listed":95}`.
   - `hub_urls` : 47 adresses de bunnyverse.org, run 48370815669 : la route du hub répond 401 (jeton refusé), rien n'est parti. Tous les passages automatiques du hub ont reçu le même 401 depuis le 25 novembre, le premier jour du job hub : le hub n'a jamais rien envoyé à IndexNow.
   - Ton clic : Vercel, projet fandomverse, Settings, Environment Variables, Production : `INDEXNOW_TRIGGER_TOKEN`, la même valeur que dans le projet kpopquiz (c'est aussi le secret GitHub `INDEXNOW_TOKEN`). Puis redéploie le hub et écris-moi « IndexNow hub ok » : je relance les 47 adresses. Le fichier de clé du hub est servi correctement (`/339dab142e51883ae3a2c7e4737254e4.txt`, 200, text/plain).
3. Search Console, Performances : une annotation au 9 décembre, « titres des hubs v2 ». Dans 28 jours, compare avant et après.

Détails : `docs/seo/OWNER-SEO-2.md`, section 5 points 5 à 7 et section 6 points 2 et 3.

Déjà fait par moi : R1-G8 (693 quiz publiés, la requête a rendu 693 lignes, 14 pages /q/ renommées envoyées à IndexNow en 1 lot, réponse `{"ok":true,"submitted":14,"batches":1,"listed":14}`).

## 3. SQL L43 : vider `idols.photo_url` des photos supprimées

Condition : remplie (SEO-2A fusionnée et déployée le 8 décembre).

- Le fichier : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/36276fe0e36e1fa6a016b8c8d2b2346609918a39/docs/pending-migrations/multisite/launch/L43-seo2-idols-photo-url-clear.sql
- Le retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/36276fe0e36e1fa6a016b8c8d2b2346609918a39/docs/pending-migrations/multisite/launch/L43-seo2-idols-photo-url-clear.rollback.sql

Première ligne Verify, avant le fichier :

```sql
select count(*) from public.idols where photo_url ~* '^\s*(([a-z][a-z0-9+.-]*:)?//[^/?#]+)?/?(\.{1,2}/)*(anime/)?idols/';
```

Attendu : **118**.

Après le fichier :

| Requête | Attendu |
|---|---|
| la même requête que la première ligne | 0 |
| `select count(*) from public.o1_l43_idols_photo_url;` | 118 |
| `select count(*) from public.o1_l43_idols_photo_url b join public.idols i on i.id = b.idol_id where i.photo_url is not null;` | 0 |
| `select relrowsecurity from pg_class where oid = 'public.o1_l43_idols_photo_url'::regclass;` | t |
| `select count(*) from pg_policies where schemaname = 'public' and tablename = 'o1_l43_idols_photo_url';` | 0 |
| `select has_table_privilege('anon', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('authenticated', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('service_role', 'public.o1_l43_idols_photo_url', 'select');` | f, f, t |

Après le retour arrière : `select to_regclass('public.o1_l43_idols_photo_url');` donne null. Détails : `docs/o1/OWNER-SQL-TONIGHT.md`, section 1.

## 4. SQL CORTIS : le nom du groupe

Condition : remplie (#261 fusionnée et déployée le 9 décembre à 09:08 UTC).

Pas de fichier : une ligne. Verify avant :

```sql
select count(*) from public.groups where slug = 'cortis' and name = 'Cortis';
```

Attendu : **1**. Puis :

```sql
UPDATE public.groups SET name = 'CORTIS' WHERE slug = 'cortis' AND name = 'Cortis';
```

L'éditeur répond une ligne modifiée. Verify après :

| Requête | Attendu |
|---|---|
| `select count(*) from public.groups where slug = 'cortis' and name = 'CORTIS';` | 1 |
| `select count(*) from public.groups where slug = 'cortis' and name = 'Cortis';` | 0 |

Retour arrière : `UPDATE public.groups SET name = 'Cortis' WHERE slug = 'cortis' AND name = 'CORTIS';`. Détails : `docs/o1/OWNER-SQL-TONIGHT.md`, section 3.

## 5. Les fusions, dans cet ordre

Preuve de l'ordre : les quatre PR fusionnent sans conflit dans cet ordre comme dans l'ordre inverse des deux dernières, et donnent le même arbre. Sur cet arbre des quatre PR fusionnées, hors ligne : tsc propre, suite complète 780 fichiers sur 780, 13 363 tests passés et 2 ignorés (preuves : `~/kpq-o1/evidence/merge-all4/`).

### 5.1 #262 CI-HOOKS-1 `[deploy: none]` : fusionnée

Fusionnée le 9 décembre en commit de fusion `e9942e4` (titre et tag vérifiés dans le message). Aucun build de production. Le job unit a maintenant 25 minutes.

### 5.2 #263 NETLINKS-1 `[deploy: anime, hub]` : fusionnée

Fusionnée le 9 décembre en commit de fusion `f2ed3bf`, après le vert de son unit de pull_request (l'unit du push d'avant #262 avait été coupé à 15 minutes). Vercel : otakuquiz et fandomverse READY, kpopquiz annulé. Toujours vrai : ne lance aucun des scripts qui écrivent des chemins /idols/ (`scripts/seed-name-all-games.ts`, `seed-this-or-that.ts`, `seed-expanded-games.ts`, `update-idol-images.sql`, `update-name-all-images.sql`) : ils attendent un nettoyage.

### 5.3 SQL 129 et 130, puis #264 CARDS-WEEK1 `[deploy: kpop, hub]`

Condition : ton message « SQL 129/130 ok ». Je fusionne alors #264 (checks verts, commit de fusion) et je vérifie les builds kpop et hub. Liens figés sur `9005f77` :

- 129 : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/129-push-zone.sql
- 129, retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/129-push-zone.rollback.sql
- 130 : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/130-ranking-optout.sql
- 130, retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/9005f771fa691b2de04d7e377ca2773906f91ccd/docs/pending-migrations/cards/130-ranking-optout.rollback.sql

Verify de 129, après le fichier :

| Requête | Attendu |
|---|---|
| `select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_push_subs' and column_name = 'tz';` | 1 |
| `select count(*) from public.cards_push_subs where tz is not null;` | 0 (au premier passage) |
| `select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '52675766f24c05b65bc97baacb5c192c' from pg_proc where oid = to_regprocedure('public.cards_push_pick(timestamptz, integer)');` | t |
| `select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cards_push_set_zone';` | 1 |
| `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_push_set_zone', 'cards_push_pick');` | f |
| `select has_function_privilege('service_role', 'public.cards_push_set_zone(uuid, text, text)', 'execute');` | t |

Verify de 130, après le fichier :

| Requête | Attendu |
|---|---|
| `select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name = 'show_in_ranking';` | 1 |
| `select count(*) from public.cards_prefs where show_in_ranking is false;` | 0 (au premier passage) |
| `select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '13837add9f637748b2419057755c6dae' from pg_proc where oid = to_regprocedure('public.cards_ranking(uuid, text, integer)');` | t |
| `select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_ranking_pref_get', 'cards_ranking_pref_set');` | 2 |
| `select public.cards_ranking_pref_get('00000000-0000-0000-0000-000000000000');` | t |
| `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_ranking_pref_get', 'cards_ranking_pref_set', 'cards_ranking');` | f |

Après la fusion, dans Vercel (je n'ai pas lu les valeurs de production) : le pack bonus n'existe que si `CARDS_BONUS_PER_DAY` est au-dessus de 0, `NET_CARDS_BRIDGES` est allumé côté serveur et `NEXT_PUBLIC_NET_CARDS_BRIDGES` l'était au build.

### 5.4 SQL INSTA 001 et 002, puis #265 INSTA-1 `[deploy: kpop]`

Condition : ton message « SQL INSTA ok ». Je fusionne alors #265 et je vérifie le build kpop. Rien ne s'allume sans `INSTA_ENABLED=1` : la fusion est sans effet visible. Liens figés sur `294def2` :

- 001 : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.sql
- 002 : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.sql
- retours arrière, dans cet ordre : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.rollback.sql puis https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.rollback.sql (après celui de 001, vide le seau `insta-media` avant de le supprimer)

Verify de 001, après le fichier :

| Requête | Attendu |
|---|---|
| `select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('insta_posts','insta_log','insta_settings','insta_slots','insta_assets','insta_ideas');` | 6 |
| `select count(*) from pg_class where relname in ('insta_posts','insta_log','insta_settings','insta_slots','insta_assets','insta_ideas') and relrowsecurity;` | 6 |
| `select paused, dry_run from public.insta_settings;` | true, true |
| `select count(*) filter (where lane = 'feed'), count(*) filter (where lane = 'story') from public.insta_slots;` | 7, 21 |
| `select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'insta_%' and grantee in ('anon','authenticated');` | 0 |
| `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'insta_%';` | false |
| `select public, file_size_limit from storage.buckets where id = 'insta-media';` | false, 15728640 |
| `select count(*) from pg_policy where polrelid = 'storage.objects'::regclass and (pg_get_expr(polqual, polrelid) like '%insta-media%' or pg_get_expr(polwithcheck, polrelid) like '%insta-media%');` | 0 |

Verify de 002, après le fichier :

| Requête | Attendu |
|---|---|
| `select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'idol_birth_facts';` | 1 |
| `select relrowsecurity from pg_class where relname = 'idol_birth_facts';` | true |
| `select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'idol_birth_facts' and grantee in ('anon','authenticated');` | 0 |
| `select count(*) from pg_policy where polrelid = 'public.idol_birth_facts'::regclass;` | 0 |
| `select has_function_privilege('anon', 'public.idol_birthdays_upcoming(date, integer)', 'execute') or has_function_privilege('authenticated', 'public.idol_birthdays_upcoming(date, integer)', 'execute');` | false |
| `select has_function_privilege('service_role', 'public.idol_birthdays_upcoming(date, integer)', 'execute');` | true |

## 6. CARDS_DEMO_SECRET

Condition : aucune (sans elle, la page Packs montre seulement l'appel à se connecter, pas de pack de démo).

Vercel, projet fandomverse (le hub), Settings, Environment Variables, Production : `CARDS_DEMO_SECRET`, une chaîne aléatoire de 32 caractères (16 au minimum), tirée de ton gestionnaire de mots de passe. Ne me l'envoie pas. Puis redéploie le hub.

## 7. Instagram (INSTA-1) : tes étapes Meta

Condition : quand tu veux, la fusion de #265 peut venir avant. Tout est dans `docs/insta/OWNER-INSTA.md`, dans l'ordre :
1. étape 1, créer le compte Instagram ;
2. étape 2, créer l'app Meta et te mettre testeur ;
3. étape 3, générer le jeton, collé directement dans Vercel ;
4. étape 4, poser les variables dans Vercel (projet kpopquiz) ;
5. étape 6 point 2, `INSTA_ENABLED=1` puis redéployer ; `/admin/insta` doit montrer Mode kit, Essai à blanc oui, Pause oui ;
6. étapes 7 à 12 : l'essai à blanc, le premier post en mode kit, le mode api, deux semaines d'approbation, le mode automatique par type, la coupure d'urgence.

Polices (ta décision 9.1) : faites. Branche locale `o1/instafonts1`, tête `b10a9c6`, sur INSTA-1 : les vraies Caveat, Gaegu et Fraunces (OFL, fichiers WOFF de @fontsource, licences à côté, aucune dépendance npm). Portes : tsc propre ; suite complète 779 fichiers, 13 340 tests passés ; build kpop ; comparaison visuelle 10 sur 10 ; captures sans violation axe (`~/kpq-o1/evidence/insta-fonts-1/`, regarde `dle-hints.png` d'abord). Après la fusion de #265, je la rebase sur main, je repasse les portes, je la pousse et j'ouvre sa PR `[deploy: kpop]` ; tu fusionnes.

## 8. Avec ton GO ADS

### 8.1 GO ADS KPOPQUIZ

Le patch `Claude outputs/ads-ready/ADS-READY-1-kpopquiz.patch` ne s'applique plus sur main depuis #261 (`hub.tsx`). À ton GO, je le régénère sur le main du jour, je repasse les portes et je pousse sa branche. AdSense reste ton clic.

### 8.2 GO ADS CARDS, le SQL 127, puis CARDS-UPGRADE-1

1. GO reçu le 9 décembre, en sombre : `NET_CARDS_ADS` reste éteint, aucune pub visible. Après la fusion de #264, je régénère ADS-READY-1-cards sur le main du jour, je repasse les portes, je pousse sa branche et j'ouvre sa PR avec son tag. Je te donne ici le lien brut figé du 127 et ses 12 lignes Verify. Tu fusionnes.
2. Le SQL 127 (provenance des cartes) passe avant la fusion de cette PR, avant d'allumer `NET_CARDS_ADS`, avec L41 et 128 déjà en production (le fichier le vérifie lui-même et s'arrête sinon). Lien brut figé, ses 12 lignes Verify (dont `select public.cards_ad_reward();` = 50) et son retour arrière : je te les donne au push. Détails : `docs/o1/OWNER-SQL-TONIGHT.md`, section 4.
3. CARDS-UPGRADE-1 : la branche locale `cards-upgrade-1` attend derrière la PR ADS cards. Après sa fusion, je la rebase sur le main du jour, je repasse les portes, je la pousse et je te donne les liens bruts figés sur son SHA. Son guide en français, `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md`, donne l'ordre et chaque ligne Verify avec sa valeur attendue : la sauvegarde, le SQL 131 à 138 un fichier à la fois, la fusion, l'interrupteur des notifications, les six drapeaux un par un, la conversion unique des copies, la validation des photos de la lane F, puis les captures de la lane E, le SQL 141 et `NET_CARDS_NEW_TYPES`. Il n'y a ni 139, ni 140 ; le 142 est PHOTO-DATA-1 (point 11), indépendant.

## 9. Tes décisions du 9 décembre (notées)

1. 9.1 polices INSTA : faites (point 7).
2. 9.2 Q0a : rien n'est touché.
3. 9.3 la ligne d'OtakuQuiz vers le hub : gardée.
4. 9.4 SEO-2 : T-05, tu poses `DAILY_HUB=1` toi-même ; A7-05, A7-06 et T-08 attendent la mesure des 28 jours, vers le 6 janvier. A7-10 (noimageindex) reste à décider.
5. 9.5 carte anniversaire : vérifiée dans CARDS-UPGRADE-1, rien à changer. La carte n'imprime aucune date, seulement « Birthday edition. In packs on the day only. It comes back next year. ». Le jour vient de la liste d'INSTA-1 (adultes vérifiés), et 141 écarte tout sujet verrouillé par l'âge. Ni l'année ni l'âge n'apparaissent nulle part.
6. 9.6 les deux risques bornés : acceptés.
7. 9.7 POLISH-1 : PR [#266](https://github.com/P-Mingi/KpopQuizzV2/pull/266) `[deploy: kpop, anime, hub]`, tête `421b8e0`. Tu fusionnes quand ses checks sont verts.
   - Le « verse » du bouton du sélecteur prend un rose plus foncé en clair et plus clair en sombre, de la même teinte. Le wordmark de la barre et du pied garde ton rose, et les images aussi.
   - L'étiquette du menu passe à 12,5 px, sur les trois sites, d'où le tag.
   - axe : 0 nœud de contraste sur l'accueil du hub, contre 4 avant.
   - Suite complète verte. `check:metadata-dupes` échoue sur le hub déjà en production : le check, écrit pour kpopquiz.org, lit les sitemaps enfants comme des pages. Ce n'est pas lié au lot.
   - Rapport : `docs/o1/reports/H1/POLISH-1.md`. Le lint (configuration eslint) : lot à part, plus tard.

## 10. En pause, rien à faire

COMMUNITY-1, GAMERS-1, BRAND-OG-1, OTK3-DLE4 et REDDIT-WEEKLY-1 restent en pause.

## 11. PHOTO-DATA-1 : le SQL 142 et le ménage du bucket des cartes

Condition : ton « push PHOTO-DATA-1 ». La branche locale `o1/photodata1` ne contient que le SQL, son test et le rapport : aucun build. Sans push, pas de lien brut figé. Rapport : `docs/o1/reports/CARDS/PHOTO-DATA-1.md`.

Constats, en bref :
- BV1-0518 : confirmé. Sur Commons, le titre, la catégorie et « depicts » de la photo 321 nomment Yuna ; seule la description nomme Chaeryeong ; sa licence a été remise en vérification le 25 novembre. Seul cas en ligne.
- Les doublons de storage_path : 117 stems, chacun avec une ligne refusée (119) et une approuvée (123). Les cartes et leurs fichiers 1x montrent la photo approuvée, et le crédit affiché lui correspond. Mais 16 fichiers 2x sont encore ceux des photos refusées, publics par leur adresse sans que le site les montre.
- 62 stems de photos refusées ont encore leurs fichiers publics, dont 18 refusées pour la règle des mineurs.

À faire, dans l'ordre :
1. Le SQL 142 (lien brut figé au push). Il refuse la 321 et, par ta règle du 17 novembre, fait monter les photos de Chaeryeong d'un cran : BV1-0518 garde son numéro avec la photo 1376, la L (BV1-0523) sort des paquets. Il refuse les deux photos de duo en attente (1020, 1165) et retire le stem des 260 photos refusées. Retour arrière exact : `142-photo-data-1.rollback.sql`.
2. Le nettoyage : `pnpm --filter quiz owner:cards`, puis `delete` au nettoyage. Il propose les fichiers des 62 stems refusés et ceux de `chaeryeong-itzy-s4-50-30` ; la liste s'affiche avant.
3. À la main, dans Supabase Storage, bucket `cards` : les 16 fichiers 2x de la section 3 du rapport.

Verify de 142, après le fichier :

| Requête | Attendu |
|---|---|
| `select count(*) from public.cards_photodata1_log;` | 269 (un de plus par carte de 141 sur la photo 321 si 141 est passé avant) |
| `select status, count(*) from public.cards_photos group by status order by status;` | approved 351, auto 631, pending 176, rejected 281 |
| `select count(*) from (select storage_path from public.cards_photos where storage_path is not null group by storage_path having count(*) > 1) x;` | 0 |
| `select count(*) from public.cards_photos where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null or file_focal_y is not null);` | 0 |
| `select card_no, rarity, photo_id, in_packs from public.cards_catalog where card_no between 518 and 523 order by card_no;` | 518 C 1376 t, 519 U 319 t, 520 R 320 t, 521 SR 322 t, 522 UR 318 t, 523 L null f |
| `select lock_reasons from public.cards_entities where id = 'idol:chaeryeong-itzy';` | {"L": "photo"} |
| `select count(*) from public.cards_catalog where photo_id = 321;` | 0 |
| `select id, status from public.cards_photos where id in (321, 1020, 1165) order by id;` | 321, 1020 et 1165 rejected |
| `select count(*) from public.cards_catalog where in_packs;` | 1049 |
| `select count(*) from public.cards_catalog where in_packs and photo_id is null;` | 0 |
| `select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');` | 0 |
| `select relrowsecurity, has_table_privilege('anon', 'public.cards_photodata1_log', 'select'), has_table_privilege('authenticated', 'public.cards_photodata1_log', 'select') from pg_class where oid = 'public.cards_photodata1_log'::regclass;` | t, f, f |
