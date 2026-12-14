# Listes tierces de la modération automatique

## LDNOOBW

- **Source :** "List of Dirty, Naughty, Obscene, and Otherwise Bad Words", https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words.
- **Auteur et titulaire des droits :** Shutterstock, Inc. (copyright 2012-2020, README du commit récupéré).
- **Version :** commit 5faf2ba42d7b1c0977169ec3611df25a3c08eb13, récupéré par ORCH le 14/12/2026 (fichiers en, fr, es, pt et ko ; il n'y a pas de fichier id).
- **Licence :** Creative Commons Attribution 4.0 International (fichier LICENSE de ce commit ; attribution : "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" par Shutterstock, Inc.), https://creativecommons.org/licenses/by/4.0/.
- **Modifications :**
  - import en catégorie abuse, action flag, en mode observation ;
  - retrait des mots que v12 a écartés exprès, de la liste d'autorisation des fans, des noms d'entités, et des termes déjà présents (v12 ou listes AUTOMOD-1).
- **Fichier :** apps/quiz/src/lib/community/filters/lists/ldnoobw.json (611 lignes ; le champ `_source` répète cette attribution).
- **Usage :** la liste ne passe en block qu'après relecture humaine. À chaque mise à jour, ne relire que le diff.
