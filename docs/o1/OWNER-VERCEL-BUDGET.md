# VERCEL-BUDGET : moins de builds Vercel (décision du propriétaire, 7 décembre 2026)

Ce changement réduit les builds Vercel, dont le crédit partait trop vite. Il ne change rien sur les sites.

## Ce qui change
1. **Plus aucune preview automatique sur les branches.** `apps/quiz/vercel.json` : `git.deploymentEnabled` vaut `{"**": false, "main": true}`. Seul `main` construit quand on pousse. `preview/**` ne construit plus.
2. **Les changements sans effet sur les sites ne construisent pas.** Le script `apps/quiz/scripts/vercel-ignore-build.sh` saute le build quand tout ce qui a changé depuis le dernier déploiement est dans :
   - `docs/` (sauf `docs/data/`, lu par le site) ou `Claude outputs/` ;
   - des fichiers `.md` ou `.sql` ;
   - des tests (`*.test.*`, `*.spec.*`, `__tests__/`, `__snapshots__/`, les baselines `__o1_*__`, `apps/quiz/e2e/`) ;
   - `.github/` ou `.claude/`.
3. **Une étiquette dans le titre de la PR choisit les projets qui construisent.**
   - `[deploy: kpop]` : seul kpopquiz construit.
   - `[deploy: anime]` : seul otakuquiz construit.
   - `[deploy: hub]` : seul fandomverse construit.
   - Plusieurs à la fois, séparés par des virgules : `[deploy: anime, hub]`.
   - `[deploy: games]` servira pour gamersquiz quand le projet existera.
   - `[deploy: none]` : aucun projet ne construit (décision du 8 décembre 2026), pour un changement sans effet sur les sites, comme VERCEL-BUDGET lui-même. Écrit à côté d'un nom de projet (`[deploy: none, kpop]`), `none` est ignoré et seuls les projets nommés construisent.
   - Sans étiquette, ce sont les règles de fichiers du point 2 qui décident (et tout code modifié construit les trois projets).
   - Une étiquette qui ne nomme aucun projet connu compte comme absente.

## Comment ça marche à la fusion
- Le script lit le message du commit de `main` (`VERCEL_GIT_COMMIT_MESSAGE`).
- Avec « Squash and merge », la première ligne du message est le titre de la PR : l'étiquette y est.
- Avec « Create a merge commit », ne compte pas dessus : le 22/12, #280 et #281 ont été fusionnés ainsi et le message ne contenait que « Merge pull request #28x from ... », sans le titre. Sans étiquette, les règles de fichiers ont décidé et les 3 projets ont construit en même temps (environ 167 erreurs 5xx).

### Squash merge obligatoire (à faire par le propriétaire)
Vercel ne donne pas le titre de la PR au script (`VERCEL_GIT_PULL_REQUEST_ID` est vide pour un push sur `main`, et l'API GitHub sans jeton est limitée à 60 requêtes par heure et par IP). La vraie correction est donc côté GitHub :
1. GitHub, dépôt, Settings, General, section **Pull Requests**.
2. Décoche **Allow merge commits** et **Allow rebase merging**. Laisse cochée **Allow squash merging**.
3. Dans Allow squash merging, choisis **Default to pull request title** comme message de commit (ou « title and description »).
4. Mets l'étiquette dans le titre de la PR avant de fusionner. Le script écrit « merge commit without a usable [deploy: ...] tag » dans le log si un merge commit passe quand même.
- Mets donc l'étiquette dans le titre de la PR **avant** de fusionner. ORCH l'écrit dans chaque titre qu'il ouvre, et chaque rapport dit quels projets doivent construire.

## Faire une preview quand il en faut une
Les branches ne construisent plus seules. Pour voir une branche avant de fusionner, crée une fois un Deploy Hook par projet :
1. Vercel, le projet (kpopquiz, otakuquiz ou fandomverse), Settings, Git, **Deploy Hooks**.
2. Nom : `preview` ; branche : celle à prévisualiser (tu peux la changer plus tard en créant un autre hook).
3. Create Hook, puis copie l'URL. **Ne la colle jamais dans le dépôt ni dans un message** : c'est un secret, garde-la dans ton gestionnaire de mots de passe.
4. Pour lancer la preview : `curl -X POST "<l'URL du hook>"`. Un seul build, sur ce seul projet.
5. Au premier essai, vérifie dans Vercel qu'un build est bien parti pour cette branche (la règle `deploymentEnabled` vise les pushes ; un hook doit passer outre).

## Retour arrière
- Remettre `"preview/**": true` dans `apps/quiz/vercel.json` rend les previews automatiques des branches `preview/...`.
- Retirer une étiquette du titre d'une PR avant la fusion rend la main aux règles de fichiers.
