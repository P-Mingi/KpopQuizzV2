# BRAND-OG-1 : ce que le propriétaire fait lui-même

Lot BRAND-OG-1 (branche `brand-og-1`). La spec est `Claude outputs/brand-og/BRAND-OG.md`, sections 3.2 et 4.5. Il ne reste rien à coder :
voici les clics, dans l'ordre.

## Ce que la PR change

- **Icônes de bunnyverse.org :** le lapin blanc sur rose #D13A6E (`public/brand/hub/`), comme décidé le 2026-11-27 (LEDGER D-133).
  Le logo Organization du hub (JSON-LD) est le même lapin rose. OtakuQuiz garde son icône d'onglet.
- **Images de partage :** la famille "Big mark" sur le hub, OtakuQuiz, Otakudle, Kpopdle, la page des jeux du jour et KpopCards.
  Elles ne dessinent aucune image sauf le lapin. kpopquiz.org garde ses images de partage telles quelles.
- **Images non vérifiées, chemins fermés :**
  - A : une image de série n'est montrée que si "licence vérifiée" est cochée ;
  - B et C : l'image de partage d'un quiz ou d'une série d'OtakuQuiz ne lit plus la couverture du quiz ni le logo de la série ;
  - D : l'admin refuse `own_photo` et `cc0` sans source, ou avec une source wiki, sur les bannières et les cartes du jeu du jour,
    de l'accueil et des pages de jeux. C'est vrai à l'enregistrement et au bouton "Remettre" de l'historique.

## 1. Avant ou juste après la fusion : les images de séries (2 minutes)

Dès le déploiement, une image de série sans la case "licence vérifiée" n'est plus montrée. La série reprend sa photo fournie (un objet ou
un lieu, sans personnage).

- Admin, onglet Photos : coche "licence vérifiée" sur chaque image de série que tu veux garder.
- La vue publique demande aussi une vignette de 96 px, et une source vide ou en https. Une image enregistrée par l'admin a déjà sa
  vignette. Une image ajoutée autrement, par exemple en SQL, doit en avoir une.

## 2. Le chat noir (5 minutes, BRAND-OG.md 3.2)

Une image tirée d'un film d'animation appartient à son studio. Sauf accord écrit du studio, elle doit être retirée.

1. **Admin, onglet Photos.** Cherche le chat dans ces emplacements, puis clique "Retirer" :
   - `home:otakudle`, `banner:otakudle`, `banner:daily` ;
   - `daily:mode-*` ;
   - les autocollants de la page "daily".

   Tu peux aussi le trouver en lecture seule dans l'éditeur SQL :

   ```sql
   select id, key, type, page, license, license_note, source_url, published_at
   from public.site_assets
   where retired_at is null and path is not null
     and (page in ('daily', 'home') or key like 'home:%' or key like 'banner:%' or key like 'daily:%')
   order by published_at desc;
   ```

2. **Supprime ses fichiers** du bucket `entity-images` : `path`, `mid_path` et `thumb_path` de la ligne. Un objet public répond tant
   qu'il existe.
3. **Une fois que l'adresse de l'image répond 404 :**
   - Google, outil "Supprimer du contenu obsolète", avec l'adresse de l'image ;
   - Search Console, inspection de l'URL `https://bunnyverse.org/daily`, puis "Demander une indexation".

## 3. Après le déploiement : Search Console (BRAND-OG.md 4.5)

Propriété bunnyverse.org. Pour chaque adresse : "Inspection de l'URL", puis "Demander une indexation". Le quota est d'environ 10 par
jour.

- `https://bunnyverse.org/`
- `https://bunnyverse.org/daily`
- `https://bunnyverse.org/otakudle`
- `https://bunnyverse.org/otakudle/one-piece`
- `https://bunnyverse.org/otakudle/dragon-ball`
- `https://bunnyverse.org/kpopdle`
- `https://bunnyverse.org/anime`
- `https://bunnyverse.org/anime/series`

Facultatif, pour les messageries : le "Sharing Debugger" de Facebook, bouton "Scrape again", sur les mêmes adresses. Discord et X se
mettent à jour seuls.

## 4. Les délais

- L'icône dans Google : quelques jours à quelques semaines.
- Les miniatures : quelques semaines. Google choisit le recadrage. Le dessin se lit aussi bien en carré central qu'en image entière.

## Points ouverts

1. **Le job CI `og-assets`.** Il compare les icônes et les images statiques octet par octet avec un rendu frais. Il tourne sur Ubuntu,
   après chaque push sur main et la nuit, pas sur la PR. Les fichiers ont été générés sur Mac. Si `sharp` encode différemment sous Linux,
   ce job passera au rouge sur main. Ça ne bloque pas le déploiement Vercel. La correction serait de comparer les pixels décodés, avec
   une petite marge, au lieu des octets.
2. **Les couvertures de quiz et les logos de séries sur les pages d'OtakuQuiz.** Ils restent affichés sur la page du quiz et dans les
   listes, mais plus dans les images de partage. La spec ne ferme que les images de partage. Tu as aussi décidé le 2026-11-22 de
   remontrer les couvertures. Le créateur coche "J'ai le droit d'utiliser cette image" avant de publier. Aucune série d'OtakuQuiz n'a
   de logo dans les données de départ. À décider plus tard si tu veux les fermer aussi.
3. **La taille du texte.** Le tableau de BRAND-OG.md 2.3 (78 ou 60 px pour un titre de quiz, 100 px pour un nom de série) contredit la
   règle du carré central de 560 px pour les textes longs. La règle du carré a gagné. Un titre trop long baisse de taille et passe sur
   trois lignes au plus, calculées sur la vraie largeur des lettres de la police. Il reste ainsi dans le recadrage de Google. Les planches
   validées gardent leur taille et leurs lignes exactes.
4. **GamersQuiz.** L'accent violet #6D28D9 suit la règle de couleur calculée. Les trois accents des planches (indigo, sarcelle, citron)
   sont reproduits tels quels, mais le violet n'a pas encore été validé par toi.
5. **L'image d'un résultat partagé** (adresse avec `r`). Elle dessine les quatre derniers essais du joueur en rangées de cases. Les
   planches ne montrent pas ce cas : c'est une lecture du tableau 2.3.
6. **La fidélité au pixel.** Elle va de 0,7 à 2,0 % de pixels différents selon la famille, sous le seuil de 3 %. L'écart vient du
   lissage du texte : satori place certaines lignes à 1 ou 2 px de Chromium. Les comparaisons sont dans `docs/o1/reports/BRAND-OG/pixel/`.
7. **Le poids des PNG statiques.** De 123 à 348 Ko, à cause des dégradés. C'est correct pour une image de partage. Dis-le si tu veux
   des fichiers plus légers.
