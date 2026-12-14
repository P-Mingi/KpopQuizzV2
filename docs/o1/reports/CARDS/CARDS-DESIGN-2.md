# CARDS-DESIGN-2 : le nouveau dessin des cartes, du booster et de l'ouverture

Branche `o1/cards-design2`. Le même déploiement porte aussi les pubs KpopCards (étape 6 bis de `docs/ads/OWNER-ADS.md`) et BUNNYVERSE-CONTENT-1 (`docs/o1/reports/CARDS/BUNNYVERSE-CONTENT-1.md`).

Aucun SQL. Aucune écriture en base. Aucune nouvelle dépendance.

## 1. Ce qui change pour le joueur

| Point du brief | Fait |
|---|---|
| 1. Six éditions et le dos | Dessin F en entier : Standard papier, Stage métal et menthe, Holo à points, Era deux encres avec l'année, Gold guilloché, Full Art plein cadre. Unités cqi, visage protégé, dos bleu nuit, fantôme "Missing", une seule lumière qui suit le doigt ou le gyroscope, version fixe en mouvement réduit. Groupes, panoramas et events à la même échelle |
| 2. Année de l'Era | Année de la photo, sinon année de début. Le catalogue public ne donne que l'année |
| 3. Deux encres de l'Era | Calculées dans un Worker depuis les pixels de la photo ; repli en filtre CSS |
| 4. Les six gemmes | Dans la ligne de l'ouverture, dans le résumé et sur la page de la carte, avec "3 of 6 editions" |
| 5. Le booster | Film imprimé BV1, Golden pack en perle à bande noire, main de paquets dans le lobby avec le Golden à sa place |
| 6. L'ouverture | Rareté montante, indices vrais, un moment par édition, NEW discret, ligne de rareté, résumé W1 de U1, particules tenues hors du visage (voir le point 8 pour les photos mal cadrées), éclair derrière la carte, son coupé par défaut, mouvement réduit |

La nouvelle ouverture et les nouvelles cartes sont pour tout le monde, sans drapeau. Retour arrière : annuler la fusion.

Choix faits :
- Gemme de l'Or : un lingot (avant : une couronne).
- Sur l'écran de fin, "Open another" est le bouton principal, "Done" le second. S'il n'y a plus de paquet, "Done" est le principal.
- Sur un écran court, les cartes du résumé rapetissent d'abord, puis la progression disparaît, puis l'échelle. Les boutons restent toujours à l'écran. Dans Safari sur iPhone (664 px), l'échelle est là.
- L'ouverture dit de nouveau "DEMO PACK", "PACK OF THE DAY" et "BONUS PACK", comme avant.

## 2. Vitesse, CPU ralenti 4 fois

| Écran | Mesure | Cible |
|---|---|---|
| Classeur | 60 fps | 60 |
| Carte live | 57 à 60 fps | 50 |
| Moment Full Art | 52,6 à 53,3 fps, image la plus longue 50 ms | 50, jamais plus de 100 ms |
| Moments Gold, Era, Holo | 58,3 à 59,5 fps, image la plus longue 67 ms | idem |

Limites : serveur de développement, navigateur sans carte graphique, pas de vrai téléphone. Une image de 117 à 183 ms tombe à chaque arrivée du résumé, après la révélation : non corrigée. Détail : `docs/o1/evidence/cards/design2/open/perf.md`.

## 3. Fautes trouvées avec les vraies photos, corrigées

- La photo Full Art s'assombrissait une seconde après la révélation.
- Gemmes absentes, coins noirs ou blancs, photo sous la plaque Or, horloge qui redessinait toutes les cartes chaque seconde.
- Titre du dos en haut, deux lignes l'une sur l'autre.
- Cinq noms longs coupés sur les petites cartes (Manon Bannerman, Sophia Laforteza, Daniela Avanzini, Megan Skiendiel, Girls' Generation). 443 noms mesurés ensuite, aucun coupé.
- Cote et nombre d'éditions écrits deux fois, bande sombre sur l'écran de fin.
- Bouton des shards trop petit au doigt (36 px, maintenant plus de 44) et deux textes gris trop pâles (lobby, page de la carte). Ces trois défauts existent en production.
- Sur un iPhone très ancien (Safari avant 15.4), aucun paquet ne pouvait s'ouvrir : la clé envoyée était toujours refusée. Défaut de production aussi.

## 4. Les contrôles

| Contrôle | Résultat |
|---|---|
| Types (tsc) | propre |
| Suite complète | 851 fichiers, 14 344 tests réussis, 4 sautés, 0 échec. Après la toute dernière correction (la clé des vieux iPhone) : types, 907 tests des cartes et les 3 builds relancés, tous verts |
| Builds hub, anime, kpop | réussis, aucun avertissement "whole project was traced" |
| `check:routes`, `check:docs-secrets` | réussis |
| Parcours joueur dans un navigateur (démo, 1 paquet, 5 paquets, paquet du jour, Golden, Gold, Full Art, Reveal all, sets, classement, recyclage) | 14 réussis, 1 sauté (aucune carte à fabriquer dans l'exemple) |
| Moteur de Safari (WebKit 26.6), taille iPhone : lobby, classeur, carte, dos, ouvertures Full Art, Gold, Era et Holo | même rendu que Chrome, aucune erreur de page |
| Accessibilité : 44 px, focus, noms, mouvement réduit | 15 sur 15 |
| Rien ne dépasse, de 360 à 1920 px, et l'ouverture sur 13 tailles d'écran | 19 sur 19 |
| Pubs KpopCards, avec un faux Google | 26 sur 26 |
| axe sur 26 écrans | 0 faute de contraste (6 en production). Reste une remarque sur le nom lu des cartes et de quelques boutons, la même en production |
| Parité de kpopquiz.org, 60 pages, hors ligne | rien de visible ne change : 30 pages identiques au caractère près, 29 où seules les balises de script diffèrent, 1 avec un commentaire HTML invisible en plus |

Précisions honnêtes :
- L'outil de parité répond "différent" : Next.js découpe un fichier de 233 Ko en deux (203 et 29). Le poids total baisse d'environ 250 octets compressés, et aucun code de carte n'entre dans kpopquiz.org.
- `check:metadata-dupes` et `check:indexability` ont besoin de la vraie base, interdite aux agents. À la place : titres et descriptions comparés sur 23 pages du hub et d'OtakuQuiz (0 doublon, 0 vide), robots et canonical relus page par page. À relancer après le déploiement.

Contraste : le plus faible mesuré est 4,98. Le mot "Full Art" en dégradé n'est pas mesuré.

## 5. Les preuves

- `docs/o1/evidence/cards/design2/final/` : avant et après, éditions à 360, 150 et 95 px, classeur, lobby, paquets, groupe, panorama, event.
- `docs/o1/evidence/cards/design2/open/` : les quatre séquences avant et après, une image toutes les 150 ms environ.
- Ces images utilisent des silhouettes, jamais les photos de production. Les mêmes avec les vraies photos restent hors du dépôt.
- Il n'existe aucune carte event en production : la capture vient d'un exemple local.

## 6. Les variables de ce déploiement

Projet **fandomverse**, Production :

| Variable | Valeur |
|---|---|
| `NET_CARDS_ADS` | `1` |
| `NEXT_PUBLIC_NET_CARDS_ADS` | `1` |
| `NEXT_PUBLIC_CARDS_BANNER_SLOT` | le numéro du bloc display du classeur (6 à 20 chiffres) |
| `NEXT_PUBLIC_CARDS_ADS_TEST` | `1` pour les essais, puis à retirer |
| `NEXT_PUBLIC_ADSENSE_PUB_ID` | déjà posée, n'y touche pas |
| `CARDS_H5_ADS` | ne la pose pas avant l'accord de Google pour H5 Games Ads, ensuite `1` |
| `CARDS_AD_REWARD`, `CARDS_AD_REWARDS_PER_DAY` | ne pose rien |

Projet **kpopquiz** : retire `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST` et `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE` juste avant.

Les faits sur les pubs :
- Mineur connu : `data-tag-for-age-treatment`. L'ancien attribut n'est gardé que là où la page H5 de Google le demande.
- Aucun script CMP à part : le message européen publié dans AdSense passe par le code AdSense.
- Sans `CARDS_H5_ADS`, aucun bouton, aucune tuile et aucune demande de pub récompensée (prouvé par un test).
- Tant que bunnyverse.org n'est pas "Prêt", Google ne remplit rien et la page ne montre aucun cadre vide.

Les six essais : `docs/ads/OWNER-ADS.md`, étape 6 bis.

## 7. À faire par le propriétaire

1. Essayer sur le téléphone (adresse et liste dans le message de remise).
2. Publier le message européen dans AdSense pour bunnyverse.org, demander H5 Games Ads.
3. Après le déploiement : les six essais, puis demander un nouvel examen AdSense de bunnyverse.org.

## 8. Décisions à prendre

| Question | Ma recommandation |
|---|---|
| 107 idols affichent "Soloist" parce que la carte de leur groupe n'est pas active (Nayeon, Felix, Jennie, Miyeon) : leur section de classeur et leur paquet en dépendent | Oui, afficher leur vrai groupe, dans un petit lot à part : cela déplace des cartes dans les classeurs des joueurs |
| Ouvrir "How to play" par défaut sur Kpopdle, pour que le relecteur d'AdSense voie le texte | Oui, une ligne |
| Cadre du visage par photo : 165 cartes Holo sur 207 gardent le point par défaut du fichier, et sur une photo décentrée les points touchent le visage (exemple : Giselle Holo) | Oui, au prochain lot de photos |

## 9. Propositions pour plus tard

- Calculer les deux encres de l'Era au moment de la publication des fichiers.
- Cache plus long pour les fichiers de cartes (aujourd'hui `no-cache`) : le classeur s'ouvrirait plus vite.
- Nombre de propriétaires, numéro d'impression, date de tirage au dos.

## 10. Reste connu

- Les mini-paquets d'Open 5 gardent l'ancien dessin.
- Le décor flou de la photo derrière le Full Art n'est pas construit.
- D'anciennes règles CSS du paquet restent dans `kpopcards.css`, car le lobby les utilise encore.
