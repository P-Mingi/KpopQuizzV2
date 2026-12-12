# BUNNYVERSE-CONTENT-1 : rapport (lane CONTENT, branche o1/bv-content)

## 1. Les critères et leurs adresses
- https://support.google.com/adsense/answer/9061852 : assez de contenu utile, contenu unique, bonne navigation et bonne expérience.
- https://support.google.com/adsense/answer/10015918 (Contenu et expérience utilisateur) : contenu original qui donne une raison de revenir, pas de pages vides ou presque vides, pas de doublons ni de pied de page très long répété, menus et liens qui marchent, contenu groupé par thème, pas de promesse fausse, pas de page hors sujet.
- https://support.google.com/adsense/answer/9335564 (inventory value) : pas de publicité sur un écran sans contenu éditeur, à contenu pauvre, en construction, ou qui sert seulement à naviguer.
- https://support.google.com/adsense/answer/81904 : la page n'a pas pu être lue en détail ici (elle ne donne que des généralités). Les pages 7299563 (politiques) ne donnent pas le détail du statut "low value content".
Les critères de la lane en plus : texte en phrases dans le HTML serveur, contenu principal sans compte, About, Contact et Privacy joignables depuis chaque page, pas de lien mort, pas de redirection inutile.

## 2. Audit (`docs/o1/evidence/cards/bv-content/audit-before.csv`)
107 pages lues (GET, 1 par seconde, 395 requêtes au total, moins de 400). Sitemap du hub : 20 adresses ; sitemap /anime : 419 (304 quiz). Les 28 quiz échantillonnés ont 392 à 814 mots ; About, Contact et Privacy sont liés depuis toutes les pages 200 ; un seul lien en erreur : /auth/passport/out (400, c'est une action de sortie, pas une page).

| Adresse | Constat | Changement | Mots avant | Index |
|---|---|---|---|---|
| / (hub) | 756 mots, déjà une réponse "What is" et les règles | aucun | 756 | index |
| /kpopdle, /otakudle (+ /fr) | 795 / 2000 mots, règles et FAQ présentes mais dans des volets fermés (choix du propriétaire, 2026-11-25) | aucun, voir section 3 | 795 / 2000 | index |
| /kpopcards, /odds, /help | 716 / 722 / 775 mots, déjà : réponse, règles, FAQ, chiffres venant des constantes | aucun (composant cards non touché) | 716 | index |
| /daily, /fr/daily | 245 / 233 mots, ni règles ni mode d'emploi visibles | règles de chaque jeu en texte visible (how1 et how2 de lib/dle/copy.ts, anglais et français) | 245 | index |
| /contact (hub) | 58 mots | liste de ce qu'on peut écrire, ajoutée | 58 | index |
| /anime/contact | 34 mots | idem | 34 | index |
| /anime (accueil) | 582 mots, une réponse en pied de page, pas de règles | bloc "comment jouer, bouclier anti-spoiler, créer un quiz" (home-how.tsx, points lus dans lib/quiz/scoring.ts) | 582 | index |
| /anime/series, /anime/trivia | 274 mots chacune, liste de liens avec une phrase | un paragraphe d'introduction vrai chacune | 274 | index |
| /anime/new, /trending, /most-liked | 81, 96, 16 mots : titres de quiz seulement, la dernière quasi vide | noindex, follow (raison écrite dans chaque fichier), jamais dans un sitemap | 81 / 96 / 16 | noindex |
| /anime/search, /create, /community, /login, /kpopcards/collection | déjà noindex | aucun | n/a | noindex |
| /legal, /dmca (hub et anime) | 139 à 285 mots, mentions légales et DMCA | aucun (pages juridiques, courtes par nature) | 139 / 285 | index |
| /anime/opening-of-the-day | redirige (307) vers /series, robots index | non traité, voir section 3 | 0 | ? |
| /anime/daily, /anime/profile, /passport | redirections (307) voulues | aucun | 0 | noindex ou absent du sitemap |
| /burrow, /directory, /fr, /anime/credits, /anime/blindtest, /anime/name-all | 404 réels, jamais liés (aucun lien en erreur trouvé) | aucun | 0 | n/a |
Les mots après changement ne sont pas mesurables hors ligne (la base est injoignable) : les tests prouvent le texte, les captures montrent la mise en page. Le compte réel après déploiement est à relire avec la même méthode.

## 3. Ce qui reste, et pourquoi
- Volets fermés (`<details>`) sur /kpopdle et /otakudle (comment jouer, FAQ, tableau du pool) : le texte est dans le HTML serveur mais un relecteur qui regarde la page ne le voit pas sans clic. Je n'ai pas touché au choix du propriétaire du 2026-11-25 ("closed by default"). Décision à prendre : ouvrir au moins "How to play" (une seule ligne : attribut `open` dans `components/hub/dle/dle-game-page.tsx`).
- /anime/opening-of-the-day répond 307 vers /series avec robots index : une redirection inutile. Pas modifiée (la route est derrière un drapeau de registre). À vérifier avec l'équipe.
- Page d'accueil du hub : je n'ai rien ajouté, elle dit déjà ce qu'est le site et comment marchent les jeux.
- KpopCards : non modifié, le texte existe déjà dans components/cards (réponse, 4 questions, aide, cotes).
- Captures : /kpopdle et /daily répondent 500 hors ligne (lecture stricte de la base), donc pas de capture ; accueil du hub, KpopCards et accueil anime sont prises (après ; avant seulement pour l'accueil anime). L'avant du hub et de KpopCards est identique (fichiers non modifiés). L'avant de /contact n'a pas pu être capturé (rechargement à chaud du serveur de dev non fiable) ; ses mots avant sont ceux de l'audit.
- Gates : voir le message de remise ; la suite complète a été arrêtée à la demande du coordinateur (verrou rendu) et reste à relancer.
- Pas de configuration ESLint dans le dépôt (eslint ne peut pas tourner) ; tsc est propre.

## 4. Demande d'un nouveau contrôle (clics du propriétaire)
Je n'ai pas pu lire la procédure exacte dans l'aide de Google (les pages lues ne la donnent pas). Ce que l'on sait : une fois le site corrigé et déployé, se connecter à AdSense, ouvrir Sites, ouvrir bunnyverse.org et demander un nouvel examen quand le bouton est proposé. Google décide seul : rien ne garantit le statut "Prêt".
