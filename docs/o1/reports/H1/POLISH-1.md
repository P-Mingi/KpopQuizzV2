# POLISH-1 : contraste du « verse » et étiquette du sélecteur de sites (décision 9.7 du 9 décembre 2026)

Branche `o1/polish1`, depuis main `f2ed3bf`. Commits `ce1a2c1` et `b34c490` (agent H1), rapport (ORCH).

## Contraste (axe, règle color-contrast)

Mesuré sur l'accueil du hub, à 390 et 1280 px, en clair et en sombre : d'abord sur le serveur de dev hors ligne, puis sur le build de production.

| Nœud | Avant (texte / fond / ratio) | Après |
|---|---|---|
| `.ux-sw-btn > span > .hub-h2-brand-tail`, clair | #D13A6E / #FAF8F5 / 4,36 (17 px gras) | #BE2C5E / 5,34 |
| idem, sombre | #D13A6E / #141312 / 4,01 | #DA5F89 / 5,28 |
| `#game-kpopdle > .hub-h2-tail`, sombre, 390 px | #D13A6E / #1C1B19 / 3,72 (18 px gras) | #FF9DBC (encre sombre du site) / 8,85 |
| `#game-otakudle > .hub-h2-tail`, sombre, 390 px | #C2410C / #1C1B19 / 3,32 | #FDBA74 / 10,21 |

- **Résultat :** 0 nœud sérieux ou critique color-contrast dans les quatre combinaisons, en dev comme sur le build de production.
- **Ce qui ne change pas :** les wordmarks de la barre et du pied (20 px gras, donc du grand texte) gardent ton rose. `HUB_WORDMARK_TAIL` (image OG, icônes) est inchangé.
- **Le mécanisme :** un nouveau jeton `--hub-brand-tail-sm`, de la même teinte, servi par la règle `button .hub-h2-brand-tail`. Le sélecteur ne peut pas citer `.ux-sw-btn` : `contract.test.ts` interdit cette classe partagée dans les feuilles du hub.
- **Hors du périmètre de départ :** les deux nœuds `.hub-h2-tail` (titres des jeux sous 620 px en sombre) ne sont pas le wordmark. Ils sont corrigés quand même, pour atteindre 0 nœud sur l'accueil du hub.

## Étiquette du menu

`.ux-sw-lab` passe de 11 px à 12,5 px. Le reste de la règle est identique.

## Tests changés sous ta décision 9.7

Rien n'est affaibli ni supprimé.
- **`lib/site/hub/wordmark.test.ts` :** le pin « une seule règle `.hub-h2-brand-tail` » fixe maintenant les deux règles exactes. Il vérifie aussi :
  - les valeurs des jetons ;
  - le contraste calculé, au moins 4,5 sur page, surface, surface-2 et raised, dans les deux thèmes ;
  - la teinte ;
  - les règles sombres sous 620 px.
- **`lib/site-switch/site-switch.test.ts` :** `font-size:11px` devient `font-size:12.5px`.
- **Nouveau `components/site-switch/site-switch.test.ts` :** au moins 12,5 px, et le reste de la règle inchangé.

## Étiquette de déploiement

`[deploy: kpop, anime, hub]`.
- Le CSS inline du sélecteur (`.ux-sw-lab`) est servi par les trois sites : la règle à 11 px est visible aujourd'hui dans le HTML de production de kpopquiz.org, de bunnyverse.org et de bunnyverse.org/anime.
- `h2.css` ne touche que le hub.

## Portes

- **tsc --noEmit :** propre.
- **Suite complète sur la tête `b34c490` (relancée par ORCH) :** 754 fichiers sur 754, 12 797 tests passés, 2 ignorés.
- **Builds de production via le verrou de build :** hub, kpop et anime, rc 0, avec `check:routes`, `check:verse-tokens` et `check:env`.
- **`check:metadata-dupes` sur le build hub :** échoue sur `/sitemap-hub.xml` et `/anime/sitemap.xml`. Le check vise kpopquiz.org (adresse codée en dur) et lit les sitemaps enfants de l'index du hub comme des pages. ORCH a lancé le même check sur la production de bunnyverse.org (main `f2ed3bf`) : même échec, mêmes deux adresses. Il existait avant ce lot, sans lien avec le CSS.
- **check:indexability, orphans, sitemap-hygiene :** non applicables au hub, kpopquiz.org y est codé en dur.
- **Parité kpopquiz.org, `f2ed3bf` contre `b34c490` :**
  - 52 pages sur 60 identiques, feuilles de style comprises ;
  - les 8 autres ne diffèrent que par la renumérotation des lignes RSC (46 lignes, aucun nœud HTML, aucune feuille de style) : le bruit connu du harnais ;
  - la liste de parité ne rend pas le sélecteur (drapeaux éteints) : elle ne peut pas montrer le changement d'étiquette, que les captures montrent.

## Preuves

`/Users/louis/kpq-o1/evidence/polish-1/` :
- captures avant et après du wordmark, en haut et en pied, à 390 et 1280, en clair et en sombre ;
- menu ouvert sur le hub et sur kpop ;
- le dossier `parity/` ;
- les journaux de build et de suite.
