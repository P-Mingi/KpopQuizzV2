# INSTA-FONTS-1 : les vraies polices des visuels Instagram

Décision du propriétaire 9.1 du 2026-12-09. Branche `o1/instafonts1`, issue de `insta-1` (100afa5, PR #265 non fusionnée).

## Ce qui change

- Cinq fichiers WOFF de @fontsource 5.3.1 (sous-ensemble latin) dans `apps/quiz/public/fonts/og/` : Caveat 600 et 700, Gaegu 700, Fraunces 500 et 600. Licences `Caveat-OFL.txt`, `Gaegu-OFL.txt`, `Fraunces-OFL.txt` à côté.
- `render/fonts.ts` : ces cinq couples pointent sur leur propre fichier (format woff). Plus de DM Sans ni de Gelasio. Unbounded et Inter inchangés.
- `HAND_SCALE` passe de 0.78 à 1 (`templates/shared.tsx`) : le facteur compensait la largeur de DM Sans. Le comparateur lit la même valeur.
- `templates/dle.tsx` : interlignes explicites (1,25 pour Gaegu, 1,26 pour Caveat) là où la planche laisse l'interligne normal. Avec les vraies polices, Chrome et Satori ne calculent pas le même interligne normal, et la carte Kpopdle dérivait de 5 à 8 px (5,87 % de pixels différents, seuil 2 %).
- `render/kerning-data.ts` régénéré par `scripts/insta/render-kerning.mts`.
- Test ajouté : `render/fonts.test.ts` (chaque couple lit son fichier, le fichier existe, c'est un WOFF, la licence OFL est à côté, le moteur charge les mêmes octets). Aucun test existant ne fixait les polices de remplacement : aucun changé.
- Texte de `captures.mts` et de `OWNER-INSTA.md` mis à jour.

## Portes

tsc propre ; vitest insta : 20 fichiers, 306 tests ; suite complète : 779 fichiers, 13340 tests passés, 2 ignorés ; build kpop rc 0 ; comparateur : 10 sur 10 passent (dle-hints 1,48 %, le plus haut, bloc le pire 14,96 %) ; captures : 0 violation axe, 6 vues du panneau, 10 comparaisons. Seuils du comparateur inchangés (2 % de pixels, 20 % par bloc de 120 px).

## Captures

\`/Users/louis/kpq-o1/evidence/insta-fonts-1/\` : \`index.html\`, \`results.json\`, une paire planche / gabarit par gabarit, \`panel/\`, \`axe.json\`.

## Points ouverts

- Les polices n'ont que le latin. Les noms de scène sont romanisés dans les échantillons, mais aucune garde ne refuse un nom en hangeul : il tomberait sur la police de repli. Pas de sous-ensemble ajouté.
- Unbounded 600 et 800 et Inter 500 et 600 restent des substituts (non demandé).
