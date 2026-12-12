# RELEASE-1 : tes clics, dans l'ordre

Une branche (`o1/release-1`), une PR, une fusion, un build par projet. Rien ne part sans ton mot.

## 1. « GO PUSH RELEASE »

Tu l'écris dans le chat. ORCH pousse `o1/release-1` et ouvre la PR « RELEASE-1 [deploy: kpop, anime, hub] », sans la fusionner. Si un contrôle de la PR est rouge, ORCH le corrige en local et te le dit.

## 2. Le SQL « avant GO DEPLOY »

1. Supabase, Database, Backups : une sauvegarde de moins de 24 heures. Sinon, lance-en une et attends la fin.
2. SQL Editor, un fichier à la fois, dans cet ordre : 127, 131, 132, 133, 134, 135, 136, 137, 138, 142. Les liens raw et les lignes Verify sont dans `docs/o1/reports/RELEASE-1.md`, section « Le SQL ».
3. Après chaque fichier : lis la notice (« applied » ou « already applied »), puis colle ses lignes Verify une par une. Une valeur différente de `expect` : arrête-toi et dis-le.
4. Jamais entre 23:50 et 00:30 UTC.
5. Écris « SQL avant ok » : l'intégrateur vérifie.

## 3. Vercel, avant GO DEPLOY

1. Projet `kpopquiz`, Production : `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT` = le numéro du bloc `kpopquiz-side-rail`.
2. Projet `kpopquiz`, Production : `NET_UGC_FLOOR=1`, seulement si tu valides la liste des 63 quiz (`~/kpq-o1/notes/seo2/floor-list-rule-a.txt`, les 20 plus joués sont dans le rapport). Effet : les quiz de fans de moins de 5 questions passent en noindex,follow et sortent du sitemap. Ils restent jouables et liés. Le nombre suit la base : 63 aujourd'hui. Attention, le premier de la liste a 4 441 parties. Sans ton oui, ne la pose pas.
3. La redirection de `www.kpopquiz.org` vers `kpopquiz.org` en 308.

Pas de Redeploy ici : la fusion construit les trois projets.

## 4. « GO DEPLOY »

Tu l'écris dans le chat. ORCH fusionne la PR par un commit de fusion dont le message garde le titre et l'étiquette (jamais depuis l'application mobile de GitHub). Puis ORCH vérifie qu'il y a exactement un build Production par projet (`kpopquiz`, `otakuquiz`, `fandomverse`), tous READY.

## 5. Après le déploiement

1. Le SQL « après » : 141 seulement, et pas maintenant. Il vient à l'étape 9 de `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md`, après tes captures de la lane E et ton choix de face.
2. Supabase, Storage, bucket `cards` (après 142) : la suppression à la main des 117 fichiers, les photos de la règle des mineurs en premier (`docs/o1/reports/CARDS/PHOTO-DATA-1.md`, section 5). Et les 16 fichiers 2x de la section 3, s'ils sont encore là.
3. ORCH fait les contrôles de production en lecture seule et renvoie IndexNow pour les 47 adresses du hub, puis t'envoie un court rapport.

## 6. Le test de la pub latérale

1. Avec un VPN vers les États-Unis, sur un écran de 1440 px ou plus : la pub de test apparaît au 2e quiz, et pas en dessous de 1440 px.
2. Projet `kpopquiz` : retire `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST` et `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE`.
3. Un seul Redeploy du projet `kpopquiz`.
