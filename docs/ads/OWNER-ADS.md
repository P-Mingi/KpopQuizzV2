# Publicités : les clics du propriétaire, dans l'ordre

Lot ADS-READY-1, 7 décembre 2026, repris le 8 décembre avec tes décisions (section suivante). Tout est construit, testé et éteint. Rien ne s'allume tant que tu n'écris pas un mot de GO.
Aucun agent n'ouvre la console AdSense, ne crée de compte, ne touche à un mot de passe, une clé ou un jeton, et aucun ne change une variable Vercel : tout ce qui suit, c'est toi.

## Tes décisions du 8 décembre 2026, et où elles vivent

1. Bannière du classeur KpopCards : corrigée dans le patch cards (étiquette "Advertisement" visible, au moins 48 px des boutons de page). `NEXT_PUBLIC_CARDS_BANNER_SLOT` reste vide au GO ADS CARDS tant que tu n'as pas vu la correction (étape 6, point 9).
2. La phrase "and kpopquiz.org has none" de la FAQ KpopCards du hub part avec le patch kpopquiz. La PR `ADS-KPOPQUIZ-1` construit donc aussi le hub : titre avec `[deploy: kpop, hub]`.
3. Arrêt d'urgence du test latéral par redéploiement : accepté pour la phase 1 (étape 7).
4. Phase 2 (régions à consentement) : non pour l'instant. Tu décideras après les résultats de la phase 1. La porte R6 ne change pas.
5. Compte Team sur KpopCards : le ticket de pub répond 403 `editorial_account` (le garde de l'API cartes l'arrête avant) : accepté.
6. `[deploy: none]` : ajouté à VERCEL-BUDGET (PR #259).
7. SQL 127 : il s'arrête dès le début, sans rien changer et avec un message clair, si L41 ou 128 manque (étape 6, point 3).
8. `CARDS_AD_REWARD=pack` : accepté comme levier d'urgence. Tant qu'il est tiré, les textes fixes disent toujours "shards" (étape 7).
9. Aucun admin ne voit jamais de pub, double vérification ou non : un clic d'admin serait un clic invalide. Les deux fichiers de pub lisent la liste des admins pour cette seule réponse (pas de pub) ; la porte `admin-lock.static.test.ts` l'autorise et fige la forme de cette lecture.

## L'état de départ (constaté le 7 décembre 2026)

| Site | AdSense | Annonces automatiques | Optimisation automatique |
|---|---|---|---|
| kpopquiz.org | Prêt, ads.txt autorisé | désactivées | ACTIVE, à couper (étape 1) |
| bunnyverse.org | En préparation (les pubs KpopCards attendent "Prêt") | désactivées | ACTIVE, à couper (étape 1) |

`NEXT_PUBLIC_ADSENSE_PUB_ID` est déjà posée sur les projets `fandomverse` (hub) et `kpopquiz` : la balise meta et `/ads.txt` sont servis sur les deux sites.

## Les deux mots de GO

| Tu écris | Ce qui se passe | Quand |
|---|---|---|
| `GO ADS KPOPQUIZ` | Le worker crée la branche `ads-kpopquiz-1` depuis `origin/main` à jour, applique le patch kpopquiz (`git apply --3way`), relance les portes, commit, push, PR `ADS-KPOPQUIZ-1`, titre avec `[deploy: kpop, hub]`. Aucun SQL. Tu fusionnes. | Dès que le lot est fini, sans attendre bunnyverse.org |
| `GO ADS CARDS` | Branche `ads-cards-1`, patch cards, portes, PR `ADS-CARDS-1`, titre avec `[deploy: kpop, hub]`. Le SQL 127 s'applique AVANT la fusion, après L41 et 128. | Seulement quand bunnyverse.org est "Prêt", après la fusion de `ADS-KPOPQUIZ-1` |
| `GO ADS` tout seul | Vaut `GO ADS KPOPQUIZ`. | |

Le patch kpopquiz contient : le test de pub latérale (partie B), les liens d'affiliation (partie C), ces documents, la phrase de la page privacy, la phrase retirée de la FAQ KpopCards du hub, l'élargissement de la porte des admins aux deux fichiers de pub et les lignes kpopquiz des contrats. Le patch cards contient : la pub récompensée en shards, le SQL 127, les pages légales du hub et les lignes cards des contrats.

## Étape 1. Maintenant, dans AdSense

1. **Annonces automatiques : OFF sur les deux sites.** C'est déjà le cas ; vérifie-le une fois. Nous ne voulons jamais d'Auto ads : seul le code place les pubs.
2. **Optimisation automatique : OFF sur les deux sites.** Chemin : Annonces, Par site, le crayon du site, onglet "Optimisation automatique", désactiver, "Appliquer au site". À faire pour kpopquiz.org ET pour bunnyverse.org.
   - Pourquoi : par défaut elle teste des formats d'annonces automatiques sur 50 % du trafic. Elle pourrait ajouter des pubs hors de notre emplacement et fausser le test A/B du côté de kpopquiz.org (le bras "control" doit rester sans aucune pub).
3. **Brand safety, Blocage des annonces, catégories sensibles.** Bloque : rencontres, jeux d'argent, argent facile, perte de poids et régimes, chirurgie esthétique, santé sexuelle, médicaments et compléments, astrologie et ésotérisme. Les noms exacts sont ceux de ta console : prends la catégorie la plus proche de chaque ligne.
4. **Ne clique jamais sur tes propres pubs**, même par curiosité : Google peut suspendre le compte. Pour essayer, utilise le mode test (l'étape 5 ou 6 dit comment).
5. **Centre d'examen des annonces : une fois par semaine.** Regarde les annonces signalées ou bloquées et refuse celles qui ne conviennent pas à un public de fans, dont une part de mineurs.
6. **Le formulaire fiscal W-8BEN**, puis **le code PIN** quand la lettre arrive par la poste (Paiements, dans la console). Sans eux, pas de versement.

## Étape 2. Les blocs d'annonces à créer

Annonces, Par bloc d'annonces, nouveau bloc. Pour chacun, tu ne reprends que le **numéro du bloc** (`data-ad-slot`, 6 à 20 chiffres). Ne colle jamais le code HTML proposé par la console dans le site : le code place lui-même la pub.

1. **Le premier à créer : le bloc display à taille fixe 300 x 600, nommé `kpopquiz-side-rail`.** Son numéro va dans `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT`, projet `kpopquiz`. C'est le seul dont le test latéral a besoin.
2. La pub récompensée KpopCards : `docs/o1/reports/CARDS/LAUNCH-POLISH-ADS.md`, étape 5.
3. Le bloc display de la bannière du classeur, dont le numéro va dans `NEXT_PUBLIC_CARDS_BANNER_SLOT`, projet `fandomverse` (le hub). Tu peux le créer, mais ne pose la variable qu'au point 9 de l'étape 6.

## Étape 3. Confidentialité et messages

- **bunnyverse.org** : crée et **publie** le message "Réglementations européennes" (TCF) avant les pubs KpopCards. C'est le seul outil de consentement du site : n'ajoute aucun autre bandeau. Le code AdSense du site affiche ce message tout seul une fois publié : aucun script à part, rien à coller. Sans message publié, aucune pub n'est demandée en Europe, au Royaume-Uni, en Suisse ni pour un pays inconnu.
- **kpopquiz.org** : ce message n'est nécessaire que **avant la phase 2** du test latéral (les régions à consentement). La phase 2 n'est pas dans la PR `ADS-KPOPQUIZ-1`, et tu as dit non pour l'instant (8 décembre) : tu décideras après les résultats de la phase 1. Tant qu'elle n'est pas fusionnée et allumée, ces régions (Europe, Royaume-Uni, Suisse, pays inconnu) ne voient jamais la pub latérale.

## Étape 4. Les trois noms à vérifier : fait (12 décembre 2026)

Vérifié sur les pages de Google, tu n'as plus rien à comparer. Les adresses des pages sont en tête de `apps/quiz/src/lib/cards/ads.ts`.

| Nom | Résultat |
|---|---|
| Mode test | `data-adbreak-test="on"` : confirmé |
| Joueur connu mineur | `data-tag-for-age-treatment="1"` remplace l'ancien nom. L'ancien (`data-tag-for-under-age-of-consent`) reste en plus sur le script H5, car la page H5 ne cite que lui. Le site ne connaît aucun âge aujourd'hui : aucun des deux n'est écrit |
| Message européen | Le code AdSense l'affiche lui-même : l'adresse `fundingchoicesmessages.google.com` est retirée du code |

## Étape 5. GO ADS KPOPQUIZ : le test latéral de kpopquiz.org (en premier)

Ce que c'est : sur ordinateur seulement, au 2e quiz distinct d'une visite, une seule fois par visite, une pub 300 x 600 à droite du quiz pour la moitié des visites éligibles (l'autre moitié sert de témoin). Jamais au 1er quiz, jamais sur téléphone, jamais pour un admin de la liste (avec ou sans sa double vérification) ni pour un compte Team, jamais dans les régions à consentement (phase 1).

Conditions : étape 1 faite (surtout l'optimisation automatique OFF), bloc `kpopquiz-side-rail` créé (étape 2).

1. Écris `GO ADS KPOPQUIZ`. Le worker te donne le lien de la PR `ADS-KPOPQUIZ-1`. Fusionne-la : sans variable, rien ne change sur le site (le HTML des pages reste identique).
2. Dans Vercel, projet **kpopquiz**, Production, ajoute :

   | Variable | Valeur | Pour |
   |---|---|---|
   | `NET_QUIZ_SIDE_AD` | `1` | la route d'éligibilité répond (sinon 404) |
   | `NEXT_PUBLIC_NET_QUIZ_SIDE_AD` | `1` | le code du test dans le site |
   | `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT` | le numéro du bloc `kpopquiz-side-rail` | l'emplacement |
   | `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST` | `1` | l'essai seulement (pubs de test) |
   | `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE` | `100` | l'essai seulement : pour que ta visite tombe dans le bras pub |

   Ne pose `NET_QUIZ_SIDE_AD_CONSENT_REGIONS=1` qu'une fois le message "Réglementations européennes" d'AdSense actif pour kpopquiz.org : sans lui, les régions à consentement restent exclues (valeur par défaut, rien à faire). Allumé (G4, 14 décembre) : une fois le message répondu, la pub part toujours, même après un refus (Google sert alors une pub limitée, jamais personnalisée), et rien n'est écrit dans le navigateur sans le consentement de la finalité 1. Pose-la aussi sur `fandomverse` pour la même règle sur les pubs du hub, et sur `otakuquiz` pour que la page de confidentialité du réseau servie sous /anime dise la même chose.
3. Redéploie `kpopquiz` (les variables `NEXT_PUBLIC_*` sont figées au build).
4. L'essai. Tu es en France, donc dans une région à consentement : tu ne verras PAS la pub depuis chez toi en phase 1. Utilise un VPN vers un pays hors de la liste (par exemple les États-Unis) ou demande à quelqu'un hors d'Europe. Fenêtre de navigation privée, **déconnecté** (un admin, avec ou sans sa double vérification, et un compte Team ne voient jamais de pub), navigateur de bureau, fenêtre d'au moins 1440 px de large. Joue un premier quiz, puis un autre quiz différent : le rail 300 x 600 apparaît à droite du 2e, avec "Advertisement" au-dessus. Rien au 1er, rien au 3e. Ne clique pas dessus.
5. Retire `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST` et `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE` (ou remets-la à `50`). Redéploie.
6. **Note la date de début** (le jour de ce dernier redéploiement) : le compte des 14 jours part de là.
7. Après 14 jours, lis les résultats avec `docs/ads/SIDE-AD-TEST.md`.

## Étape 6. GO ADS CARDS : la pub récompensée de KpopCards (seulement quand bunnyverse.org est "Prêt")

1. Écris `GO ADS CARDS` au worker : branche `ads-cards-1`, PR `ADS-CARDS-1`. Le rapport te donne le lien raw du SQL 127 figé sur le SHA, avec ses lignes `-- Verify:` et leurs valeurs attendues.
2. **Sauvegarde de la base** (Supabase), jamais entre 23:50 et 00:30 UTC.
3. **Applique 127 AVANT la fusion**, depuis le lien raw figé, dans l'éditeur SQL de Supabase (un seul bloc DO), puis vérifie avec les lignes `-- Verify:`. **127 s'applique avant la fusion et avant d'allumer les pubs.**
   - 127 demande que L41 (coûts de fabrication 200 à 3200) et 128 (statistiques admin) soient déjà appliqués. 128 l'est depuis le 23 novembre. Sinon, une garde en tête du bloc DO s'arrête avant tout changement, avec l'un de ces messages (rien n'est changé, applique le fichier nommé, puis relance 127) :
     - `127-trade-provenance: L41 is not applied (cards_craft is not the L41 body, md5 <md5 en place>). Apply docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql first (it needs 125), then this file. Nothing changed.`
     - `127-trade-provenance: 128 is not applied (cards_admin_stats is missing). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.`
     - `127-trade-provenance: 128 is not applied (cards_admin_stats is not the body of 128, md5 <md5 en place>). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.`
   - Une deuxième exécution répond `127-trade-provenance: already applied, nothing changed`.
   - Ne relance jamais L41 ou 128 après 127 : une nouvelle exécution de 127 le verrait et refuserait, sans rien changer (message "applied, but cards_craft (md5 <md5>) or cards_admin_stats (md5 <md5>) is no longer the body of 127").
4. Fusionne la PR.
5. Essai avec `NEXT_PUBLIC_CARDS_ADS_TEST=1` (mode test de Google). Les branches n'ont plus de preview automatique (VERCEL-BUDGET) : lance une preview avec le Deploy Hook du projet `fandomverse` (`docs/o1/OWNER-VERCEL-BUDGET.md`), ou fais l'essai en production avec la variable de test posée.
6. Puis, projet **fandomverse**, Production : `NET_CARDS_ADS=1` et `NEXT_PUBLIC_NET_CARDS_ADS=1`, et `CARDS_H5_ADS=1` une fois H5 Games Ads approuvé par Google (étape 6 bis). Réglages facultatifs : `CARDS_AD_REWARDS_PER_DAY` (3 par défaut, 20 au plus) ; `CARDS_AD_REWARD` reste non posée (shards par défaut). Redéploie.
7. Un vrai essai avec un compte de joueur que tu crées toi-même, **pas ton compte admin** (un admin, avec ou sans sa double vérification, et un compte Team ne voient jamais de pub) : une pub donne 50 shards gardés, jamais un pack. Ne clique pas sur la pub.
8. Retire `NEXT_PUBLIC_CARDS_ADS_TEST`.
9. La bannière du classeur : étape 6 bis.

## Étape 6 bis. Le déploiement avec CARDS-DESIGN-2 (ta demande du 12 décembre 2026)

Deux pubs, deux conditions différentes :

| Pub | Ce qu'il faut de Google |
|---|---|
| La bannière du classeur (bloc display) | bunnyverse.org "Prêt". Pas besoin de H5 |
| La pub récompensée (50 shards) | bunnyverse.org "Prêt" ET H5 Games Ads approuvé (sur demande, c'est toi qui la fais) |

Projet **fandomverse**, Production :

| Variable | Valeur | Quand |
|---|---|---|
| `NEXT_PUBLIC_ADSENSE_PUB_ID` | déjà posée, n'y touche pas | |
| `NET_CARDS_ADS` | `1` | ce déploiement |
| `NEXT_PUBLIC_NET_CARDS_ADS` | `1` | ce déploiement |
| `NEXT_PUBLIC_CARDS_BANNER_SLOT` | le numéro du bloc display du classeur (6 à 20 chiffres) | ce déploiement |
| `NEXT_PUBLIC_CARDS_ADS_TEST` | `1` | l'essai seulement, à retirer ensuite |
| `CARDS_H5_ADS` | `1` | seulement quand Google a approuvé H5 Games Ads. Sans elle, aucun bouton, aucune tuile et aucune demande de pub récompensée |
| `CARDS_AD_REWARDS_PER_DAY` | rien (3 par défaut) | facultatif |
| `CARDS_AD_REWARD` | ne pose rien | |

Tu peux poser les variables avant que le site soit "Prêt" : Google ne remplit alors pas le bloc, et la page ne montre ni cadre vide ni le mot "Advertisement".

Les essais, avec un compte de joueur que tu crées (jamais ton compte admin ni un compte Team : ils ne voient jamais de pub), sans jamais cliquer sur une pub :

1. Mode test posé, depuis la France : ouvre `/kpopcards/collection`. Le message européen de Google s'affiche. Refuse : aucune bannière. (Pour revoir le message : ajoute `?fc=alwaysshow&fctype=gdpr` à l'adresse.)
2. Accepte : la bannière apparaît sous les boutons de page, avec "Advertisement" au-dessus. Sur ordinateur et sur téléphone.
3. Ouvre `/kpopcards` : tant que `CARDS_H5_ADS` n'est pas posée, aucune tuile "Watch an ad", et le bouton principal ne propose jamais de pub. Ouvrir un paquet marche comme avant.
4. Avec un VPN hors d'Europe (États-Unis) : la bannière apparaît sans message.
5. Une fois H5 approuvé, `CARDS_H5_ADS=1` posée et le projet redéployé : la tuile "+50 shards" apparaît seulement quand une pub est prête. Une pub vue en entier donne 50 shards gardés ; fermée avant la fin, rien.
6. Retire `NEXT_PUBLIC_CARDS_ADS_TEST`, redéploie.

Retour arrière : retire `NET_CARDS_ADS` et `NEXT_PUBLIC_NET_CARDS_ADS` (tout s'éteint), ou seulement `CARDS_H5_ADS` (plus de pub récompensée, la bannière reste), ou seulement `NEXT_PUBLIC_CARDS_BANNER_SLOT` (plus de bannière), puis redéploie.

## Les liens d'affiliation (partie C), quand tu auras ton compte

Le bloc "Get the album" des pages de groupe est livré éteint et vide. Quand tu auras créé toi-même ton compte d'affiliation :

1. Remplis `apps/quiz/src/lib/affiliate/album-links.ts` (un lien par entrée : slug du groupe, album, boutique, adresse https) et fais-le fusionner comme n'importe quel changement.
2. Projet `kpopquiz` : `NET_AFFILIATE=1` et `NEXT_PUBLIC_NET_AFFILIATE=1`, redéploie.

Chaque lien est `rel="sponsored nofollow noopener"`, ouvert dans un nouvel onglet, avec la phrase "Affiliate link: we may earn a commission if you buy." à côté. Le bloc est sous la liste des quiz, jamais dans un quiz, un seul par page.

## Étape 7. Le retour arrière de chaque partie

Vercel n'applique une variable qu'aux nouveaux déploiements : après chaque changement ci-dessous, **Redeploy** le projet (le même code suffit).

| Partie | Retour arrière |
|---|---|
| Test latéral (kpopquiz) | Arrêt (par redéploiement, accepté pour la phase 1 le 8 décembre) : `NET_QUIZ_SIDE_AD=0` (ou retire-la), redéploie : dès ce déploiement la route répond 404 et plus aucune nouvelle visite n'est éligible. Un onglet déjà ouvert qui avait reçu un oui le garde jusqu'à la fin de sa visite (30 minutes sans quiz). Retrait complet : retire aussi `NEXT_PUBLIC_NET_QUIZ_SIDE_AD`, `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT`, `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE`, `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST`, `QUIZ_SIDE_AD_CONSENT_REGIONS`, redéploie : le code du test n'est plus dans le site. La petite note `kq_visit` des navigateurs ne sert plus et n'est plus lue. |
| Phase 2 seule (régions à consentement) | Retire `NET_QUIZ_SIDE_AD_CONSENT_REGIONS` (sur `kpopquiz`, `fandomverse` et `otakuquiz`), redéploie : les régions à consentement sont de nouveau exclues du test latéral, un refus ne donne plus de pub sur le hub, et les pages de confidentialité reprennent la phrase "If you refuse, no ad is requested". |
| Affiliation | Retire `NET_AFFILIATE` et `NEXT_PUBLIC_NET_AFFILIATE`, redéploie (ou vide le fichier de liens) : plus aucun bloc, le HTML des pages de groupe redevient celui d'avant. |
| KpopCards, pub | `fandomverse` : retire `NET_CARDS_ADS` et `NEXT_PUBLIC_NET_CARDS_ADS`, redéploie : plus de script, de bannière ni de tuile, les routes répondent 404. |
| KpopCards, retour aux packs | Levier d'urgence (accepté le 8 décembre) : `CARDS_AD_REWARD=pack` (le SQL 121 reste en place pour cela), redéploie. Tant que le levier est tiré, les textes fixes disent toujours "shards" : les conditions du hub, la phrase de la page de confidentialité, la réponse de la FAQ sur les shards et les données d'aide. Seuls suivent le levier et disent "1 pack" : le bouton principal, la tuile et la fenêtre de pub du salon, le message après la pub, la phrase sur les pubs de la page des chances et la réponse de la FAQ "Why are there ads?". |
| KpopCards, SQL 127 | `docs/pending-migrations/cards/127-trade-provenance.rollback.sql`, appliqué par toi dans l'éditeur SQL de Supabase après une sauvegarde. **Il ne marche qu'avant la première pub donnée** : dès qu'un joueur a des shards gardés, une carte gardée, un pack gardé ou un événement de pub en shards, il refuse et ne change rien. Après, le retour arrière passe par les variables : `NET_CARDS_ADS` retirée (plus de pub) ou `CARDS_AD_REWARD=pack` (retour aux packs), et 127 reste en place. |
| AdSense | Optimisation automatique et annonces automatiques restent OFF dans tous les cas. |

Toutes les variables, avec leur projet, leur format et leur défaut : `docs/o1/contracts/flags-env.md` (section 3, "Ads on kpopquiz.org" et les réglages Cards) et `docs/o1/LAUNCH-RUNBOOK.md` (sections 1.3 et 1.4).
