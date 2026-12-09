# INSTA-1, rapport d'intégration

Branche `insta-1`, worktree `lane-insta`. Poussée par ORCH avec l'autorisation du propriétaire (portes vertes) ; le propriétaire fusionne.

## 1. Ce que chaque voie a apporté

- Voie A : données, SQL (`001-insta-core`, `002-idol-birth-facts`), import et choix des anniversaires.
- Voie B : le moteur de visuels (satori et resvg), les gabarits, les contrôles de droits (`compose/photo.ts`, `assertCleanPayload`).
- Voie C : le panneau `/admin/insta` (calendrier, fiche, réglages, idées), la composition des posts.
- Voie D : le client Meta, la publication, le planificateur du dimanche, les statistiques, les alertes.

## 2. Ce que j'ai intégré et décidé

1. Un seul chemin média. L'approbation dessine les images une fois, les range dans le seau privé `insta-media` avec leur SHA-256 (`publish/store-media.ts`). Le publieur ne dessine plus rien : il vérifie l'empreinte de chaque fichier et ne signe que des fichiers rangés (`publish/run.ts`, fonction `stage`). Fichier absent : alerte `media_missing`. Empreinte différente : alerte `media_hash_mismatch`. Chaque refus est compté, et le post échoue au 3e. Le kit zip utilise les mêmes fichiers (`compose/kit.ts`, route `p/[id]/zip`).
2. Le moteur est branché dans `publish/wire.ts` (`slideRenderer`). Les contrôles de droits sont chaînés avec `allOf(builtInRightsGate, storedAssetGate, laneBGate, birthdayGate)`. Aucun faux rendu.
3. Modifier un post approuvé le renvoie en `draft` et efface l'approbation et les médias (I3 5.2). Le brief disait "à approuver", I3 dit brouillon : j'ai gardé I3.
4. Légende : l'approbation refuse une légende vide pour les posts hors Story. Le panneau permet d'écrire légende et hashtags. Message : "La légende est vide".
5. Champs : `KpopdlePayload.idolIsMinor` (le planificateur écrit `false`, un Kpopdle mineur ou d'âge inconnu n'est jamais approuvable). Explicatifs : 4 diapos éditables (titre, texte, astuce, exemple) en plus des cellules. Une carrousel d'une seule diapo devient `single` (Meta refuse un carrousel de 1).
6. Story anniversaire : la carte 1080x1350 est centrée sur 1080x1920 (`compose/story-frame.ts`).
7. Quiz : le planificateur ne garde que les questions à 4 choix, car la carte en dessine 4. Cela réduit le stock : je ne l'ai pas mesuré sur les vraies données.
8. Barrière de site : `insta-publish`, `insta-schedule`, `insta-insights` appellent `cronForSite(['kpop'])` (réponse 200 `{ skipped: true }` ailleurs), un test par route.
9. Anniversaires : seul le gabarit `bday-2` est dessiné (réglages et formulaire le refusent pour les autres). Tests : variantes photo et texte, jour et mois seulement, adultes seulement, jamais de défunt, aucune ligne "controverse" ou "à vérifier", aucune clé de date de naissance. Les données de test sont inventées.
10. Test de bout en bout hors ligne (`publish/e2e-dry-run.test.ts`) : planificateur, brouillon, légende, approbation (7 diapos rangées avec empreintes), essai à blanc sans envoi, publication sur le faux Meta, puis "publié". Deux crons en même temps publient une seule fois. Second test : fichier modifié ou absent refusé, modification renvoyée en brouillon.
11. Test épinglé suivi (loi du cliquet) : `run.test.ts` attendait `carousel_size` seul. L'erreur est maintenant enveloppée en `media_invalid: carousel_size`, j'ai donc mis `toContain`. Le comportement demandé a changé, le contrôle reste aussi strict.

Commits : `5fe11c9` (chemin média, droits, charges, barrière de site), `f40c15d` (anniversaires bday-2), puis le commit des captures, du guide et de ce rapport.

## 3. Portes

| Porte | Résultat |
|---|---|
| `tsc --noEmit -p .` | propre |
| vitest complet (verrou, sans enveloppe offline) | 778 fichiers passés sur 778, 13327 tests passés, 2 ignorés (13329), rc 0, 439 s |
| check-route-allowlist | réussi, 567 routes de page |
| check-docs-secrets | réussi |
| check-verse-tokens | réussi |
| build kpop (UX v1 et v12) | rc 0, environ 180 s puis 240 s (deux passages, le second pour copier le CSS) |
| build anime | rc 0, 107 s |
| build hub | rc 1 après 38 s : voir section 6 |
| recherche tiret long, tiret demi-cadratin, points de suspension, emoji | voir section 7 |

## 4. Captures

Dossier : `Claude outputs/insta-captures/` (hors dépôt). Fichiers : `index.html`, `axe.json`, `panel/*.png`, `templates/*.png`, et une paire par gabarit (planche du prototype, gabarit, différence).

- Panneau : calendrier, fiche (légende et téléversement), bandeau (pause, jeton à renouveler, jeton en danger), à 390 et 1280 px, mouvement réduit, depuis `file://` avec le CSS construit de l'app kpop. Aucun contournement de l'accès admin, la garde n'est pas touchée. Script : `apps/quiz/scripts/insta/captures.mts`.
- axe (graves et critiques) : 0 violation sur les 6 vues. Rien à corriger.
- Gabarits contre planche (seuil 2 % de pixels différents) : 10 sur 10 passent. Écarts : quiz-cover-pink 0,55 %, violet 0,56 %, teal 0,69 %, quiz-question 0,99 %, dle-hints 0,88 %, news-cover 0,86 %, explainer-cover 1,15 %, explainer-slide 1,62 %, birthday 0,40 %, debate-story 0,70 %.
- Variantes sans planche : anniversaire photo (photo inventée), anniversaire texte, anniversaire en Story. Aucune date de naissance n'apparaît.

## 5. Gestes du propriétaire

Tout est dans `docs/insta/OWNER-INSTA.md` : compte, app Meta, jeton, variables Vercel, les deux SQL avec leurs lignes `-- Verify:`, essai à blanc, premier post, mode api, arrêt d'urgence. Aucun agent ne touche à Meta, Instagram, Vercel ou la base.

## 6. Points ouverts

- Build hub : le premier essai de la voie avait échoué sur le téléchargement de la police Google "Big Shoulders" (panne réseau, fichier hors lot). Relancé par ORCH sur 63233d3 : rc 0.
- Polices OFL réelles (Caveat, Gaegu, Fraunces d'origine) absentes hors ligne : des polices du dépôt les remplacent (DM Sans, Unbounded 700, Gelasio). Les écarts aux planches restent sous le seuil.
- La revue d'application Meta (App Review) n'est pas vérifiée. Le premier post en mode api donne la réponse. Repli : le kit.
- Stock de quiz réduit par le filtre à 4 choix, non mesuré.
- `docs/insta/` : `!docs/insta/` ajouté au `.gitignore` par ORCH (107d5a8).
- Comptes du verrou admin : faits par ORCH (320d00a, les trois routes du panneau sous `api/admin`).

## 7. Contrôle de ponctuation

Recherche faite sur toutes les lignes ajoutées depuis eeb7b5f (tiret long, demi-cadratin, points de suspension, emoji) : aucune trouvaille.

## 8. Corrections de la relecture

Bloquant
- B1 : un post modifié après la mise en place du conteneur Meta publiait l'ancien contenu. Corrigé : `editPost` (`lib/insta/store.ts`), `unscheduleAction`, l'étape d'approbation (`approveAt`) et la branche "échec" de `placePost` (`app/(site)/admin/insta/actions.ts`) remettent `ig_container_id` à null, `ig_child_ids` à vide, `attempts` à 0, `next_attempt_at` et `last_error` à null. Tests : `publish/run.test.ts` (mise en place, modification, nouvelle approbation, le créneau publie un NOUVEAU conteneur avec la nouvelle légende) et `actions.test.ts` (retrait du créneau). Je n'ai pas ajouté le lien conteneur et empreinte des médias : il demande une colonne de plus dans le SQL 001. À décider par l'ORCH. La remise à zéro à chaque changement ferme le cas.

À corriger
- S1 : `limitInputPixels: 40_000_000` dans `app/api/admin/insta/upload/route.ts` et `compose/photo.ts`. Test : un PNG plat de 7000x7000 est refusé (`compose.test.ts`). La route répond "Image illisible" (415).
- S2 : un statut Meta inconnu (UNKNOWN) garde le conteneur, compte une tentative et réessaie (3 tentatives au plus). Seuls ERROR et EXPIRED effacent le conteneur. Test : une Story n'est jamais mise en place deux fois.
- S3 : `insta-ideas` et `insta-birthdays` répondent `{ ok: true, skipped: 'not_production' }` hors production. Un test par route (les tests existants posent `VERCEL_ENV=production`).
- S4 : la cellule "MV teaser" passe maintenant à la ligne comme sur la planche (suppression de `nowrap`, marge droite de 6 px dans la cellule), "Track list" reste sur une ligne. Le comparateur a un second seuil : aucun bloc de 120 px au-dessus de 20 % de pixels différents (pires blocs mesurés : 5 à 15 %). Documenté dans `render-compare.mts` et dans `index.html`. Le surlignage sous "schedule" est à la même place que sur la planche : l'écart rouge vient du dessin des lettres. Le décalage de "7 December" (environ 8 px) n'est pas corrigé.
- S5 : `CaptionEditor.tsx` écrit les marques interdites en échappements Unicode. La recherche des tirets longs et demi-cadratins dans `apps/quiz/src` ne trouve rien.
- S6 : les diapos `quiz-answers` et `dle-story` sont dans `insta-captures/templates/` et listées dans `index.html`.
- S7 : les polices sont les mêmes des deux côtés de la comparaison (substituts). Les captures prouvent la mise en page, pas le dessin de Caveat, Gaegu et Fraunces. Décision du propriétaire écrite dans `OWNER-INSTA.md` : accepter les substituts, ou poser les fichiers OFL dans `apps/quiz/public/fonts/og/`, les déclarer dans `render/fonts.ts` et régénérer `render/kerning-data.ts` avant le lancement. Rien n'a été téléchargé.

Détails
- `OWNER-INSTA.md` : `INSTA_AI_MODEL` listé, email de contact de l'app, chemin de l'invitation de testeur, note sur l'absence de bouton "Vérifier la connexion".
- Route d'envoi : un commentaire explique pourquoi un en-tête Origin absent est accepté.
- SQL 001 : une ligne `-- Verify:` de plus (aucune politique de `storage.objects` ne vise `insta-media`, attendu 0). Commentaire seulement, le comportement du fichier ne change pas.

## 9. Portes et actions d'ORCH

- Build hub (ORCH, 63233d3, hors ligne, par le verrou) : rc 0.
- Parité kpop (`scripts/o1/parity.sh ad3d16a 63233d3`, 60 URL) : 50 pages signalées, dont 44 seulement par le CSS. Ce lot ne touche aucun CSS, aucune config Tailwind, aucun layout et aucun fichier hors INSTA dans `apps/quiz/src` (sauf les tests du verrou admin et du contrat). Le CSS global gagne seulement les classes utilitaires du panneau (par exemple `.-mx-1`), qu'aucune page publique n'utilise : leur HTML est identique. Après normalisation du bruit connu (renumérotation RSC, heure relative), 54 pages sont identiques. Les 6 autres sont les pages /q/ à données vivantes (compteur de parties, grille "autres quiz"), le même écart que sur un arbre identique. Sitemap, robots et llms.txt identiques. Preuves : `~/kpq-o1/evidence/insta-1/` (`normalised.txt`, normaliseur `~/kpq-o1/evidence/rsc-norm.cjs`).
- check-indexability (parcours complet, 1241 URL) et check-metadata-dupes (1241 URL) : verts sur le build gardé de 63233d3. L'URL de plus qu'au matin vient des données (le sitemap est identique entre base et tête).
- Les commits après 63233d3 ne touchent que des fichiers INSTA (publication, envoi, crons INSTA, gabarit explicatif, panneau, docs) : la parité et les deux portes valent pour la tête.
- Mentions de co-auteur : trois commits de voie portaient "Sonnet 5.5" ; messages réécrits avant le push (`git filter-branch --msg-filter`), arbres identiques (vérifié par `git diff`), fusions conservées.
- Deux relecteurs indépendants (fidélité et règles ; sécurité et données) : un bloquant (B1) et sept points, tous corrigés en 294def2 sauf le décalage de 8 px du "7 December" de la carte anniversaire. La liaison du conteneur Meta à l'empreinte des médias (défense en plus de B1) demanderait une colonne de plus dans 001 : non faite, B1 est fermé par la remise à zéro du conteneur sur chaque chemin de modification.
- Liens raw des SQL figés sur 294def2 (`docs/insta/OWNER-INSTA.md`, rapport de la voie A).
