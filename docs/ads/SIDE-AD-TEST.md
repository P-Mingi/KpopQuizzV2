# Test de la pub latérale de kpopquiz.org : lire les résultats

Lot ADS-READY-1, 7 décembre 2026. Ce document dit où lire le test, comment calculer les taux et comment décider. Les seuils de décision sont des **défauts** : c'est le propriétaire qui décide.

## Ce que mesure le test

Sur ordinateur, hors régions à consentement (sauf si `NET_QUIZ_SIDE_AD_CONSENT_REGIONS=1` : le rail attend alors la réponse TCF de Google avant toute demande de pub, puis la demande part quelle que soit la réponse, non personnalisée sans consentement, pub limitée de Google après un refus), au 2e quiz distinct d'une visite, le visiteur est tiré au sort une seule fois : bras `ad` (une pub 300 x 600 à droite du quiz, bloc `kpopquiz-side-rail`) ou bras `control` (rien). La part du bras `ad` est `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE` (50 par défaut). La question : la pub fait-elle moins jouer les visiteurs, et combien rapporte-t-elle ?

## Où lire dans Vercel

Projet `kpopquiz`, onglet Analytics, **Events**, évènement **`side_ad_test`**. Deux propriétés à utiliser comme filtres : `arm` (`ad` ou `control`) et `step`. Une troisième, `region` (`other` ou `consent`), vaut `other` tant que la phase 2 n'est pas fusionnée et allumée. Aucun slug, identifiant ni pseudo n'est envoyé.

Les valeurs de `step` :

| step | Quand |
|---|---|
| `assigned` | le 2e quiz commence, le bras est tiré |
| `ad_shown` | pub remplie et visible à 50 % au moins pendant une seconde (bras `ad`) |
| `ad_unfilled` | Google n'a rien rempli (bras `ad`) |
| `ad_blocked` | le script de pub a refusé de se charger, par exemple un bloqueur (bras `ad`) |
| `q2_done` | le 2e quiz est terminé |
| `q3_start` | un 3e quiz distinct commence |
| `q5_start` | un 5e quiz distinct commence |

## Les taux, par bras

Relève, pour chaque bras (filtre `arm`), le nombre d'évènements de chaque `step` sur la période, puis :

- `q2_done / assigned` : la part qui finit le quiz où la pub est apparue.
- `q3_start / assigned` : la part qui enchaîne sur un 3e quiz. **C'est la mesure principale.**
- `q5_start / assigned` : la part qui va jusqu'au 5e quiz.

Dans le bras `ad`, regarde aussi `ad_shown`, `ad_unfilled` et `ad_blocked` par rapport à `assigned` : cela dit combien de visiteurs ont réellement vu une pub (indicatif, un visiteur peut partir avant). Une part élevée de `ad_blocked` ou `ad_unfilled` dilue l'effet que tu mesures. Le blocage de l'outil de mesure lui-même par un bloqueur touche les deux bras de la même façon.

## Le revenu, dans AdSense

Rapports, par **bloc d'annonces**, ligne `kpopquiz-side-rail` : revenus estimés, impressions, RPM, clics, sur les mêmes dates. Comme les annonces automatiques et l'optimisation automatique sont coupées, ce bloc est la seule source de revenu de kpopquiz.org dans le test. Les revenus du jour sont estimés et se confirment plus tard : lis les 14 jours en laissant 2 à 3 jours de recul. Ne clique jamais sur ces pubs toi-même.

## La règle de décision par défaut

À lire au plus tôt 14 jours après la date de début notée à l'étape 5 de `OWNER-ADS.md`.

1. **Taille.** Au moins 14 jours ET au moins 300 `assigned` par bras. Sinon, prolonger, jusqu'à 28 jours au plus.
2. **Garder la pub** si, dans le bras `ad`, `q3_start / assigned` atteint au moins **95 %** de celui du bras `control` ET `q2_done / assigned` au moins **97 %** de celui du bras `control`.
3. **Arrêter** si `q3_start / assigned` du bras `ad` tombe **sous 90 %** de celui du bras `control`.
4. **Entre les deux** (de 90 % à 95 % pour `q3_start`, ou `q2_done` sous 97 %) : prolonger de 14 jours, puis relire.

Ces seuils sont des défauts, pas des vérités : le propriétaire décide, en regardant aussi le revenu AdSense. Une pub qui coûte 5 % de 3e quiz mais rapporte peu ou rien n'est pas forcément à garder.

## L'échantillon attendu est petit : seuls les gros effets se verront

Cette partie est une **estimation**, pas une mesure. Les chiffres viennent de l'analyse Search Console `Claude outputs/seo2/A1-DROP-AND-GSC.md` (export du 27 novembre 2026, du 26 août au 25 novembre 2026, trois mois, web) : section 5.7 (appareils et pays) et section 2.2 (clics par jour). Le dépôt n'a pas d'autre chiffre de trafic.

Ce que disent ces chiffres :

- Clics par appareil (section 5.7) : ordinateur 7 376, mobile 7 391, tablette 901, soit 15 668 au total. La part ordinateur est donc de **47 %**.
- Pays à consentement (section 5.7, seuls les 11 premiers pays sont listés) : Royaume-Uni 851, Allemagne 720, France 569, soit 2 140 clics, **13,7 %** du total. Les autres pays européens (Pays-Bas, Espagne, Italie, Pologne...) ne sont pas listés, donc la part hors régions à consentement est **au plus 86 %**.
- Ordinateur et hors régions à consentement : 47 % x 86 % = **au plus 41 % des clics** (en supposant, faute de mieux, la même répartition d'appareils dans tous les pays).
- Clics par jour (section 2.2) : 226 avant la mise à jour de Google (3 au 9 novembre), 492 au plateau (16 au 23 novembre), 360 les 24 et 25 novembre. On prend 360.

Ce que le dépôt ne donne pas, et que cette estimation suppose donc (hypothèses, à remplacer par les vrais chiffres dès que Vercel en donne) :

- `w` : la part des ordinateurs dont la fenêtre fait au moins 1440 px de large (le palier du rail, mesuré : la colonne du quiz fait 664 px, le rail se place à 48 px à sa droite). Hypothèse : 60 %, non mesurée.
- `s` : la part des visites qui commencent un 2e quiz distinct. Hypothèse : 20 %.
- Le trafic hors Google (accès direct, Reddit, autres) s'ajoute et n'est pas dans ces chiffres : l'estimation peut être trop basse.

Calcul : 360 clics par jour x 41 % x 0,6 x 0,2 = environ 18 `assigned` par jour, soit environ 9 par bras et par jour avec 50 % de part. **14 jours donnent environ 125 par bras, 28 jours environ 250 : le seuil de 300 par bras ne serait pas atteint en 28 jours.** Le vrai chiffre se lit dès le 3e jour : compte les `assigned` par bras dans Vercel et refais la règle de trois.

Ce que cela permet de voir (estimation statistique, avec un taux `q3_start / assigned` supposé à 50 % pour le calcul) : avec 125 par bras, l'écart entre les deux bras n'est fiable qu'à plus ou moins 12 points (environ 25 % en relatif) ; avec 300 par bras, plus ou moins 8 points (environ 16 % en relatif). **Une baisse de 5 % de `q3_start`, le seuil "garder", est donc invisible dans le bruit : seule une baisse de l'ordre de 15 à 25 % ou plus se verra.** Lis les chiffres avec cette marge : un résultat à 94 % ou 96 % ne dit rien de solide, et seul un résultat nettement sous 90 % est un vrai signal.

## Limites connues

- Deux onglets ouverts en même temps peuvent encore se croiser sur la note `kq_visit` (entre sa lecture et son écriture). Le code relit la note juste avant d'écrire et garde un bras déjà tiré, donc le cas est rare ; il ajoute un peu de bruit aux chiffres, et dans ce cas rare deux onglets peuvent chacun montrer la pub une fois.
- Le compteur du 2e quiz ignore les modes reprise, quotidien et défi, et le lecteur de quiz ancien (UX v1 éteint).

## Les données stockées

Le navigateur du visiteur garde une petite note `kq_visit` (stockage local) pour ne montrer la pub qu'une fois par visite ; elle n'est écrite que pour un visiteur éligible, et la visite finit après 30 minutes sans nouveau quiz commencé. La page privacy de kpopquiz.org le dit en une phrase (section Advertising).
