# G4, pubs de kpopquiz en Europe (ORCH, 15 decembre)

Branche `o1/ads-2`, partie de origin/main 87f1c30, code a 0b69ab6. Rien de pousse, aucun drapeau pose, aucun SQL.

**Ce qui change, seulement avec `NET_QUIZ_SIDE_AD_CONSENT_REGIONS=1` (eteint par defaut).**
- Le test de la pub laterale s'ouvre a l'EEE, au Royaume-Uni, a la Suisse et aux pays inconnus (`lib/ads/quiz-side-ad.ts:128`). Le reste du test ne change pas : ordinateur, 2e quiz, 50 %.
- Les requetes restent en pause jusqu'a la reponse du message de Google (`components/ads/quiz-side-rail.tsx:134`). Ensuite la pub part toujours : personnalisee seulement avec les finalites 1, 3 et 4 et sans mineur connu ; apres un refus, non personnalisee, et Google sert une pub limitee (`lib/cards/ads.ts:216`, `:229`). Rien n'est stocke sans la finalite 1 (`lib/cards/ads.ts:207`).
- Le hub suit la meme regle, derriere le meme drapeau (`lib/cards/ads.ts:172`, `lib/cards/ads-server.ts:32`).
- Les deux pages /privacy passent de "If you refuse, no ad is requested" a une phrase sur les pubs limitees (`lib/privacy/kpop-ads-privacy.ts:16`, `copy/hub/h1.ts:248`).

**Preuves [Verifie].**
- tsc : 0 erreur. Tests touches : 2046 verts.
- Suite complete (Node 22, UTC, CI) : 856 fichiers. Les 25 echecs du premier passage sont des tests SQL des cartes, lances pendant la fenetre ou les fichiers SQL refusent de tourner (23 h 50 a 0 h 30 UTC). Relances a 0 h 31 UTC : 24 verts. Le dernier, `admin-stats-sql` "counts every figure", echoue aussi sur la base 87f1c30 a la meme heure : c'est l'echec de nuit connu. A relancer de jour.
- 6 builds kpop et hub (drapeau eteint, allume, base) : code 0, check:trace OK, aucun "whole project was traced".
- Playwright sur le build kpop :
  - `side-ad-consent` : 6 sur 6 drapeau eteint, 8 sur 8 drapeau allume. Un refus en GB donne une requete non personnalisee et rien de stocke.
  - `side-ad` : 16 sur 17. Le cas restant demande deux builds servis en meme temps et n'a pas ete lance.
- Parite drapeaux eteints, base contre tete, avec un temoin base contre base :
  - /privacy kpop et hub : HTML identique.
  - Hub : meme texte sur les 5 pages.
  - Kpop : meme texte sur 6 pages sur 7. L'accueil change de quiz du jour : la base de test date ses quiz a son demarrage [Suppose], et G4 ne touche pas l'accueil.
- Drapeau allume sur le hub : la nouvelle phrase est servie, et une visite FR porte `limitedAds: true`.

**Limite [Verifie].** En Europe, avant la reponse de Google, la visite n'existe que dans la memoire de l'onglet (`lib/ads/quiz-side-ad-client.ts:87`). Le 2e quiz compte s'il est ouvert par un lien du site ("Next quiz"), pas apres un rechargement. L'Europe verra donc la pub moins souvent qu'ailleurs.

**Pour toi.**
- Push : `git push -u origin o1/ads-2`
- Titre de PR : `Ads 2: kpopquiz and hub ads in consent regions, limited ads on refusal, behind NET_QUIZ_SIDE_AD_CONSENT_REGIONS [deploy: kpop, hub]`
- SQL nouveaux : aucun.
- Apres la fusion, pose `NET_QUIZ_SIDE_AD_CONSENT_REGIONS=1` sur `kpopquiz` et `fandomverse` AVANT leur redeploiement, car la phrase de /privacy est figee au build. Pose-la aussi sur `otakuquiz`.
- Le test lateral demande toujours `NET_QUIZ_SIDE_AD=1` et ses drapeaux publics (`docs/ads/OWNER-ADS.md`).
