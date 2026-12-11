# KpopCards : ta page, dans l'ordre (lot CARDS-UPGRADE-1, la grande mise à niveau)

Ce que je te recommande : fais les étapes dans l'ordre, sans en sauter, et allume les drapeaux un par un, avec une vérification après chacun.
Le SQL d'abord, puis la fusion, puis les drapeaux. Claude n'a aucun accès à la production : tout ce qui touche Supabase et Vercel, c'est toi.

Rien de ce lot n'est poussé. ORCH pousse la branche seulement après ton « GO ADS », parce qu'elle contient les patchs ADS. Tant que ce
n'est pas fait, il n'y a pas de lien raw : à chaque étape SQL, ORCH te donne les liens raw figés sur un SHA au moment du push. Aucun SHA n'est
écrit ici.

## Ce qui change tout de suite, drapeaux éteints

Le SQL change quatre règles le jour où tu l'appliques, quel que soit l'état des drapeaux (c'est voulu, le retour arrière est le fichier
`.rollback.sql`) :

- le biais de doublons est à 0 pour les 100 premiers packs de chaque joueur (132) ;
- les prix de fabrication baissent et le Full Art devient fabricable (133) ;
- la garantie Full Art tombe au 100e pack depuis le dernier Full Art (132) ;
- la liste de souhaits passe à 100 cartes (138).

Deux changements techniques s'appliquent aussi, sans effet visible : `cards_open` prend deux paramètres de plus (132, le code fusionné les envoie seulement quand leur drapeau est allumé), et le journal `cards_audit` accepte une nouvelle sorte de ligne, `convert`, pour la conversion unique (134).

Les textes de l'aide (FAQ de /kpopcards/help) disent déjà ces règles. Avec les six drapeaux éteints, le reste de l'écran est celui d'aujourd'hui.

## Avant de commencer

- Ton « GO ADS » est donné, ORCH a poussé la branche, la PR existe et sa CI est verte.
- Le SQL 127 (shards gardés, `127-trade-provenance.sql`) doit être appliqué : c'est l'étape GO ADS CARDS de docs/o1/OWNER-TODO.md (section 8.2), pas ce lot. Il n'est pas en prod aujourd'hui. 131 et 132 s'arrêtent sans rien changer tant qu'il manque.
- Les SQL 129 et 130 (CARDS-WEEK1) sont appliqués. Si l'un manque, applique-le d'abord, avec la page de CARDS-WEEK1.
- Jamais entre 23:50 et 00:30 UTC.
- Les agents n'ont rien appliqué. Les valeurs md5 des lignes Verify viennent des fichiers : si un fichier change avant le push, ORCH rafraîchit cette page.

## Les étapes

### 1. Sauvegarde

Supabase, Database, Backups : une sauvegarde de moins de 24 heures doit exister. Sinon, lance-en une et attends qu'elle soit finie.

### 2. Le SQL, dans cet ordre : 131, 132, 133, 134, 135, 136, 137, 138 (141 vient plus tard, à l'étape 9)

Un fichier à la fois, dans le SQL Editor de Supabase (un seul bloc DO par fichier, pas de table temporaire). Après chaque fichier : lis la notice
(« applied » ou « already applied »), puis colle ses lignes Verify une par une et compare au `expect`. Si une ligne ne donne pas la valeur
attendue, ne passe pas au fichier suivant : dis-le à Claude.

Autre façon, si tu préfères : `psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -f docs/pending-migrations/cards/<fichier>.sql`

Applique le SQL avant la fusion. Le code fusionné marche avec le SQL de 127 comme avec celui de 132, mais dès la fusion l'aide et la page des chances annoncent les nouveaux prix et la garantie Full Art : seul le SQL les applique. Fusionner d'abord laisserait ces textes faux jusqu'au SQL.

Retour arrière : dans l'ordre inverse (138, 137, ... 131), un fichier `.rollback.sql` à la fois. Chaque retour arrière remet les anciens corps
(md5 vérifié) et supprime ce que le fichier avait créé. Il refuse, sans rien changer, quand il ferait perdre des données de joueur (il dit combien).
Le retour arrière de 132 refuse tant que 134 est appliqué : annule 138 jusqu'à 134 d'abord.

Les numéros 139 et 140 sont réservés et inutilisés. Le numéro 142 est le fichier de PHOTO-DATA-1 (même livraison RELEASE-1, voir docs/o1/OWNER-RELEASE-1.md), pas un fichier de ce lot : la lane F n'a pas de SQL.

### 131-zone-and-group.sql

- Chemin : `docs/pending-migrations/cards/131-zone-and-group.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : Le fuseau du joueur, les jours locaux, Mon groupe et l'objectif de départ. 10 fonctions, 2 tables, 2 colonnes de `cards_prefs`.
- Il lui faut : 127 (étape GO ADS CARDS, voir plus haut), puis 107 et 110 (déjà en prod).
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/131-zone-and-group.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_prefs' and column_name in ('tz', 'tz_set_at');   expect 2
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_my_group', 'cards_starter_claims');   expect 2
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 10
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect 839fd2896f7e9659c9687c3e569fe741
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_my_group_get', 'cards_my_group_set', 'cards_focus_used_local', 'cards_starter_goal', 'cards_starter_claim');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_my_group', 'cards_starter_claims') and rowsecurity;   expect 2
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
select count(*) from public.cards_prefs where tz is not null;   expect 0
```

### 132-open-upgrade.sql

- Chemin : `docs/pending-migrations/cards/132-open-upgrade.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : `cards_open` à 12 arguments : biais à 0 jusqu'au pack 100, 1 à 5 packs d'un coup, garantie Full Art, conversion automatique, pack du groupe. Remplace le `cards_open` de 127 (garde md5).
- Il lui faut : 131 appliqué. Le corps de 127 doit être en place, sinon le fichier s'arrête sans rien changer.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/132-open-upgrade.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)') is null;   expect t
select to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)') is not null;   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'dab1e35d8f17c6bff5b6a0e0cb096128' from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)');   expect t
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect 6
select public.cards_copy_shards('L');   expect 80
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_copy_shards', 'cards_is_variant', 'cards_variant_drawable', 'cards_fa_count', 'cards_fa_pick');   expect t
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 133-craft-prices.sql

- Chemin : `docs/pending-migrations/cards/133-craft-prices.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : Les nouveaux prix de fabrication (Standard 100, Stage 150, Holo 300, Era 600, Gold 1 500, Full Art 6 400), Full Art fabricable, shards libres seulement. Remplace `cards_craft` (garde md5).
- Il lui faut : 127 appliqué.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/133-craft-prices.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select public.cards_craft_price('L');   expect 6400
select public.cards_craft_price('C') || ',' || public.cards_craft_price('U') || ',' || public.cards_craft_price('R') || ',' || public.cards_craft_price('SR') || ',' || public.cards_craft_price('UR');   expect 100,150,300,600,1500
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '69b2286748dce0a459320e93936102fc' from pg_proc where oid = to_regprocedure('public.cards_craft(uuid, text, integer, timestamptz, integer)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_craft', 'cards_craft_price');   expect t
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 134-convert-once.sql

- Chemin : `docs/pending-migrations/cards/134-convert-once.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : La conversion unique des copies que les joueurs ont déjà (aperçu, puis conversion des cartes choisies).
- Il lui faut : 132 appliqué.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/134-convert-once.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_convert_log';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_convert_preview', 'cards_convert');   expect 31dc3d72a250c3ff0cd4224672ffed4c
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '6f1306476880efe6e5ddbd56c668f9ec' from pg_proc where oid = to_regprocedure('public.cards_recycle(uuid, text, integer, timestamptz, integer)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_convert_preview', 'cards_convert');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_convert_log' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
```

### 135-welcome-week.sql

- Chemin : `docs/pending-migrations/cards/135-welcome-week.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : Les 7 cadeaux de la semaine d'accueil.
- Il lui faut : 131 appliqué.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/135-welcome-week.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_welcome';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_welcome_get', 'cards_welcome_claim');   expect 9219b937f388aefb401c728ced7242b9
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_welcome_get', 'cards_welcome_claim');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_welcome' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```

### 136-wait-game.sql

- Chemin : `docs/pending-migrations/cards/136-wait-game.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : Le jeu « Play while you wait ».
- Il lui faut : 131 appliqué.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/136-wait-game.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_wait_rounds';   expect 1
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect 2
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wait_start', 'cards_wait_answer');   expect d52c3a111db7408b4977ae18de013420
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wait_start', 'cards_wait_answer');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_wait_rounds' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```

### 137-invites.sql

- Chemin : `docs/pending-migrations/cards/137-invites.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : Le lien d'invitation réutilisable et sa récompense.
- Il lui faut : 131 appliqué, plus 112 (amis).
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/137-invites.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_invites', 'cards_invite_uses');   expect 2
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 5
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 48e772d3735c33d1b91410957a8f3913
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_invites', 'cards_invite_uses') and rowsecurity;   expect 2
select count(*) from public.cards_invites where uses > 50;   expect 0
select count(*) from (select inviter from public.cards_invite_uses where reward in ('paid', 'pending') group by inviter having count(*) > 10) x;   expect 0
```

### 138-collector.sql

- Chemin : `docs/pending-migrations/cards/138-collector.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : La liste de souhaits à 100, les 3 toploaders, les panoramas étoilés. Remplace `cards_wish` (garde md5).
- Il lui faut : 133 appliqué.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/138-collector.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_panoramas_owned' and column_name = 'starred';   expect 1
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'cards_toploaders';   expect 1
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd8c4f04e5c90bb6432f64b7ce00a9bf2' from pg_proc where oid = to_regprocedure('public.cards_wish(uuid, integer, boolean, timestamptz)');   expect t
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 5
select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect 77e42050f22151af8e734ae94c958577
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_wish', 'cards_wishlist', 'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star');   expect t
select count(*) from pg_tables where schemaname = 'public' and tablename = 'cards_toploaders' and rowsecurity;   expect 1
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
```


### 141-new-types.sql (lane E)

- Chemin : `docs/pending-migrations/cards/141-new-types.sql`. Lien raw : ORCH le donne, figé sur un SHA, quand la branche est poussée après le GO ADS.
- Ce qu'il fait : les quatre nouveaux types de cartes, derrière `NET_CARDS_NEW_TYPES` (éteint) : la colonne `variant` du catalogue, deux tables pour les cartes quiz, les fonctions du tirage du jour, et les lignes de catalogue (fait, quiz, anniversaire de début, anniversaire), jamais dans les packs. Aucune date de naissance n'est stockée : le jour d'anniversaire viendra d'INSTA-1, et tant que sa table n'existe pas, ce type reste éteint.
- Il lui faut : 102, 105, 116 et la table `groups` ; 131 à 138 appliqués avant. S'il manque quelque chose, le fichier s'arrête sans rien changer et dit quoi appliquer (message qui commence par « 141-new-types: »).
- Quand : seulement juste avant l'étape 9, après avoir regardé les captures de la lane E. Rien ne change pour les joueurs tant que le drapeau est éteint.
- Si ça échoue : rien n'a changé (un seul bloc DO). Une seconde exécution ne change rien et dit « already applied ».
- Retour arrière : `docs/pending-migrations/cards/141-new-types.rollback.sql`.

Lignes Verify, telles que le fichier les écrit (colle chaque requête, compare au `expect`) :

```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant';   expect 1
select count(*) from pg_constraint where conrelid = 'public.cards_catalog'::regclass and conname = 'cards_catalog_entity_rarity_part_key';   expect 0
select count(*) from pg_indexes where schemaname = 'public' and indexname = 'cards_catalog_entity_rarity_part_variant_key';   expect 1
select count(*) from pg_trigger where tgname = 'cards_variant_guard' and not tgisinternal;   expect 1
select count(*) from public.cards_catalog where variant is not null and in_packs;   expect 0
select count(*) from public.cards_catalog where variant = 'quiz' and not exists (select 1 from public.cards_quiz_answers a where a.card_no = cards_catalog.card_no);   expect 0
select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_quiz_answers', 'cards_quiz_tries') and rowsecurity;   expect 2
select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name in ('cards_quiz_answers', 'cards_quiz_tries') and grantee in ('anon', 'authenticated');   expect 0
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'd2492f767d02ec6d6604d47ab11100df' from pg_proc where oid = to_regprocedure('public.cards_quiz_norm(text)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '4ffe8d27261256f2b761323b3f641ce6' from pg_proc where oid = to_regprocedure('public.cards_variant_guard()');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = 'f8f42c8c4e76305b31185221eb3b4ab0' from pg_proc where oid = to_regprocedure('public.cards_variant_today(date, boolean)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '7593d0116850b72d4f2685df4ad5e974' from pg_proc where oid = to_regprocedure('public.cards_variant_open(integer, date, boolean)');   expect t
select md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')) = '9d920016845441b35a46696421b91f08' from pg_proc where oid = to_regprocedure('public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)');   expect t
select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect f
select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect t
select count(*) from public.cards_variant_today(current_date, false);   expect 0 (the flag argument false draws nothing, whatever the day)
select count(*) from public.cards_variant_today(current_date, true) t where t.variant = 'birthday' and to_regclass('public.idol_birth_facts') is null;   expect 0 (no INSTA-1 table, no birthday card)
select count(*) from public.cards_wallets where shards_kept > shards;   expect 0
select count(*) from public.cards_owned where bound > copies;   expect 0
select variant, rarity, count(*) from public.cards_catalog where variant is not null group by 1, 2 order by 1, 2;   expect the counts of the notices (information)
```

### 3. Fusionne la PR

C'est toi qui fusionnes. Titre de la PR avec son `[deploy: ...]`, ORCH l'a fixé. Attends « Ready » et lis le journal de build : aucune ligne rouge.
Les six drapeaux sont éteints : l'écran d'aujourd'hui ne bouge pas.

Vérifie vite : /kpopcards s'ouvre, un pack s'ouvre comme avant, la page d'aide /kpopcards/help dit la garantie Full Art et les nouveaux prix.

### 4. CARDS_DEMO_SECRET

Le pack de démonstration du visiteur sans compte n'existe que si cette variable est posée.

1. Vercel, projet `fandomverse`, Settings, Environment Variables, environnement Production.
2. Vérifie que `CARDS_DEMO_SECRET` existe. Sinon, crée-la : une chaîne au hasard d'au moins 16 caractères (32 de préférence). Tu l'inventes toi-même.
   Aucune valeur n'est écrite dans un document, ni dans une conversation.
3. Redéploie (Deployments, la ligne Production du haut, les trois points, Redeploy).
4. Vérifie, déconnecté, dans une fenêtre privée : /kpopcards propose « Open a free pack, no account needed » et le pack s'ouvre.

Retour arrière : supprime la variable et redéploie. Le visiteur ne voit plus que la connexion.

### 5. L'interrupteur des notifications (push)

Éteint tant que tu ne le décides pas. Pour l'allumer :

1. Vérifie que les clés d'envoi existent dans `fandomverse` : `CARDS_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_CARDS_VAPID_PUBLIC_KEY`, `CARDS_VAPID_PRIVATE_KEY`, `CARDS_VAPID_SUBJECT`.
   Sinon, génère-les toi-même avec `node apps/quiz/scripts/cards/vapid-keys.mjs` et colle-les dans Vercel. Jamais dans un document.
2. Pose `NET_CARDS_PUSH` = `1` et `NEXT_PUBLIC_NET_CARDS_PUSH` = `1` (Production), puis redéploie (la seconde est lue au build).
3. Vérifie : le bouton « Notify me » apparaît dans le lobby ; en l'activant sur ton téléphone, tu reçois une notification quand la pile est pleine,
   jamais entre 22:00 et 08:00 heure locale.

Retour arrière : les deux variables à `0` (ou supprimées), redéploie. La tâche planifiée `/api/cron/cards-push` répond 404 et ne fait rien.

### 6. Les drapeaux, un par un

Pour chaque drapeau : projet `fandomverse`, Production, variable à `1`, redéploie, vérifie. Si une vérification échoue : remets la variable à `0` (ou supprime-la),
redéploie, et dis-le à Claude. Un seul drapeau par redéploiement. Attends « Ready » avant de vérifier.

Ordre, et pourquoi :

| # | Variable | Pourquoi à cette place |
|---|---|---|
| 6a | `NET_CARDS_COLLECTOR` | indépendant, le plus calme : classeur, dos, liste de souhaits |
| 6b | `NET_CARDS_V7_OPENING` | la nouvelle ouverture ; l'ancienne reste derrière (retour arrière en une variable) |
| 6c | `NET_CARDS_RHYTHM` | Mon groupe, semaine d'accueil, fin de pile, jeu d'attente |
| 6d | `NET_CARDS_AUTO_SHARDS` | après V7 (seul, il compte pour éteint) ; il demande l'annonce et la conversion unique (étape 7) |
| 6e | `NET_CARDS_INVITES` | le lien d'invitation et le panneau amis |
| 6f | `NET_CARDS_SOCIAL_HIDDEN` éteint | seulement après INVITES allumé |
| 6g | `NET_CARDS_NEW_TYPES` | en dernier, après les captures de la lane E (étape 9) |

#### 6a. NET_CARDS_COLLECTOR

À vérifier, connecté :
- Le classeur : une carte possédée montre son dos (par édition) avec son numéro, son crédit photo et « Pulled 3 Dec 2026 · pack 41 » (ta date, ton numéro de pack).
- Une carte Era se lit sur téléphone ; un Full Art n'a pas de bord.
- Une carte que tu n'as pas est grise avec « Missing », partout (classeur, page de la carte, page de l'idol). Les sujets verrouillés pour l'âge ne changent pas.
- /kpopcards/wishlist s'ouvre : « Looking for: N cards · N shards to craft them », plafond de 100.
- Quand tu as des copies en trop : le bouton « Review N extras » ouvre la feuille de revue.
- Ta page joueur : tu peux choisir 3 toploaders. Une étoile sur un panorama. Un panorama manquant s'ouvre sur ses parties.
- Le bouton de fabrication dit « You have N of N shards. » et affiche les nouveaux prix.

#### 6b. NET_CARDS_V7_OPENING

À vérifier : ouvre 1 pack, puis 5 (« Open all »).
- Le pack 3D, la déchirure suit le doigt (ou un appui long), un moment par édition, le tampon NEW, le résumé avec la meilleure carte sous le projecteur.
- Aucun « Something shines », aucun chemin d'URL à l'écran.
- « Hold to speed up » et « Reveal all » marchent. Un tap pendant un moment Gold ou Full Art finit le moment sans passer à la carte suivante.
- La puce du son n'apparaît qu'une fois par appareil.
- Mouvement réduit (réglage du système) : fondus courts, sans secousse ni flash.
- Sur téléphone, rien ne saute ni ne se coupe.

Retour arrière : `NET_CARDS_V7_OPENING` à `0`. L'ancienne ouverture revient telle quelle.

#### 6c. NET_CARDS_RHYTHM

À vérifier :
- Lobby sur téléphone : le premier écran ne montre que le pack, « Open », une ligne de minuteur et le pack du jour. Le reste est dessous.
- « My group » : choisis un groupe ; le pack du groupe est offert une fois par jour local ; l'objectif de départ (« Starter set: k of n. Finish it for 2 packs. ») avance.
- La semaine d'accueil : « Day N of 7. Come back any day for gift N+1. » ; prends un cadeau ; le second le même jour est refusé.
- Pile vide : « Your next packs » donne des heures locales ; « Play while you wait » : 3 manches par jour, +5 shards pour une bonne réponse.
- « Open all (N) » dès 2 packs. Le compteur « Full Art guaranteed in N packs » est visible.
- Après une ouverture avec un pack bonus en attente, le résumé v7 propose « Bonus pack ready ».
- Le fuseau est envoyé une fois par visite : le changement n'est possible qu'une fois toutes les 20 heures.

#### 6d. NET_CARDS_AUTO_SHARDS (avec la conversion unique : lis l'étape 7 avant)

Annonce d'abord aux joueurs (étape 7), puis allume. À vérifier :
- Ouvre un pack qui contient un doublon : la carte éclate en shards, « Copy: +5 shards » (la valeur de son édition), le compteur monte. Un pack sans carte neuve dit « No new cards, +N shards ».
- Une carte verrouillée garde sa copie.
- Une copie d'un pack ouvert avec des shards de pub donne des shards de pub (gardés) ; les autres donnent des shards libres.
- Les shards gardés ne servent toujours pas à fabriquer.

#### 6e. NET_CARDS_INVITES

À vérifier :
- Dans le panneau amis : « Your invite link » (un seul lien actif, copier, partager, nouveau lien, éteindre).
- Ouvre le lien dans une fenêtre privée : la page montre le pseudo et jusqu'à 3 cartes, et propose un pack d'essai puis la connexion. Elle n'est pas indexée.
- Avec un second compte tout neuf : accepte le lien ; l'amitié se fait dans les deux sens ; quand le nouveau joueur a ouvert un pack, vous recevez chacun 1 pack (au plus 10 fois pour celui qui invite).
- Éteins le lien : le même lien n'est plus valable (la page répond comme pour un lien inconnu ou révoqué).
- Un résumé v7 avec une carte Gold ou Full Art montre le bouton « Share » ; l'image `/api/cards/share/<n>?f=story` s'ouvre en PNG, sans pseudo, avec le crédit photo. Pour une carte Standard, elle répond 404.

Retour arrière : `NET_CARDS_INVITES` à `0`. Le code ami de 24 heures et la règle d'aujourd'hui du panneau amis reviennent.

#### 6f. NET_CARDS_SOCIAL_HIDDEN éteint (seulement après 6e)

Tant que `NET_CARDS_SOCIAL_HIDDEN` vaut `1` et que INVITES est éteint, le panneau amis est caché. Ne l'éteins jamais avant INVITES :
la saisie d'un code à la main reviendrait pour le public sans la carte du lien.

Si la variable vaut `1` aujourd'hui : mets-la à `0` (ou supprime-la), redéploie. À vérifier : le panneau amis est là (il l'était déjà avec INVITES),
et le classement « Everyone » revient. Avant, vérifie le réglage « Show me in the Everyone ranking » de ton propre compte.

Retour arrière : remets `1`. Le panneau amis reste visible tant que INVITES est allumé ; le classement « Everyone » se cache.

#### 6g. NET_CARDS_NEW_TYPES

Seulement à l'étape 9. Voir plus bas.

### 7. La conversion unique des copies

Elle est proposée, relue, jamais forcée. Chaque joueur la fait une seule fois, depuis « Review N extras ».

1. Avant d'allumer `NET_CARDS_AUTO_SHARDS` (6d), annonce-la aux joueurs : les copies en trop peuvent être converties en shards une fois, après une relecture de la liste ; ce qu'ils laissent de côté reste intact et peut encore être recyclé.
2. Allume 6d.
3. Avec ton compte : « Review N extras », la feuille groupe les cartes par édition avec des cases à cocher ; confirme. Chaque carte choisie reste à 1 copie, les shards arrivent (les copies gardées d'abord, en shards gardés).
4. Le bouton n'est plus proposé ensuite : la conversion n'est offerte qu'une fois par joueur.
5. Dans le SQL Editor, deux lignes de contrôle (elles sont aussi dans les lignes Verify de 131 à 138) : `select count(*) from public.cards_wallets where shards_kept > shards;` doit donner 0, et `select count(*) from public.cards_owned where bound > copies;` doit donner 0.

### 8. Les photos de la lane F

Rien n'est publié, rien n'est approuvé, rien n'est écrit en base. Les listes candidates sont dans `docs/design/cards/data/upgrade-1/` : un fichier JSON par groupe
(`katseye.json`, `babymonster.json`, `enhypen.json`, `twice.json`, `blackpink.json`, `stray-kids.json`, `ateez.json`, `txt.json`) et `SUMMARY.md`.

- Total lu le 2026-12-09 : 27 candidats propres et 6 à décider (tous KATSEYE : un avertissement de droits de la personnalité ou une licence en revue sur Commons).
- Seuls KATSEYE (9 cartes neuves possibles) et BABYMONSTER (3) gagneraient des cartes : 12 au total. Les autres groupes sont déjà pleins.
- Aucune miniature n'a été lue. Pour chaque candidat, regarde toi-même combien de personnes sont dans le cadre et si l'âge paraît clair. Commence par les 12 marqués `fits_free_slots`.
- CORTIS et ILLIT restent sans carte photo. Un membre de BABYMONSTER reste exclu par la règle des 18 ans, qui reste inchangée. Jamais de 116c.
- Quand tu retiens des photos : le chemin du lot 6 les fait entrer (`apps/quiz/scripts/cards/verify-harvest.mts`, puis `gen-harvest-sql.mts`, détails dans `docs/o1/reports/CARDS/LOT6-HARVEST.md`), avec « à relire », jamais actives, jamais dans les packs.
- Tu valides ensuite chaque photo dans l'admin, onglet « À relire », puis « Reconstruire le catalogue ».

### 9. Les captures de la lane E, puis NET_CARDS_NEW_TYPES

La lane E écrit le rapport `docs/o1/reports/CARDS/UPGRADE-1-lane-E.md` avec les captures de chaque face (anniversaire, anniversaire de début, quiz, fait).

1. Regarde chaque face. Les photos de l'édition anniversaire sont déjà sous licence ; elles ne tombent que le jour de l'anniversaire et seulement pour un adulte ; la carte quiz ne sort jamais d'un pack.
2. Si une face te va : applique `141-new-types.sql` (voir plus haut) avec ses lignes Verify.
3. Pose `NET_CARDS_NEW_TYPES` = `1`, redéploie. Ouvre quelques packs : aucune de ces cartes ne tombe un jour ordinaire, et la carte fait (sans photo) porte une source.
4. Retour arrière : `NET_CARDS_NEW_TYPES` à `0` ; aucune carte de ces types n'est tirée ni montrée.

## Retours arrière, en une ligne

| Quoi | Comment |
|---|---|
| Un drapeau | sa variable à `0` ou supprimée, redéploie |
| Le biais, les prix, la garantie Full Art, la liste à 100 | les fichiers `.rollback.sql`, dans l'ordre inverse |
| La démo | supprimer `CARDS_DEMO_SECRET`, redéployer |
| Le push | `NET_CARDS_PUSH` et `NEXT_PUBLIC_NET_CARDS_PUSH` à `0`, redéployer |

## Ce que l'aide dit maintenant

La page /kpopcards/help (FAQ) dit déjà, sans drapeau : la garantie Full Art, les nouveaux prix, le biais à 0 jusqu'au pack 100, et que les shards de pub ne fabriquent jamais.
Elle ajoute, avec le drapeau : Mon groupe, la semaine d'accueil et le jeu d'attente (RHYTHM), la conversion des copies (AUTO_SHARDS), le lien d'invitation (INVITES).
L'âge minimum de 15 ans reste écrit. Les chiffres du texte viennent des constantes du code, jamais d'une copie à la main.
