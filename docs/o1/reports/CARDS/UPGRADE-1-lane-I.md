# CARDS-UPGRADE-1, lane I : intégration de la lane E dans les écrans de la lane D

Branche `cards-upgrade-1-i`, coupée de d4b25d8. Commits locaux, rien de poussé.

## 1. Ce qui a été fait

1. L'étagère des quiz (`<TypesQuizShelf />`) est montée dans `BinderView` (`binder-view.tsx`), uniquement quand `useUpgrade().newTypes` est vrai et sur la page collection entière (`only === null`), juste sous le classeur et sa bannière, avant le pied de page. Flag éteint : aucune différence.
2. Les composants de la lane D lisent `variantView(card)` :
   - poche du classeur : puce `chip-var` avec le libellé de la variante dans le pied de poche (`PocketFoot`, nouveau prop `variant`), libellé aussi dans l'aria-label ;
   - une carte à variante manquante dont `hideWhenMissing` est vrai n'a plus de poche (filtre sur `scoped`, via le nouvel helper `hiddenInBinder` de `ui-model-ext.ts`) ;
   - page d'une carte (`card-detail.tsx`) : étiquette de variante, ligne `detailLine(card)` sous le sous-titre (rien si elle est nulle), crédit photo retiré (page et dos) quand `noCredit` est vrai.
   Une carte sans variante passe par les mêmes branches qu'avant : `variantView` rend null.
3. CSS : `styles/cards/cards-new-types.css`. Règles de la puce, de l'étiquette et de la ligne. Correction de l'étagère, écrite par la lane E pour un fond sombre : sur la page collection (fond clair) le titre et le texte étaient clairs sur clair (axe : color-contrast serious, 4 noeuds). Elle suit maintenant les jetons du site (`--txt1`, `--surface`).
4. Test `components/cards/variant-ui.test.ts` (14 tests).

## 2. Pourquoi cet écran

Ni le contrat (sections 5 à 9) ni la spec E ne nomment d'écran pour l'étagère. Repli demandé : la page collection, sous le classeur. C'est là qu'un joueur regarde ses cartes, et l'étagère ajoute des cartes à ce classeur.

## 3. Gates (chiffres exacts)

- `tsc --noEmit -p .` : propre.
- Vitest du groupe (components/cards, lib/cards, lib/kpopcards, contract.test.ts), premier passage sur l'arbre avant les retouches CSS : 148 fichiers, 147 verts, 2115 tests verts sur 2118 (2 ignorés), 1 échec : `catalog-sql.test.ts` (liste de fichiers SQL sans 141, fichier de la lane A, requête 4 de la lane E, pas de ma lane). Second passage après les retouches CSS : identique (147 fichiers verts sur 148, 2115 tests sur 2118, même seul échec).
- `variant-ui` 14, `upgrade-flags-off` 6, `card-face-ext` 4, `collector-ui` 23 : verts ensemble (47 tests). `upgrade-flags-off` non touché, jamais de `-u`.
- Grep tirets longs, demi-cadratins et points de suspension sur le diff : vide.
- Playwright : 22 contrôles sur 22 passés (390 et 1280). axe : aucune violation serious ou critical, sur l'étagère (live) et sur les pieds de poche (page statique).

## 4. Captures (`docs/proofs/CARDS-UPGRADE-1-I/`)

`shelf-390.png`, `shelf-1280.png` : page collection live, serveur de dev fixture sur le port 3335 (`?kcstate=example&kcflags=types`), la route de l'étagère est répondue par Playwright avec des quiz inventés. `binder-variant-390.png`, `binder-variant-1280.png` : le vrai `BinderView` rendu en page statique avec des cartes inventées (une anniversaire, une fait, une quiz manquante donc cachée). Raison : le catalogue fixture n'a aucune carte à variante, et `ui-fixture.ts` n'est pas dans mon périmètre. `results.json`. Scripts : `apps/quiz/e2e/o1/CARDS/upgrade-1/lane-I/` (`lane-i-shots.mjs`, `render-proof.src.txt`). Serveur arrêté, `.next` supprimé. Chromium headless shell 1255 déjà installé (la 1243 est absente).

## 5. Tests modifiés volontairement

Aucun. (La lane E avait déjà modifié `card-face-ext.test.ts`.)

## 6. Requêtes à ORCH

- Les captures sous `docs/proofs/CARDS-UPGRADE-1-I/` sont laissées non commitées si la garde l'impose (voir commits).
- Option : une carte à variante dans `ui-fixture.ts` (lane D) permettrait une capture live du classeur avec variante.

## 7. Points ouverts

- Le masquage retire la poche du classeur, mais les compteurs de section (`s.ns`) comptent encore la carte manquante : une section peut afficher "4/16" sans que les 16 soient visibles. À trancher avec le propriétaire (les cartes à variante ne sont pas en pack).
- La page d'une seule carte du groupe (`/collection/[group]`) ne monte pas l'étagère.
- Sur la capture 390 le classeur est en double page (le mode une page est piloté par JS, absent du rendu statique) : la puce y est tronquée par une ellipse.
