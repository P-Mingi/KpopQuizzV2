# Communauté Bunnyverse : ce que tu fais, et quand (COMMUNITY-1)

Rien ne s'ouvre tout seul. Le code arrive éteint : tous les drapeaux de la communauté sont absents par défaut, et sans eux
kpopquiz.org et /anime gardent exactement leurs pages d'aujourd'hui, le `/community` du hub répond 404 et chaque nouvelle route
`/api/community/*` répond 404. Tu ouvres étape par étape : S5 (SQL et fusion), S6 (bêta privée sur invitation), S7 (ouverture),
S8 (e-mails puis indexation).

Aucun agent n'a créé de compte KLIPY, vu ou manipulé une clé, changé une variable Vercel ou écrit en production.

## Règles pour coller le SQL

- Supabase, SQL Editor du projet de production, **un fichier à la fois, dans l'ordre du tableau ci-dessous**.
- **Jamais entre 23:50 et 00:30 UTC** (les crons du jour tournent à ce moment-là).
- Les liens bruts, figés sur le SHA de la PR, sont dans le corps de la PR. Colle le contenu du lien, pas une copie locale.
- Chaque fichier est un seul bloc `DO` : s'il échoue, il n'écrit rien. Il est rejouable : un second passage ne change rien.
- Après chaque fichier, lance ses lignes `-- Verify:` (en tête du fichier) et colle les résultats dans la PR.
- Retour arrière : le fichier `.rollback.sql` du même nom, dans l'ordre inverse. Un retour arrière refuse de tourner tant
  que la table qu'il supprimerait contient des données.

## Les clics, dans l'ordre

| Clic | Ce que tu fais | Quand |
|---|---|---|
| K-01 | Valider les décisions D-01 à D-39 et répondre à O-1 à O-6. | Fait le 24 novembre 2026. |
| K-G1 | Créer toi-même le compte partenaire KLIPY (bouton "Create API Key" de https://docs.klipy.com/, ton e-mail, ton mot de passe). Créer une plateforme "Bunnyverse" et une clé de test avec "Advertisements" désactivé. Régler le contenu au niveau le plus strict proposé. | Maintenant : le fournisseur fixture couvre le build et les tests jusque-là. |
| K-G2 | Écrire au support KLIPY depuis ce compte et demander un oui ou un non écrit sur : (1) appeler l'API seulement depuis notre serveur ; (2) faire passer les médias par notre domaine sans transmettre l'IP du visiteur, avec un cache navigateur de 24 h ; (3) garder les résultats de recherche 10 à 15 minutes et les métadonnées 24 heures ; (4) l'attribution exacte pour un chat web et un post web ; (5) leurs conditions de traitement des données au sens du RGPD et le lieu de traitement ; (6) si un `customer_id` par utilisateur est obligatoire. Colle la réponse (sans clé) dans `docs/community/GIF-PROVIDER.md`. **Sans le oui écrit de KLIPY sur le proxy des médias (question 2), les GIF restent éteints.** | Avant S6. |
| K-02 | Vérifier que la sauvegarde quotidienne du jour existe et que l'usage est loin du quota (le plafond de dépense peut geler le projet). | S5, juste avant K-03. |
| K-03 | Coller C01 à C07 dans le SQL Editor, un par un, lancer les lignes Verify, coller les résultats dans la PR. Le code reste inerte sans les drapeaux, donc le SQL peut passer avant la fusion. | S5. |
| K-04 | Fusionner la PR avec "Create a merge commit", vérifier le déploiement, lire le rapport de parité. | S5, après K-03. |
| K-06 | Lire et signer l'évaluation des risques du UK Online Safety Act : `docs/community/RISK-ASSESSMENT.md` (contenus illégaux, accès des enfants). | Avant S6. |
| K-07 | Approuver le paragraphe des conditions (section communauté), les ajouts à la politique de confidentialité (contenus de la communauté, tranche d'âge, dossiers de modération, durées de conservation) et la page des règles. Les textes sont dans `docs/o1/reports/CMD/PR-TEXT.md`. | Avant S6. |
| K-G6 | Approuver avec K-07 le paragraphe de confidentialité des GIF (17.10) et le texte de la règle R7 (17.9), dans le même fichier. | Avant S6. |
| K-08 | Recruter : approuver l'annonce aux 100 meilleurs joueurs, poster sur le serveur Discord, faire passer les entretiens, nommer dans la console (`/admin/community`, onglet Roles). | Avant S6. |
| K-05 | Vercel, projets kpopquiz, otakuquiz et fandomverse : `NET_COMMUNITY=1`, `NEXT_PUBLIC_NET_COMMUNITY=1`, `NET_COMMUNITY_CHAT=1`, puis redéployer. | S6. |
| K-09 | Vérifier que chaque modérateur nommé a activé la double authentification (TOTP) : colonne "Two-step" de l'onglet Roles de la console. Sans elle, un modérateur ne voit la file qu'en lecture. | S6. |
| K-10 | Coller `launch/LC01-launch-spaces.sql` (ta ligne de propriétaire et les 5 espaces prévus, tous en `planned` et sur invitation). Puis, en option : `C08-legacy-import.sql` après sa requête de comptage à blanc, et `launch/LC02-founding-badge.sql`. Créer les codes d'invitation dans la console et les envoyer. | S6. |
| K-11 | Vercel Firewall : une règle de limite de débit sur `/api/community/*`, par exemple 120 requêtes par minute et par IP. | S6. |
| K-G5 | Vercel Firewall : une règle sur `/api/community/gifs/m/*`, 600 requêtes par minute et par IP, à côté de K-11. | S6. |
| K-G3 | Seulement après un oui à K-G2. Vercel, les trois projets : `KLIPY_API_KEY` en variable Sensitive (clé de production en Production, clé de test en Preview) et `NET_COMMUNITY_GIF_PROVIDER=klipy`, puis redéployer. | S6. |
| K-G4 | Dans le panneau KLIPY, demander l'accès production de la clé : catégorie "community chat", utilisateurs actifs mensuels "under 1,000", un enregistrement d'écran de moins de 25 Mo du sélecteur sur le déploiement de preview. | Pendant la semaine de bêta S6. |
| K-12 | Lire chaque semaine le rapport Realtime de Supabase. Le plafond de dépense est activé (500 connexions, alerte à 350, O-4). Après 2 semaines au-dessus de 350 connexions au pic, décider du plafond. | À partir de S6. |
| K-13 | Passer l'accès des espaces à `open` dans la console. Plus tard `NET_COMMUNITY_EMAIL=1`, puis `NET_COMMUNITY_INDEXING=1`, chaque fois avec un redéploiement. | S7, puis S8. |
| K-G7 | `NET_COMMUNITY_GIFS=1` sur les trois projets après une semaine de bêta propre avec les GIF sur la preview, puis redéployer. | S7. |
| K-14 | Chaque semaine : la file des déblocages, les propositions de repos, les appels de plus de 7 jours, les escalades. | À partir de S7. |

## Le SQL, fichier par fichier

Dossier `docs/pending-migrations/community/`. Les lignes Verify complètes et leurs valeurs attendues sont en tête de chaque
fichier ; voici l'essentiel.

| Ordre | Fichier | Ce qu'il crée | Verify, valeurs attendues |
|---|---|---|---|
| 1 | `C01-core.sql` | Le personnel, les espaces, les salons, les membres, les profils de communauté, la tranche d'âge, le journal de modération (en ajout seul), les sanctions, les notes, les compteurs de débit ; les fonctions d'onboarding, d'adhésion, de rôles et d'administration des espaces ; l'attribution du badge "Founding member" à l'adhésion (sans effet tant que LC02 n'est pas collé). Aucune ligne. | 9 tables avec RLS ; 0 espace ; `cm_rate_hits` avec RLS = 1 ; 0 privilège de colonne pour `anon` sur les colonnes privées ; le déclencheur du badge = 1 ; le déclencheur d'ajout seul = 1 ; `cm_onboard` : f, f, t ; 6 politiques ; 3, 1000, 2 ; 50 fonctions `cm_` ou plus. |
| 2 | `C02-chat.sql` | Les messages et leurs tables liées, les événements, les fonctions du chat, la politique Realtime `cm_receive` (la politique du mode Live reste en place), le côté chat des GIF. | 8 tables ; `cm_receive` = 1 ; `live_rooms_receive` = 1 ; `gif` est jsonb ; 3 contraintes ; 0 politique sur `cm_gif_media` ; `cm_topic_ok` f, t ; `cm_send` f ; les lectures service t. |
| 3 | `C03-posts.sql` | Les posts, commentaires, cœurs, sondages et leurs fonctions, la ligne de série des posts du Lounge, l'export des données d'un fan. | 6 tables ; 1 index GIN ; 2 contraintes ; `series_group_id` = 1 ; t, f ; 15 fonctions ; f, t ; 0 post. |
| 4 | `C04-safety.sql` | Les signalements, appels, blocages, filtres (238 termes de départ), liste blanche des liens (8 domaines), blocages de GIF, propositions des modérateurs, le limiteur du formulaire d'avis public (une empreinte du jour, jamais l'IP) ; la modération, les appels, les avis, la lecture du journal. | 9 tables ; contact 36, private_life 71, sasaeng 45, self_harm 45, sexual_idol 34, spam 7 ; 8 domaines ; f ; f, f ; t ; 4 index. |
| 5 | `C05-growth.sql` | Les demandes d'espace, les candidatures de modérateur, les invitations, les statistiques du jour, le résumé hebdomadaire, les repos écartés ; le cron du jour. | 6 tables ; 0 demande ; l'index `NULLS NOT DISTINCT` = 1 ; 17 fonctions ; `cm_daily` f, t ; `cm_request_board` t. |
| 6 | `C06-notifications.sql` | Les 7 types de notification de la communauté et la porte des préférences. Protégé par les empreintes md5 de la production : il refuse de tourner si la contrainte ou la fonction a changé depuis le 24 novembre. | t ; t ; 1. |
| 7 | `C07-deletion.sql` | La suppression de compte (passeport et `admin_delete_account`) emporte la communauté : un déclencheur avant suppression sur `profiles` laisse des pierres tombales sans auteur ni texte. Protégé par les empreintes md5 des trois fonctions de suppression. | déclencheur = 1 ; 0 clé étrangère `no action` ; `cm_erase_user` f, f. |
| 8 | `launch/LC01-launch-spaces.sql` | Ta ligne de propriétaire (le profil `mingi`) et les 5 espaces prévus : K-pop Lounge, BTS, Stray Kids, Anime Lounge, Bunnyverse Lounge (construit mais fermé, O-3). Tous en `planned`, sur invitation. | 5 espaces ; 5 forums ; 5 salons `#general` ; 3 salons de modération ; 1 propriétaire ; 5 en `planned` et sur invitation. |
| 9 | `C08-legacy-import.sql` (option) | Copie les fils et les blogs que les fans ont postés sur `/community` avant ce lot dans les posts. Lance d'abord sa requête de comptage à blanc (en tête du fichier). | le nombre du comptage à blanc (moins les ignorés de la notice) ; 0 ; le même nombre qu'avant le fichier. |
| 10 | `launch/LC02-founding-badge.sql` (option) | Le badge "Founding member", une ligne par site (O-6). Il ne donne aucun XP. Il est gagné en rejoignant un espace dans ses 30 premiers jours. | les 3 badges sur leurs sites ; 0. |

## Les drapeaux

| Drapeau | Rôle | Éteint |
|---|---|---|
| `NET_COMMUNITY` | les pages, routes et crons de la communauté | pages d'aujourd'hui, routes en 404, crons `disabled` |
| `NEXT_PUBLIC_NET_COMMUNITY` | son jumeau public : la pastille du menu, les entrées depuis les quiz, les îlots client | rien n'est rendu, les pages gardent leurs octets |
| `NET_COMMUNITY_CHAT` | les salons de chat et Realtime | des forums seulement |
| `NET_COMMUNITY_EMAIL` | le résumé hebdomadaire et les e-mails de modération | rien n'est envoyé par e-mail |
| `NET_COMMUNITY_INDEXING` | un post mis en avant et éligible est indexable, dans le sitemap et IndexNow | tout est noindex |
| `NET_COMMUNITY_GIFS` | les GIF | routes GIF en 404, GIF existants en "GIF unavailable" |
| `NET_COMMUNITY_GIF_PROVIDER` | `klipy` en production, `fixture` pour le développement et les tests | GIF éteints |

## Ce qu'il faut savoir

- 15 ans et plus partout (O-1). Un fan qui déclare moins de 13 ans voit la communauté verrouillée, et la suppression de son
  passeport démarre avec la fenêtre d'annulation de 7 jours qui existe déjà (O-2).
- Les 9 comptes Team ne participent jamais à un espace. Les espaces n'ont pas de logo, seulement des initiales.
- Aucun compteur de présence n'est affiché, et chaque chiffre public respecte les seuils du plan 13.3.
- Le guide des modérateurs est `docs/community/MOD-HANDBOOK.md`.
