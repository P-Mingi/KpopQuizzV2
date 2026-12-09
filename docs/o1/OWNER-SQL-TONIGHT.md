# Le SQL à lancer toi-même (ORCH, 8 décembre 2026)

Tu lances chaque SQL toi-même, dans l'éditeur SQL du tableau de bord Supabase (projet de production `rdkgouofytwfdpbxbzio`). Aucun agent n'écrit en production.

Règles, pour chaque fichier :
- jamais entre 23:50 et 00:30 UTC ;
- d'abord la sauvegarde, puis la première ligne Verify en lecture seule, puis le fichier entier depuis son lien brut figé sur un SHA, puis les autres lignes Verify ;
- si une valeur diffère de l'attendu, tu t'arrêtes et tu m'envoies la valeur lue, sans rien corriger.

Ce soir : 1 (L43) et 2 (la requête R1-G8). Plus tard : 3 (CORTIS) et 4 (127).

## 1. L43 : vider `idols.photo_url` des photos supprimées (ce soir)

**Condition.** Elle est remplie :
- SEO-2A est fusionnée : #260, commit de fusion `1aa8e52`, le 8 décembre à 15:29 UTC ;
- SEO-2A est déployée : kpopquiz 15:35, hub 15:39, OtakuQuiz 15:44 UTC.

Le fichier ne dépend d'aucun code : il ne touche que la colonne `photo_url` de `public.idols`.

**Lien brut figé.** C'est le SHA de la tête de la PR #260. Le texte est le même au commit de fusion `1aa8e52`.
- Le fichier : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/36276fe0e36e1fa6a016b8c8d2b2346609918a39/docs/pending-migrations/multisite/launch/L43-seo2-idols-photo-url-clear.sql
- Le retour arrière : https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/36276fe0e36e1fa6a016b8c8d2b2346609918a39/docs/pending-migrations/multisite/launch/L43-seo2-idols-photo-url-clear.rollback.sql

**Sauvegarde.** Ouvre Database, puis Backups. La dernière sauvegarde quotidienne doit dater de moins de 24 heures. Au 8 décembre, la plus récente est celle de 01:41 UTC ; la suivante est attendue vers 01:41 UTC le 9 décembre. Sinon, attends-la ou lance-en une.

Le fichier garde aussi sa propre copie des valeurs qu'il efface, dans la table `public.o1_l43_idols_photo_url`.

**Première ligne Verify, en lecture seule, avant le fichier :**

```sql
select count(*) from public.idols where photo_url ~* '^\s*(([a-z][a-z0-9+.-]*:)?//[^/?#]+)?/?(\.{1,2}/)*(anime/)?idols/';
```

Attendu : **118**, ton compte du 7 décembre. Un autre nombre : arrête-toi et envoie-le-moi.

**Le fichier.** Ouvre le lien brut, copie tout, colle-le dans l'éditeur SQL, puis Run. C'est un seul bloc DO : tout passe ou rien.

**Les autres lignes Verify, après le fichier, dans l'ordre :**

| Requête | Attendu |
|---|---|
| la même requête que la première ligne | 0 |
| `select count(*) from public.o1_l43_idols_photo_url;` | 118 |
| `select count(*) from public.o1_l43_idols_photo_url b join public.idols i on i.id = b.idol_id where i.photo_url is not null;` | 0 |
| `select relrowsecurity from pg_class where oid = 'public.o1_l43_idols_photo_url'::regclass;` | t |
| `select count(*) from pg_policies where schemaname = 'public' and tablename = 'o1_l43_idols_photo_url';` | 0 |
| `select has_table_privilege('anon', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('authenticated', 'public.o1_l43_idols_photo_url', 'select'), has_table_privilege('service_role', 'public.o1_l43_idols_photo_url', 'select');` | f, f, t |

Une deuxième exécution du fichier ne change rien.

**Retour arrière.** Le fichier `.rollback.sql`, par le lien ci-dessus.
- Ce qu'il fait : il remet chaque adresse sauvegardée encore vide, laisse une photo posée depuis, et supprime la table de sauvegarde quand elle est vide.
- Après lui, `select to_regclass('public.o1_l43_idols_photo_url');` donne null.
- La requête de la première ligne redonne 118, moins les lignes qui ont reçu une autre photo depuis.

## 2. R1-G8 : la liste des pages /q/ renommées, pour IndexNow (ce soir)

**Condition.** Remplie : SEO-2A est déployée.

C'est une lecture seule : aucun fichier, aucune sauvegarde, rien n'est écrit.

**La requête :**

```sql
select q.slug, q.title, g.name as group_name, g.slug as group_slug, g.fandom_name
from public.quizzes q
join public.groups g on g.id = q.group_id
where q.status = 'published' and q.site_id = 'kpop'
order by q.slug;
```

Attendu : une ligne par quiz publié de kpopquiz.org.

**Ton export.** Exporte le résultat en CSV, avec la ligne d'en-tête : `slug,title,group_name,group_slug,fandom_name`. Enregistre-le ici, hors de git (le dossier est créé) :

`~/kpq-o1/notes/seo2/retitle-quizzes.csv`

Dis-moi quand le fichier y est.

**Ce que je fais ensuite :**
1. `npx tsx src/lib/seo/retitled-list.cli.ts --quizzes ~/kpq-o1/notes/seo2/retitle-quizzes.csv > ~/kpq-o1/notes/seo2/retitled-urls.txt`. La première ligne dit combien de pages /q/ changent sur combien.
2. J'envoie la liste par le workflow IndexNow, entrée `kpop_urls`. La route refuse plus de 100 adresses à la fois : je coupe la liste en lots de 100 au plus, un lancement par lot, l'un après l'autre.
3. Je te donne le nombre d'adresses envoyées et la réponse de chaque lancement.

Rien de cette étape ne touche la base.

## 3. CORTIS : le nom du groupe (plus tard, le jour de la fusion de SEO-2B)

**Condition.** SEO-2B est fusionnée et déployée.

**Pas de fichier.** C'est ta ligne, telle que tu l'as écrite :

```sql
UPDATE public.groups SET name = 'CORTIS' WHERE slug = 'cortis' AND name = 'Cortis';
```

**Sauvegarde.** La même vérification qu'en 1 : une sauvegarde quotidienne de moins de 24 heures.

**Verify avant, en lecture seule :**

```sql
select count(*) from public.groups where slug = 'cortis' and name = 'Cortis';
```

Attendu : **1**. Sinon, arrête-toi.

**Puis la ligne UPDATE.** L'éditeur doit répondre une ligne modifiée.

**Verify après :**

| Requête | Attendu |
|---|---|
| `select count(*) from public.groups where slug = 'cortis' and name = 'CORTIS';` | 1 |
| `select count(*) from public.groups where slug = 'cortis' and name = 'Cortis';` | 0 |

Une deuxième exécution ne modifie aucune ligne.

**Retour arrière :**

```sql
UPDATE public.groups SET name = 'Cortis' WHERE slug = 'cortis' AND name = 'CORTIS';
```

`public.groups` n'a aucun déclencheur (aucune migration du dépôt n'en crée) : la ligne ne touche rien d'autre.

**Avant ou après le déploiement ?** Ma recommandation : juste après le déploiement de SEO-2B, le même jour. Aucune page ne casse dans l'intervalle, dans un ordre comme dans l'autre.
- **Entre le déploiement et ta ligne :**
  - le hub `/cortis-quiz` écrit déjà CORTIS : le titre, la description, le H1, le corps et l'image de partage (`lib/seo/official-name.ts`) ;
  - le reste écrit encore « Cortis » : `/cortis-trivia` (« Cortis Trivia »), les pages /q/ et les cartes de quiz du groupe, le sélecteur de groupe et le Verse.
- **Après ta ligne :** tout écrit CORTIS. Les pages en cache se mettent à jour dans l'heure (ISR d'une heure).
- **Si la ligne passe avant le déploiement :** le code de main n'a pas de cas CORTIS. Il écrit le nom de la base, donc CORTIS partout, et rien ne casse non plus.

## 4. 127 : la provenance des cartes (plus tard, seulement avec ton GO ADS CARDS)

**Condition.**
- Ton GO ADS CARDS.
- La PR ADS-CARDS-1 est poussée, pas encore fusionnée.
- L41 et 128 sont en production. Le fichier le vérifie lui-même, en tête de son bloc DO, avant tout changement :
  - si L41 manque, il s'arrête sur un message qui commence par « 127-trade-provenance: L41 is not applied » et finit par « Nothing changed. » ;
  - si 128 manque ou diffère, il s'arrête sur un message qui commence par « 127-trade-provenance: 128 is not applied » et finit par « Nothing changed. ».
- Le fichier passe avant la fusion de la PR, avant d'allumer `NET_CARDS_ADS`.

**Lien brut, Verify et retour arrière.** Je te les donne au push, figés sur le SHA de la PR. Ce SHA n'existe pas encore.
- Le fichier a 12 lignes Verify. Par exemple, `select public.cards_ad_reward();` doit donner 50.
- Le retour arrière est `127-trade-provenance.rollback.sql`. Il est refusé dès qu'un échange ou un éclat gardé existe.

Une deuxième exécution répond « already applied, nothing changed ».
