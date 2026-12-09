# METADUPES-HUB-1 : le contrôle des métadonnées lit les sous-sitemaps du hub comme des sitemaps

Demande du propriétaire du 9 décembre 2026, point 3. Branche locale `o1/metadupes1`, depuis main `cee6ce8`. Lot K1, rapport par ORCH.

## Recommandation

Applique toi-même le patch du contrôle (une commande, section 3), puis dis-moi « patch METADUPES appliqué ». Je repasse les portes, je pousse et j'ouvre la PR `[deploy: none]`.

## 1. Le problème

- `check:metadata-dupes` lit toutes les entrées `<loc>` de `/sitemap.xml` comme des pages.
- Sur bunnyverse.org, `/sitemap.xml` est un index : il liste `/sitemap-hub.xml` (20 adresses) et `/anime/sitemap.xml` (416 adresses).
- Le contrôle chargeait donc ces deux fichiers XML comme des pages, ne trouvait aucune description et échouait sans avoir regardé une seule page du hub.
- kpopquiz.org sert un `urlset` simple (892 chemins), le contrôle y fonctionnait.

## 2. La correction

- **Nouveau module `apps/quiz/src/lib/seo/sitemap-paths.ts` (`sitemapLocs`) :**
  - un `urlset` donne ses entrées, avec la même expression qu'avant, sans rien charger ;
  - un index charge chaque sitemap enfant sur le même serveur, par son chemin, et donne les pages de ces enfants, jamais les fichiers enfants eux-mêmes.
- **Ce qui n'est pas suivi ou ne répond pas :**
  - un enfant qui ne répond pas 200 est listé comme ignoré, avec sa raison, comme une page qui ne répond pas 200 : jamais en silence ;
  - un index dans un index n'est pas suivi (le protocole sitemap l'interdit) ;
  - un enfant listé deux fois n'est lu qu'une fois.
- **Le contrôle lui-même :** il appelle ce module à la place de sa ligne de lecture et affiche les enfants lus. Tout le reste est inchangé : l'échec sur zéro adresse, les doublons de titre et de description, les descriptions vides.
- **Tests :** `sitemap-paths.test.ts`, 5 tests.
  - Un `urlset` donne exactement les chemins de l'ancienne expression et ne charge rien.
  - L'index du hub donne les pages de ses deux enfants.
  - Un enfant en 503 ou sans réponse est listé avec sa raison, et les autres sont lus.
  - Un index imbriqué n'est pas suivi, et un doublon n'est lu qu'une fois.

## 3. Pourquoi tu dois appliquer le patch toi-même

- Le crochet du projet (`.claude/hooks/guard.py`, loi du cliquet) interdit à un agent de modifier `apps/quiz/scripts/check-*.mts`.
- La dernière modification d'un contrôle (`99cb50b`, check-docs-secrets) a été faite par toi.
- Je ne contourne pas ce crochet par une commande shell. Le patch est prêt et s'applique proprement sur main `cee6ce8`.

La commande, dans le dossier de la branche :

```bash
cd /Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1-photodata1 && git apply docs/o1/reports/K1/METADUPES-HUB-1.patch
```

Le patch change deux endroits du contrôle :
- une note dans l'en-tête et l'import du module ;
- la ligne qui lisait les `<loc>`, remplacée par l'appel à `sitemapLocs` et l'affichage des sitemaps enfants.

## 4. Preuves

- **kpopquiz.org, sans charger une page :** sur le `/sitemap.xml` de production, l'ancienne expression et le module donnent les mêmes 892 chemins, dans le même ordre, sans aucun sitemap enfant chargé. Rien ne change sur kpopquiz.org.
- **bunnyverse.org, contrôle patché lancé depuis une copie hors du dépôt, contre la production (`METADUPE_BASE_URL=https://bunnyverse.org`, concurrence 3) :**
  - l'index est lu comme un index : `/sitemap-hub.xml` 20 adresses, `/anime/sitemap.xml` 416 adresses ;
  - 436 pages vérifiées : titres uniques, descriptions uniques, aucune description vide. Le contrôle passe (rc 0) ;
  - le journal est dans `/Users/louis/kpq-o1/evidence/metadupes-hub-1/hub-prod.log`.
- **tsc --noEmit :** propre.
- **Suite complète :** 755 fichiers sur 755, 12 802 tests passés, 2 ignorés (le nouveau fichier compris).

## 5. Étiquette de déploiement

`[deploy: none]` : un script de contrôle, un module et son test, aucun fichier servi par un site.
