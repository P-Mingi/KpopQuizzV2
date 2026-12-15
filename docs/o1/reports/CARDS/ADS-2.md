# CARDS ADS-2 (pub latérale de kpopquiz dans les régions à consentement)

Branche `o1/ads-2`. Jamais poussée. Aucun build ni Playwright lancé (disque plein, consigne ORCH).

Note du 15 décembre : la règle du refus a changé depuis ce rapport (propriétaire, 14 décembre, G4) : drapeau allumé, un refus donne une pub limitée de Google, non personnalisée, et le hub suit la même règle. Les builds et le Playwright ont été faits depuis. Voir `docs/o1/reports/ORCH/G4-ADS.md`.

## 1. Ce qui est fait

- **G4-1** (d2e2e0e): la route `/api/ads/side-eligibility` lit `NET_QUIZ_SIDE_AD_CONSENT_REGIONS` (défaut off). À 1 ou `true`, les régions à consentement et le pays inconnu ne sont plus exclus. Flag off: réponse inchangée pour tous les pays.
- **G4-2** (968de2f): dans une région à consentement, le rail réclame sa requête, passe en non personnalisé, met les requêtes pub en pause, charge le code AdSense (qui porte le message de Google, aucun script à nous), attend la réponse TCF, mémorise la visite puis reprend. Personnalisé seulement avec consentement aux finalités 1, 3 et 4. Test unitaire `quiz-side-rail-consent.test.ts` et spec Playwright `side-ad-consent.ads.ts` (non lancée).
- **G4-3** (37aa88c): une seule ligne de R6 change dans `ads-rules.test.ts` (le rail lit `__tcfapi` lui-même, R5 lui interdit d'importer `ads-client.tsx`). Avant: `toEqual(['components/cards-bridge/ads-client.tsx'])`. Après: `toEqual(['components/ads/quiz-side-rail.tsx', 'components/cards-bridge/ads-client.tsx'])`. Les assertions "aucun vendeur" et "aucun fundingchoicesmessages" sont intactes.
- **G4-4**: `flags-env.md` ligne 86, `docs/ads/SIDE-AD-TEST.md`, `docs/ads/OWNER-ADS.md` (lignes 87 et 163) mis à jour.

## 2. Âge

`sideAdKnownMinor()` renvoie `false`, comme `playerKnownMinor()` du hub: le site ne tient aucun âge. Aucun code d'âge ajouté.

## 3. À faire par ORCH

- `docs/o1/LAUNCH-RUNBOOK.md` lignes 82 et 271 : faites par ORCH le 14/12 (renommage en `NET_QUIZ_SIDE_AD_CONSENT_REGIONS`, et la ligne 82 dit maintenant que la variable existe dans ADS-2, eteinte par defaut, a poser une fois le message "Reglementations europeennes" d AdSense actif pour kpopquiz.org).
- Build puis Playwright (`side-ad-consent.ads.ts`, port 3471, flag off puis on): non faits.

## 4. Preuves

Voir le message de fin de lot (codes de sortie de vitest et tsc).
