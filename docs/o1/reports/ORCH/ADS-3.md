# ADS-3 (ORCH, 15/12) : pub au 2e et au 3e quiz, tous formats

- Branche `o1/ads-3` depuis f5e8f05, commit dc04ec2. Aucun SQL. [Verifie] Bras ad : pub au 2e et au 3e quiz (`lib/ads/quiz-side-ad.ts:advanceVisit`), rien au 1er ni au 4e ; control jamais ; regles Europe G4 inchangees.
- Formats (`adFormat`) : >= 1440 rail 300x600 ; 1100-1439 rail 160x600 a 48 px ; < 1100 banniere 320x100 sous "Keep playing" sur l'ecran de fin seulement (`components/ads/quiz-inline-ad.tsx`), 120 px reserves, IntersectionObserver.
- `?adpreview=1` : eligible, bras ad, test ads (`data-adtest="on"`), aucun evenement, rien stocke. Evenements `side_ad_test` : + `format` et `quiz`.
- Preuves [Verifie] : tsc 0 ; suite complete 856/856 fichiers (Node 22, UTC, CI) ; build kpop code 0, check:trace OK ; Playwright apercu 390, 820, 1280, 1440 : 4/4 (position, pas de defilement horizontal, CLS 0 depuis l'arrivee possible de la pub, pas de pub pendant une question, rien au 1er ni au 4e) ; side-ad + consent 20/20, consent allume 8/8.
- Limite [Verifie] : a 1100-1113 px, le rail 160 ne tient pas avec ses marges et passe sous le quiz (regle du rail actuel). Sans le parametre, rien ne change hors du nouveau comportement du drapeau.
- Push : `git push -u origin o1/ads-3`
- Titre de PR : `Ads 3: ads on 2nd and 3rd quiz, all screen sizes [deploy: kpop]`
- Toi, dans AdSense : cree 2 blocs d'annonces display de taille fixe, 160 x 600 et 320 x 100, et note leurs numeros.
- Toi, dans Vercel (projet kpopquiz) : pose `NEXT_PUBLIC_QUIZ_RAIL160_SLOT` et `NEXT_PUBLIC_QUIZ_INLINE_SLOT`, puis redeploie (variables lues au build ; vides, le slot du rail actuel sert).
- Verifie ensuite sur le site : `/q/<un quiz>?adpreview=1`, puis joue 2 quiz par les liens du site.

## Correctif avant push (15/12)

- Commit 4d5a837 : en apercu, la vraie region est gardee (route lue une fois ; 'consent' si la lecture echoue) ; seuls l'eligibilite et le bras ad sont forces. En Europe, le message de Google s'affiche donc aussi en apercu.
- Preuves [Verifie] : tsc 0 ; tests touches 161/161 ; build kpop code 0, check:trace OK ; Playwright apercu 5/5 (390, 820, 1280, 1440 en US, et un cas GB : requete en pause jusqu'a la reponse du message, puis pub test non personnalisee apres un refus, rien de stocke, aucun evenement).
- Push et titre de PR inchanges.
