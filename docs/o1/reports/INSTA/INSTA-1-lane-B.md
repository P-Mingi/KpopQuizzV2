# INSTA-1, voie B (rendu)

Branche `insta-1-b` (parent `insta-1`). Aucun push, aucune connexion, aucune lecture de production.

## Ce qui est livré

Code sous `apps/quiz/src/lib/insta/` : `render/` (gabarits ImageResponse, gardes, JPEG, export Canva), `captions/` (légendes), `rights/` (garde des droits). Scripts sous `apps/quiz/scripts/insta/` (`render-compare.mts`, `render-kerning.mts`). Visuels propres sous `apps/quiz/public/insta/art/` (lapin et mascottes copiés du dossier prototype).

## Gabarits, planches, écart mesuré

Mesure : `render-compare.mts` rend la planche HTML (Playwright, taille native) et le gabarit avec le même échantillon inventé, puis compare les buffers bruts sharp. Seuil FIXE, imprimé à chaque exécution : un pixel diffère s'il n'a, dans un carré de 5 x 5 pixels (rayon 2) de l'autre image, aucun voisin à moins de 48/255 sur chaque canal (dans les deux sens) ; un cas passe à 2 % de pixels différents ou moins. Le rayon 2 absorbe seulement le crénelage des glyphes (Chromium contre resvg) ; une erreur de mise en page le dépasse.

| Gabarit | Planche | Taille | Écart |
|---|---|---|---|
| quiz-cover (rose) | quiz-1-bunnypop | 1080x1350 | 0,55 % |
| quiz-cover (violet) | quiz-1-bunnypop-v2 | 1080x1350 | 0,56 % |
| quiz-cover (teal) | quiz-1-bunnypop-v3 | 1080x1350 | 0,69 % |
| quiz-question | quiz-1b-bunnypop-q | 1080x1350 | 0,99 % |
| dle-hints | dle-2-hints | 1080x1350 | 0,88 % |
| news-cover | news-2-bunnypop | 1080x1350 | 0,86 % |
| explainer-cover | news-5-explainer | 1080x1350 | 1,15 % |
| explainer-slide | news-5b-explainer-slide | 1080x1350 | 1,62 % |
| birthday | bday-2-bunnypop | 1080x1350 | 0,40 % |
| debate-story | story-2-debate-poll | 1080x1920 | 0,70 % |
| quiz-answers | aucune planche Bunny Pop (contenu de quiz-3b restylé) | 1080x1350 | non comparé, à valider par le propriétaire dans la PR |
| dle-story (Story 1080x1920, même style que dle-hints) | aucune planche | 1080x1920 | non comparé |

Captures (panneaux planche | gabarit | différence, plus le gabarit seul) dans `Claude outputs/insta-1-captures/` : `<id>.png`, `<id>.template.png`, `results.json`, `quiz-answers.template.png`, `dle-story.template.png`, et les exports Canva `canva-newsCover.png`, `canva-explainerCover.png`, `canva-birthday.png`.

## Sorties

- PNG à la taille du gabarit ; JPEG via sharp (aplatissement blanc, sRGB, qualité 90, mozjpeg) ; PNG Canva où la fente image (news-cover, explainer-cover, birthday) est TRANSPARENTE (trou découpé, géométrie dans `render/slots.ts`, test alpha 0 dans le trou et 255 dehors).
- Chiffres : uniquement par argument (`Printed` : chaîne ou null) ; la ligne du pourcentage de joueurs disparaît quand l'aide ne donne rien.
- Kpopdle : indices permis seulement ; refus de toute clé de naissance ou de réponse du jour, à toute profondeur ; refus quand l'idole du jour est mineure ou d'âge inconnu (`idolIsMinor !== false`).
- Garde des droits (`rights/rights.ts`) : sources render, commons (licence sur liste, auteur requis pour CC BY et CC BY-SA, ligne de crédit, jamais de texte sur CC BY-SA), owner (attestation) ; refus des couvertures de quiz de créateur, logos de groupe, `public/idols`, bucket des photos d'idoles, liens. Codes `source_not_allowed`, `commons_unverified`, `owner_unattested`, `render_input_url`.
- Légendes (`captions/captions.ts`) : modèles quiz, Kpopdle, article, anniversaire (jour et mois seulement), débat ; `lintCaption` (2200 caractères, 5 hashtags, pas de @, ni tiret cadratin, demi-cadratin, points de suspension, émoji ; tout chiffre doit venir d'une aide).

## Polices utilisées (point ouvert)

Les planches utilisent Unbounded 600/800, Inter 500 à 800, Caveat, Gaegu, Fraunces ; seuls quelques fichiers sont dans le dépôt. Substitutions : Unbounded 600 et 800 par Unbounded 700 ; Inter 500 et 600 par Inter 700 ; Caveat et Gaegu par DM Sans 700 (réduction HAND_SCALE 0,78 pour garder les largeurs) ; Fraunces par Gelasio Bold. Le rendu final aura donc une écriture manuscrite plus sobre que les planches tant que les fichiers OFL réels ne sont pas déposés (la comparaison, elle, utilise les mêmes fichiers de remplacement des deux côtés : elle mesure la mise en page, pas la police). Satori ne fait pas de crénage GPOS : table de paires mesurée dans Chromium (`kerning-data.ts`, générée par `render-kerning.mts`).

## Points ouverts

1. Déposer les vraies polices (Caveat, Gaegu, Unbounded 600/800, Inter 500/600, Fraunces) puis régénérer `kerning-data.ts`.
2. Le domaine `bunnyverse.org/kpopdle` de la planche dle est conservé tel quel ; à confirmer.
3. Le cadre pointillé du sticker de sondage reste visible sur la Story débat (marque la place du sticker posé à la main).
4. La planche quiz-answers n'existe pas en Bunny Pop : à valider par le propriétaire.
5. `render/types.ts` à réconcilier avec `contract.ts` de la voie A (ORCH).
6. Le Chromium Playwright est pris dans `~/Library/Caches/ms-playwright/chromium_headless_shell-*` (le plus récent), surcharge `PLAYWRIGHT_CHROMIUM_PATH`. Pas de spec Playwright dans `e2e/o1/INSTA/render/` : la config vitest ne couvre que `src/**` ; les tests unitaires (rendu, tailles, refus, export Canva) sont dans `src/lib/insta/**`. La comparaison visuelle prend environ une minute et reste un script.
7. Deux échecs de la suite complète sans lien avec cette voie : `src/lib/dle/kpopdle-photos-script.test.ts` (nom du dossier du worktree) et `src/lib/site/contract.test.ts` (lane CARDS et flags-env.md).
