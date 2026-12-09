# Tes clics en attente (ORCH, 9 décembre 2026)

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
| [#262](https://github.com/P-Mingi/KpopQuizzV2/pull/262) | CI-HOOKS-1 | `735805c` | none | verts |
| [#263](https://github.com/P-Mingi/KpopQuizzV2/pull/263) | NETLINKS-1 | `383a621` | anime, hub | unit de la pull_request vert ; unit du push annulé à 15 min (la limite que #262 porte à 25) |
| [#264](https://github.com/P-Mingi/KpopQuizzV2/pull/264) | CARDS-WEEK1 | `3f38b17` | kpop, hub | idem : unit de la pull_request vert, unit du push annulé à 15 min |
| [#265](https://github.com/P-Mingi/KpopQuizzV2/pull/265) | INSTA-1 | `100afa5` | kpop | idem : unit de la pull_request vert, unit du push annulé à 15 min, e2e vert |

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
2. IndexNow : lance le workflow IndexNow avec l'entrée `kpop_urls`, puis avec l'entrée `hub_urls`. Les listes sont dans `docs/o1/requests/SEO2.md`, section SEO-2B. Lots de 100 adresses au plus.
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

### 5.1 #262 CI-HOOKS-1 `[deploy: none]`

Condition : ses checks verts. Elle porte le job unit à 25 minutes : les fusions suivantes ne sont plus coupées à 15 minutes. Aucun déploiement.

### 5.2 #263 NETLINKS-1 `[deploy: anime, hub]`

Condition : ses checks verts. Après la fusion, ne lance aucun des scripts qui écrivent des chemins /idols/ (`scripts/seed-name-all-games.ts`, `seed-this-or-that.ts`, `seed-expanded-games.ts`, `update-idol-images.sql`, `update-name-all-images.sql`) : ils attendent un nettoyage.

### 5.3 SQL 129 et 130, puis #264 CARDS-WEEK1 `[deploy: kpop, hub]`

Condition : ses checks verts. Le code tolère l'absence du SQL ; ma recommandation : le SQL d'abord, puis la fusion. Liens figés sur `9005f77` :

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

Condition : ses checks verts. Rien ne s'allume sans `INSTA_ENABLED=1` : la fusion est sans effet visible. Liens figés sur `294def2` :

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

Décision avant le lancement : les polices des visuels (section « Décision à prendre » du même fichier). Les captures utilisent des polices de substitution ; elles prouvent la mise en page, pas le dessin de Caveat, Gaegu et Fraunces.

## 8. Avec ton GO ADS

### 8.1 GO ADS KPOPQUIZ

Le patch `Claude outputs/ads-ready/ADS-READY-1-kpopquiz.patch` ne s'applique plus sur main depuis #261 (`hub.tsx`). À ton GO, je le régénère sur le main du jour, je repasse les portes et je pousse sa branche. AdSense reste ton clic.

### 8.2 GO ADS CARDS, le SQL 127, puis CARDS-UPGRADE-1

1. Le patch `ADS-READY-1-cards.patch` s'applique sur main aujourd'hui, mais plus après la fusion de #264 (`cards-faq.tsx`, `lobby-view.tsx`). À ton GO, je le régénère sur le main du jour et je pousse sa branche.
2. Le SQL 127 (provenance des cartes) passe avant la fusion de cette PR, avant d'allumer `NET_CARDS_ADS`, avec L41 et 128 déjà en production (le fichier le vérifie lui-même et s'arrête sinon). Lien brut figé, ses 12 lignes Verify (dont `select public.cards_ad_reward();` = 50) et son retour arrière : je te les donne au push. Détails : `docs/o1/OWNER-SQL-TONIGHT.md`, section 4.
3. CARDS-UPGRADE-1 : la branche locale `cards-upgrade-1` attend derrière les PR ADS. Après leur fusion, je la rebase sur le main du jour, je repasse les portes, je la pousse et je te donne les liens bruts figés sur son SHA. Son guide en français, `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md`, donne l'ordre et chaque ligne Verify avec sa valeur attendue : la sauvegarde, le SQL 131 à 138 un fichier à la fois, la fusion, l'interrupteur des notifications, les six drapeaux un par un, la conversion unique des copies, la validation des photos de la lane F, puis les captures de la lane E, le SQL 141 et `NET_CARDS_NEW_TYPES`. Il n'y a ni 139, ni 140, ni 142.

## 9. Tes décisions en attente

1. INSTA-1, les polices (point 7).
2. Q0a : la ligne 5 de `apps/quiz/e2e/o1/leak/link-allowlist.json` (le lien réseau du pied de page). La changer fait échouer `scripts/o1/leak-lib.test.mjs`, qui fixe ce comportement : changer les deux ensemble demande ta décision, dans un lot Q0a. Sans effet en production tant que `NEXT_PUBLIC_NET_FOOTER` est éteint.
3. NETLINKS-1 : la ligne réseau du pied de page d'OtakuQuiz vers le hub est gardée (contrat B6). La règle 16 du guide SEO la ferait retirer : à toi de dire.
4. SEO-2, section 3 de `docs/seo/OWNER-SEO-2.md` : T-05 (/daily), A7-05 (les pages dérivées restantes), A7-06 (l'interrupteur `NET_UGC_FLOOR` et les doublons exacts), A7-10 (noimageindex), T-08 (les pages de blind test traduites).
5. CARDS-UPGRADE-1, la carte anniversaire : elle tombe le jour de l'anniversaire du membre, adultes seulement (ce que permet la règle 6.1 du guide SEO). Ce jour se lit donc sur la carte. Je n'ai rien changé : dis-moi si ça te va avant d'allumer `NET_CARDS_NEW_TYPES`.
6. CARDS-UPGRADE-1, deux risques bornés que j'ai gardés : un changement de fuseau peut déplacer le jour local d'un joueur, au plus une fois toutes les 20 heures ; le jeu d'attente nomme la carte qu'il montre, un robot gagnerait au plus 15 éclats par jour.
7. Constats hors lot, rien n'est corrigé sans ton accord :
   - le contraste de `.hub-h2-brand-tail` sur l'accueil du hub (axe, `styles/sites/hub/h2.css:74`) ;
   - le lint ne tourne pas (aucune configuration eslint dans `apps/quiz`) ;
   - l'étiquette du sélecteur de sites fait 11 px.

## 10. En pause, rien à faire

COMMUNITY-1, GAMERS-1, BRAND-OG-1, OTK3-DLE4 et REDDIT-WEEKLY-1 restent en pause.
