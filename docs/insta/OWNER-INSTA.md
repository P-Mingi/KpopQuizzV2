# Instagram kpopVerse : ce que tu fais toi-même, dans l'ordre

Aucun agent ne touche à Meta, à Instagram, aux variables Vercel ni à la base. Tu fais chaque clic. Tu ne colles jamais le jeton dans un chat, une note ou un mail : tu le colles directement dans Vercel.

Tout est éteint par défaut. Rien ne change sur les sites tant que tu n'allumes pas `INSTA_ENABLED`.

## Les variables (noms exacts)

| Nom | Type | Valeur | Rôle |
|---|---|---|---|
| `INSTA_ENABLED` | drapeau | `1` | allume le panneau `/admin/insta` et les crons (kpopquiz.org seulement) |
| `INSTA_MODE` | valeur | `kit` (défaut) ou `api` | `api` autorise l'appel à Meta, sinon Meta n'est jamais appelé |
| `INSTA_DRY_RUN` | valeur | défaut : essai à blanc. `0` seul le termine | essai à blanc : tout tourne sauf les deux appels d'écriture à Meta |
| `INSTA_HANDLE` | valeur | le pseudo choisi | liens du panneau seulement. Les visuels disent toujours "kpopVerse" |
| `INSTA_IG_USER_ID` | secret | l'identifiant numérique du compte | Production seulement |
| `INSTA_ACCESS_TOKEN` | secret, Sensitive | le jeton | Production seulement |
| `INSTA_TOKEN_SET_ON` | valeur | la date du jour, `AAAA-MM-JJ` | âge du jeton, alerte à 45 jours |
| `INSTA_GRAPH_VERSION` | valeur | facultatif, `v23.0` par défaut | version de l'API |
| `INSTA_AI_DRAFTS` | drapeau | `1` | bouton "Brouillon IA" des articles (décision du 7 décembre) |
| `INSTA_AI_MONTHLY_CAP` | valeur | `5` par défaut (USD) | plafond mensuel des brouillons IA |
| `INSTA_AI_MODEL` | valeur | facultatif, `anthropic/claude-haiku-4.5` par défaut | modèle des brouillons IA |
| `AI_GATEWAY_API_KEY` | secret | seulement si l'authentification du projet ne suffit pas | passerelle IA de Vercel |
| `BIRTHDAYS_IMPORT` | drapeau | `1` | import hebdomadaire des anniversaires (a besoin de `INSTA_ENABLED`) |

Pose les secrets en Production seulement, avec la case Sensitive.

## Étape 1. Créer le compte Instagram

1. Sur le téléphone, crée le compte avec le pseudo choisi.
2. Réglages, Type de compte et outils, Passer à un compte professionnel.
3. Type : Business. Catégorie : Site web.
4. Laisse le compte public.
5. Active la double authentification sur Instagram et sur le compte Facebook que tu utilises pour développer.
6. Mets la bio et le lien `https://kpopquiz.org/?utm_source=instagram&utm_medium=social&utm_campaign=bio`.

## Étape 2. Créer l'app Meta et te mettre testeur

1. Va sur developers.facebook.com avec ton compte.
2. Créer une app. Cas d'usage : Autre. Type : Business. Nom : "kpopquiz publisher". Email de contact : `hello@kpopquiz.org`.
3. Ne publie pas l'app. Elle reste en mode développement.
4. Ajoute le produit Instagram, puis "API setup with Instagram business login".
5. Garde les permissions `instagram_business_basic`, `instagram_business_content_publish` et `instagram_business_manage_insights`. Retire les commentaires et les messages si l'écran le permet.
6. Réglages de base de l'app : mets l'adresse de la page de confidentialité de kpopquiz.org.
7. "Add account" : ajoute ton compte Instagram. Cela te rend testeur. Si Instagram affiche une invitation de testeur, accepte-la dans Instagram : Réglages, Sites web et apps (Website permissions, Apps and websites), Invitations de testeur. Les noms exacts de ces menus peuvent changer : vérifie à l'écran.

## Étape 3. Générer le jeton

1. Sur le même écran, "Generate access tokens", puis "Generate token".
2. Connecte-toi à Instagram quand on te le demande.
3. Copie le jeton une seule fois, et va tout de suite à l'étape 4.
4. Note l'identifiant numérique du compte que l'écran affiche. Le panneau n'a pas de bouton "Vérifier la connexion" : tu lis cet identifiant sur l'écran de Meta et tu le colles dans `INSTA_IG_USER_ID`.

## Étape 4. Poser les variables dans Vercel

Projet kpopquiz, Settings, Environment Variables, Production seulement :

1. `INSTA_ACCESS_TOKEN` (Sensitive), `INSTA_IG_USER_ID`, `INSTA_TOKEN_SET_ON` (la date du jour).
2. `INSTA_HANDLE`, `INSTA_AI_DRAFTS=1`.
3. `INSTA_MODE=kit` et rien pour `INSTA_DRY_RUN` (l'essai à blanc reste actif).
4. Ne pose pas encore `INSTA_ENABLED`.

## Étape 5. Le SQL (sauvegarde d'abord)

Règles : fais d'abord une sauvegarde de la base. Jamais entre 23:50 et 00:30 UTC. Un fichier à la fois, dans le SQL Editor de Supabase, avec le lien raw figé sur le SHA. Chaque fichier est un seul bloc DO, il peut être relancé sans danger.

Liens figés sur `294def2`, la tête de la PR au push : le texte des fichiers est le même après la fusion.

1. Fichier 001 :
   `https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.sql`
   Après l'exécution, lance chaque ligne `-- Verify:` du fichier. Valeurs attendues :
   - 6 tables `insta_*`
   - 6 avec la sécurité par ligne (RLS)
   - `paused, dry_run` : true | true
   - créneaux feed | story : 7 | 21
   - droits de `anon` et `authenticated` : 0
   - droit d'exécuter les fonctions `insta_` pour `anon` ou `authenticated` : false
   - seau `insta-media` : `public, file_size_limit` = false | 15728640
2. Fichier 002 :
   `https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.sql`
   Valeurs attendues :
   - 1 table `idol_birth_facts`
   - RLS : true
   - droits de `anon` et `authenticated` : 0
   - politiques : 0
   - exécution de `idol_birthdays_upcoming` pour `anon` ou `authenticated` : false
   - exécution pour `service_role` : true

Retour arrière si besoin, dans cet ordre :

- `https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/002-idol-birth-facts.rollback.sql`
- `https://raw.githubusercontent.com/P-Mingi/KpopQuizzV2/294def2aee55a0382e834c6593b78f11210b13a3/docs/pending-migrations/insta/001-insta-core.rollback.sql`

Après le retour arrière de 001, vide le seau `insta-media` dans le tableau de bord avant de le supprimer.

## Étape 6. La fusion

1. Fusionne la PR. Vercel déploie les trois projets avec le même code. Seul kpopquiz.org exécute les crons Instagram.
2. Dans Vercel, pose `INSTA_ENABLED=1` (Production), puis redéploie.
3. Ouvre `/admin/insta`. Tu dois voir : Mode kit, Essai à blanc oui, Pause oui.

## Étape 7. L'essai à blanc

1. Pose `INSTA_MODE=api`. Garde l'essai à blanc. Redéploie.
2. Dans le panneau, ouvre un brouillon. Écris la légende (5 hashtags au plus), clique Enregistrer, puis Approuver.
3. L'approbation dessine les images une seule fois et les range dans le seau privé. C'est exactement ce que Meta recevra.
4. Clique "Reprendre" (pause levée).
5. Après l'heure du créneau, ouvre le Journal : une ligne "dry" apparaît et le post reste programmé. Rien n'est parti chez Meta.
6. Remets la pause.

Si tu modifies un post approuvé, il repasse en brouillon : approuve-le de nouveau.

## Étape 8. Le premier post en mode kit

1. Laisse `INSTA_MODE=kit`.
2. Sur la fiche d'un post approuvé : "Télécharger le kit" (les JPEG approuvés et la légende) ou "Exporter pour Canva" pour un article.
3. Publie depuis l'app Instagram.
4. Clique "Marquer publié à la main" et colle le lien du post.

## Étape 9. Passer en mode api

1. Pose `INSTA_DRY_RUN=0`, redéploie. Dans Réglages, sors de l'essai à blanc (case de confirmation).
2. Pose `INSTA_MODE=api`, redéploie.
3. Reprends (pause levée), puis sur un post approuvé : "Publier maintenant". Dans les 15 minutes il passe à "publié" avec son lien.
4. Ouvre le post dans Instagram : image, cadrage, légende.
5. Si Meta répond par une erreur de permission ou de revue d'application : remets `INSTA_MODE=kit` et note le texte exact de l'erreur (jamais le jeton).

## Étape 10. Deux semaines d'approbation

Chaque post passe par ton tap pendant les 4 premières semaines. Le planificateur remplit la semaine suivante chaque dimanche à 18:00 UTC. Les brouillons arrivent avec une légende vide : écris-la avant d'approuver. Un Kpopdle est refusé le jour où l'idol du jour a moins de 18 ans.

## Étape 11. Le mode automatique par type

1. Après 4 semaines, Réglages, mode automatique : quiz et Kpopdle seulement.
2. Les articles, explicatifs, anniversaires et débats restent toujours approuvés par toi. Le débat se poste à la main (sticker sondage).
3. Donne la date de début de l'automatique.

## Étape 12. La coupure d'urgence

Du plus rapide au plus lent :

1. Panneau : "Tout mettre en pause". Effet immédiat.
2. Vercel : `INSTA_MODE=kit`, puis redéploie.
3. Vercel : retire `INSTA_ENABLED`, puis redéploie.
4. Instagram : retire l'app dans Réglages, Sites web et apps.

## Anniversaires

1. Pose `BIRTHDAYS_IMPORT=1` quand le SQL 002 est vérifié. L'import tourne chaque lundi à 06:30 UTC.
2. Une date passe seulement si Wikidata et MusicBrainz donnent la même date complète. Sinon la ligne est à vérifier : tranche dans la page Anniversaires.
3. Les posts n'utilisent que le jour et le mois, jamais l'année ni l'âge. Les mineurs, les personnes décédées et les lignes marquées controverse ou à vérifier ne sortent jamais.
4. Le seul gabarit dessiné est bday-2. Sans photo approuvée, la carte part en version texte.

## Le jeton

Il dure 60 jours. Le panneau montre son âge, orange à 45 jours, rouge à 52. Tous les 50 jours : App Dashboard, Instagram, API setup, Generate token, colle-le dans `INSTA_ACCESS_TOKEN`, mets à jour `INSTA_TOKEN_SET_ON`, redéploie. Compte 2 minutes.

## Décision à prendre : les polices des visuels

Les visuels utilisent des polices de remplacement du dépôt : DM Sans à la place de Caveat et de Gaegu, Unbounded 700, Gelasio à la place de Fraunces. Les captures prouvent la mise en page, pas le dessin des polices d'origine. Deux choix :

1. Accepter les polices de remplacement pour le lancement.
2. Ajouter les fichiers OFL d'origine (Caveat 600 et 700, Gaegu, Fraunces) dans `apps/quiz/public/fonts/og/`, ajouter leur licence à côté, déclarer les fichiers dans `apps/quiz/src/lib/insta/render/fonts.ts`, puis régénérer `apps/quiz/src/lib/insta/render/kerning-data.ts` avant le lancement. Un agent peut le faire une fois les fichiers posés par toi.

## Question ouverte

La revue d'application Meta (App Review) est-elle exigée pour publier sur ton propre compte ? D'après la documentation connue, non : en mode développement, un compte testeur ajouté à l'app peut publier. Personne ne l'a vérifié hors ligne. Le premier post de l'étape 9 donne la réponse. Si Meta exige la revue, reste en mode kit.
