# HOTFIX-1 : la panne ERR_REQUIRE_ESM du 11 décembre (PR #267)

## Cause

`apps/quiz/src/lib/insta/render/brand.ts` (lot INSTA-1) lisait ses images par `readFileSync(ART[id])`. Le bundler ne peut pas résoudre ce chemin, donc il a embarqué tout le projet dans 10 entrées serveur (les pages `/admin/insta`, ses deux routes de fichiers, et `cron/insta-publish`) : 4 148 fichiers du projet chacune, dont `apps/quiz/package.json`, qui contient `"type": "module"`.

Next écrit ses pages en CommonJS et protège `.next` avec un `package.json` `{"type":"commonjs"}`, mais ce fichier n'est dans aucune trace de page. Avant #267, aucun `package.json` du projet n'arrivait dans une fonction : Node prenait CommonJS par défaut. Avec #267, Node lisait `"type": "module"` et refusait chaque page de la même fonction. Les pages normales ne tracent pas ce fichier elles-mêmes : elles sont tombées parce que Vercel regroupe plusieurs pages dans une fonction (déduit des traces et du message d'erreur, pas observé sur Vercel).

## Les hypothèses

| Hypothèse | Verdict |
|---|---|
| 1. `.next/package.json` n'arrive plus | Il n'arrivait déjà pas avec #266. Ce qui change : `apps/quiz/package.json` arrive |
| 2. Une page émise en ESM | Non, les pages sont en CommonJS |
| 3. Un fichier lu par INSTA-1 change le traçage | Oui, c'est la cause |
| 4. Le cache de build Vercel | Non, la cause se voit en local, build à froid |

## Preuves (build local, drapeaux de production)

| Version | Entrées qui tracent `apps/quiz/package.json` | Garde |
|---|---|---|
| cee6ce8 (#266, en ligne) | 0 sur 557 | passe |
| f66e895 (#267, la panne) | 10 sur 590 | échoue |
| o1/hotfix-1, kpop, hub et anime | 0 sur 590, sur les trois sites | passe |

- Le message de production est reproduit avec Node 22 et 26 : la même page se charge sans `apps/quiz/package.json`, et donne `ERR_REQUIRE_ESM` avec lui.
- Les 10 entrées tracent maintenant 13 fichiers du projet : les 8 polices et les 5 images du rendu Instagram, rien d'autre.

## Le correctif

- `brand.ts` : une constante et une lecture par image. Le rendu ne change pas.
- Le garde : `npm run check:trace` (`scripts/trace-guard.mts`), lancé par `npm run build` après `next build`, donc aussi sur Vercel. Une trace fautive fait échouer le build avant toute mise en ligne. Il ne s'appelle pas `check-*.mts` parce que le hook du dépôt bloque l'écriture de ces fichiers.
- `next build` affichait déjà l'avertissement « the whole project was traced unintentionally » sur RELEASE-1. Il était dans mes logs de build, sur les trois sites, et je ne l'ai pas relevé. Maintenant le garde fait échouer le build.

## Portes

tsc : 0 erreur. Suite complète : fichiers 839 passed (839) ; tests 14226 passed | 4 skipped (14230). check:docs-secrets passe. Builds kpop, hub et anime : passent, garde compris.

## À vérifier sur l'URL du build, avant de promouvoir

- kpopquiz : `/`, `/quizzes`, `/create`, `/bts-quiz`, `/community`
- hub : `/`, `/kpopcards`, `/kpopdle`
- otakuquiz : `/anime`
- Dans le log de build de chaque projet : la ligne `trace-guard: OK`.
