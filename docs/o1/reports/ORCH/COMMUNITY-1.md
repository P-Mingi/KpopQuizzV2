# COMMUNITY-1 : rapport de reprise (13 décembre 2026)

Branche `o1/cm`. Tâche 2 de GO-12DEC : fusion de main, portes relancées, questions ouvertes réglées selon mes recommandations.
Le détail du lot (40 écrans, SQL, clics) reste dans `docs/community/OWNER-COMMUNITY.md` et le tableau S
`docs/o1/reports/ORCH/COMMUNITY-1-S-table.md`.

## 1. Ce qui a été fait

- `origin/main` (5b5dfc7, HOTFIX-1 compris) fusionné par un commit de fusion, sans rebase. Conflits résolus.
- Les portes relancées sur le code fusionné (section 2).
- Le conflit entre C06 et le fichier des corrections de quiz réglé (section 3, point 1).
- Le guide du propriétaire dit maintenant : C06 d'abord, et les GIF restent éteints (non à KLIPY).

## 2. Les portes

| Contrôle | Résultat |
|---|---|
| Types (tsc) | propre |
| Suite complète, sans l'enveloppe hors ligne | 933 fichiers, 16 771 tests réussis, 4 sautés, 0 échec |
| `check:routes`, `check:docs-secrets` | réussis |
| Builds | kpop drapeaux éteints, kpop drapeaux allumés, kpop avec `NET_COMMUNITY_INDEXING=1`, anime, hub : les 5 réussis, aucun avertissement "whole project was traced" |
| Tests SQL sur PGlite (communauté et corrections) | 16 fichiers, 314 tests réussis |
| Parité de kpopquiz.org, drapeaux éteints, 60 pages, hors ligne | rien de visible ne change (détail ci-dessous) |

La parité dit "différent" sur 28 pages, et c'est exactement ce que la PR annonçait :
- 20 pages : seule la feuille de style change. Elle contient les classes des composants de la communauté, qu'aucune page ne
  montre tant que les drapeaux sont éteints.
- 7 pages du blind test : une balise de préchargement de script en moins.
- 1 page en erreur hors ligne des deux côtés (500 et 500) : seul le numéro aléatoire de l'erreur change.
- Les 32 autres pages sont identiques (22 répondent 500 des deux côtés, faute de données hors ligne).

Pas relancé, et pourquoi :
- Les tests navigateur avec des comptes de fans et les tests SQL sur o1-scratch : ils écrivent dans une base, et la règle
  dit "aucune écriture en base par un agent". Leurs résultats d'avant la fusion restent dans la PR.
- `check:indexability`, `check:metadata-dupes`, `check:orphans` et `check:sitemap-hygiene` sur les données de production :
  il faut le fichier secret de parité, qu'un agent ne lit pas. À relancer après le déploiement.

## 3. Les questions ouvertes : mes recommandations, appliquées

1. **C06 et `quiz-corrections-schema.sql` (#140).** Les deux réécrivent la même contrainte et la même fonction, et celui qui
   passait en second refusait. C06 passe en premier : c'est le fichier testé deux fois sur o1-scratch. L'ancien fichier
   des corrections ne bouge pas (il n'a pas de propriétaire dans le run). À sa place, colle
   `docs/pending-migrations/community/QC-quiz-corrections-schema.sql` : même table, même type, même règle. Il accepte la base
   avant C06 comme après et garde ce qu'il trouve. Son retour arrière rend la fonction au caractère près et défait aussi
   l'ancien fichier. Prouvé sur PGlite avec les empreintes de production : les deux ordres, un second passage refusé,
   l'ancien fichier refusé après C06, le retour arrière de C06 refusé tant que les corrections sont là.
2. **LC02 juste après LC01**, avant d'ouvrir le premier espace : gardé. Le badge "Founding member" n'est donné qu'au
   moment où le fan rejoint, jamais après coup.
3. **Annulation d'un événement (S33) : plus tard**, dans un lot à part. Il faut un nouveau type de notification, donc une
   nouvelle réécriture de la même contrainte : le fichier QC montre maintenant comment l'écrire sans bloquer l'autre.
4. **KLIPY : non** (ta décision du 12 décembre 2026). Les GIF restent éteints. Les étapes K-G1 à K-G7 sont marquées en
   attente dans le guide. Ne pose ni `NET_COMMUNITY_GIFS` ni `NET_COMMUNITY_GIF_PROVIDER`.
5. **404 au lieu de 410 pour un post supprimé, 308 au lieu de 301 pour les anciennes adresses : accepté.** Google traite
   308 comme 301. Une page en 404 sort de l'index presque aussi vite qu'en 410. Et presque tous les posts sont en noindex.
6. **Couvertures photo (S09, S11) : couvertures générées seulement au lancement.** Aucune donnée ne relie encore un post à
   une photo sous licence.
7. **Carte de profil : le lien du passeport seulement avec une bio : accepté.**
8. **Écarts du tableau S : aucun ne bloque la PR.** Aucun ne touche une règle, une donnée ou la sécurité.
9. **Contraste du logo du hub (#D13A6E) : hors du lot.** C'est la barre du hub, déjà ainsi sur main. À régler dans un
   petit lot à part, après la session du contraste en cours.
10. **Budgets mesurés : acceptés.** Le chat pèse 71,5 Ko sur 80. La file de modération répond en 37 ms à 300 signalements
    ouverts, pour 20 visés : au lancement, la file sera bien plus petite. À revoir au-delà de 100 signalements ouverts.

## 4. Le déploiement

- Tout arrive éteint : fusionné tel quel, aucune page des trois sites ne change pour un visiteur ou un robot.
- Ordre : CARDS-DESIGN-2 d'abord. `o1/cm` ne touche que deux fichiers de documentation que la branche des cartes touche
  aussi (`docs/o1/contracts/LANES.md`, `docs/o1/contracts/flags-env.md`). Une fois les cartes fusionnées, je fusionne main
  dans `o1/cm`, et je te donne la commande de push au SHA final.
- **Aucun SQL avec cette fusion** (décision du 13 décembre 2026, audit `docs/challenge/2026-12-13/community-1/audit.md`) :
  C01 à C07 attendent les lots CM-1b puis AUTOMOD-1, et aucun drapeau `NET_COMMUNITY*` n'est allumé. Sans SQL ni
  drapeau, le code est fermé : les routes répondent 404 et les crons "disabled".
- Étiquette du titre : `[deploy: kpop, anime, hub]`. Le code va sur les trois sites, mais rien ne change sans les drapeaux.
- Fusion par "Create a merge commit".

## 5. Pour toi, dans l'ordre

1. Après la fusion des cartes : pousser `o1/cm` (je te donne la commande).
2. Fusion de la PR ("Create a merge commit"), sans SQL et sans drapeau.
3. Après CM-1b et AUTOMOD-1 seulement : K-02 puis K-03 (sauvegarde, puis C01 à C07 dans l'ordre, depuis les liens
   bruts de leur PR, jamais entre 23:50 et 00:30 UTC), puis les corrections de quiz si tu les veux
   (`community/QC-quiz-corrections-schema.sql` après C06, jamais l'ancien fichier), puis les étapes S6 du guide.
