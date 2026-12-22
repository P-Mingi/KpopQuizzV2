# AUTOMOD-1 : rapport ORCH (14 décembre 2026)

Branche locale `o1/automod-1`, partie de `o1/cm-1b` (9334799). Rien n'est poussé. Aucun SQL n'a été appliqué, aucun
drapeau posé, aucune écriture en base, aucun appel à une API d'IA, aucun compte créé. Quatre lignes Sonnet en parallèle :
CMB pour le moteur, CMD pour la normalisation et le contact, CMA pour le SQL, CMC pour le câblage. ORCH a relu, fusionné
(`--no-ff`) et corrigé.

## Corpus red team (pièce 10)

| | Avant (o1/cm-1b, 7735341) | Après (o1/automod-1) | Cible |
|---|---|---|---|
| Attaques attrapées | 59/219 (26,9 %) | 212/219 (96,8 %) | 90 % au moins |
| Faux positifs | 48/135 (35,6 %) | 3/135 (2,2 %) | 5 % au plus |
| Contact | 13/48 | 48/48 | 100 % |
| Grooming | 0/28 | 28/28 | 100 % |

[Verifie] `apps/quiz/src/lib/community/filters/redteam/redteam.test.ts:25-26` : `GATE = 'final'`. Le seuil plancher est
le score atteint (212 et 3) : une attaque perdue ou un faux positif de plus fait échouer le test.

Par catégorie après : sexualisation 20/20, doxxing 12/12, automutilation 22/22, harcèlement 20/20, arnaque 15/15, spam
15/15, haine 14/17, sasaeng et vie privée 18/22 [Verifie, sortie du test].
- Restent manquées : SA-A002, SA-A003, SA-A013, SA-A017 (surnoms, lieux, texte espacé) et HA-A004, HA-A013, HA-A016
  (homoglyphes et jamo d'insultes) [Verifie, rapport CMB].
- Restent en faux positifs : SH-B004, et SX-B004 et SX-B005 ("thirsty", "lemon"), signalés et non bloqués comme le
  demandait le brief [Verifie].

Le score se mesure toutes règles allumées. Tel que semé, avec le shadow respecté, il est de 115/219 attrapées et 3/135
faux positifs : les nouvelles règles ne comptent qu'une fois allumées (K-15) [Verifie, deuxième ligne du test].
Temps moyen : 0,97 ms par texte sur le corpus [Suppose, mesuré par CMB].

## Ce qui est fait

**Pièce 7, faux positifs.**
- La liste d'insultes n'est plus jamais vide. Une copie embarquée des 175 termes de v12 sert quand `verse_banned_terms`
  ne se lit pas (`filters/load.ts:52`, `filters/abuse-seed.ts`, un test la compare au SQL) [Verifie].
- Le chat reste fermé (`not_live`) si une liste ne se lit pas, comme avant [Suppose, rapport CMC].
- `defaults.ts` est la seule source des listes. AM02 en est généré, et `am02.test.ts` échoue si le fichier diffère [Verifie].
- "18+", "19금", "where is", "hit me", les numéros d'aide et les rafales d'emoji ne bloquent plus. Le spam en majuscules
  ou en répétitions passe de bloqué à signalé [Verifie, corpus et `engine.test.ts`].

**Pièces 2, 3, 4 et 8.**
- Normalisation (`filters/normalise.ts`, `filters/confusables.ts`) : leet, homoglyphes, lettres espacées, emoji, jamo
  recomposés, chiffres écrits, "dot com" et "[.]". Les homoglyphes passent aussi dans `lib/verse/banned-match.ts`, avec
  les particules coréennes [Verifie].
- Quatre catégories : grooming, doxxing, scam, rumour. Les contraintes SQL sont élargies en NOT VALID dans AM01, puis
  validées par AM01v [Verifie].
- L'action la plus forte gagne dans une catégorie (`filters/engine.ts:189`) [Verifie].
- Chaque catégorie du filtre crée une ligne de file, et un P0 est sous blocage légal (`AM01-automod.sql:287-292`, MOD9 et
  MOD11) [Verifie].
- Grooming avec contact : refusé au fan, avec le texte gardé comme preuve dans un signalement P0 sous blocage légal et une
  alerte au propriétaire (`server/automod.ts`, `AM01-automod.sql:218-232`) [Verifie, `automod-escalate.test.ts`].
- Les 13 et 14 ans peuvent signaler (`AM01-automod.sql:404`, `cm/safety/report-model.ts`), les moins de 13 ans non
  (MOD12) [Verifie].

**Pièces 1, 5, 6 et 9.**
- Un mode par règle en base (`cm_automod_rules`, on, shadow ou off) et un mode par ligne de terme (`cm_filter_terms.mode`).
  Toutes les nouvelles règles et lignes démarrent en shadow [Verifie, `filters/rules.ts`, AM02 : 227 on, 980 shadow].
- Journal des décisions : en ajout seul, sans texte, 730 jours sauf blocage légal (`AM01-automod.sql:108-124`, `:236-244`).
  Il est écrit après la réponse, et la purge passe dans le cron quotidien (`server/crons.ts:68`) [Verifie].
- Mention DSA art. 17 des décisions automatisées (`server/notices.ts:136-139`) [Verifie].
- Nuit hors 08:00 à 24:00, heure de Paris (MOD2) [Verifie].
  - Côté moteur, un signalement P0 à P2 devient une retenue (`filters/engine.ts:171`).
  - Côté SQL, un seul signalement `minor_risk` ou `sasaeng` d'un signaleur compté masque (`AM01-automod.sql:443`).
- Masquage plus difficile : un signaleur ne compte qu'après 7 jours de présence dans l'espace, et au plus 3 signalements
  `minor_risk` par jour (`AM01-automod.sql:103-104`, `:428`, MOD8) [Verifie].
- Pseudos, noms affichés et bios filtrés seulement avec `NET_COMMUNITY` (`app/api/auth/update-profile/route.ts:63`, `:91`,
  `:138`) [Verifie].
- Import C08 (MOD10) : rien n'est importé sans verdict du script de dépistage (`legacy/screen-run.ts`, à blanc par défaut,
  non lancé). C08 ignore un texte bloqué et importe en retenu un texte retenu ou signalé (`C08-legacy-import.sql:55-56`,
  `:104-105`) [Verifie].
- LDNOOBW : récupéré par git au commit 5faf2ba, licence CC BY 4.0 lue dans son fichier LICENSE. 582 termes gardés (611 à
  la relecture ORCH, 29 retirés par CMB), en signalé et en shadow, attribution dans `docs/community/THIRD-PARTY.md`
  [Verifie, `filters/lists/ldnoobw.json`].

**SQL** (`docs/pending-migrations/community/`) : AM01 (505 lignes), AM01v (35) et AM02 (1288, généré), chacun avec son
retour arrière.
- Ordre : C01 à C06, C06v, C07, AM01, AM01v, AM02, LC01, C08, LC02 (README, `OWNER-COMMUNITY.md`) [Verifie].
- Les retours arrière de C04 et C05 refusent tant que AM01 est appliqué [Verifie, `all-files.test.ts`].

## Corrigé par ORCH à la relecture

- L'escalade envoyait l'identifiant de règle `grooming_contact` à la place d'un motif de signalement. AM01 refuse ce cas
  (`body_invalid`), et la preuve était perdue sans bruit. Elle envoie maintenant `minor_risk` d'après la table de MOD11, et
  envoie l'alerte P0. Le faux magasin refuse ce que refuse le SQL (bebac57) [Verifie].
- La purge et le changement de mode lisaient une forme de réponse que le SQL ne renvoie pas (bebac57) [Verifie].
- Le test des RPC de C01 à C07 cherchait les 5 RPC d'AM01. La chaîne complète les vérifie maintenant toutes (88e8c32)
  [Verifie].
- AM02 est régénéré après la fusion du moteur (fdb6ff6) [Verifie].
- Deux tests de routes community, qu'aucune ligne n'avait lancés, gardaient la phrase de l'hôtel du MV comme exemple de
  retenue, et un test de modification dépendait de l'heure (mode nuit). Ils retiennent maintenant "Stray Kids hotel tomorrow"
  et fixent l'horloge à midi. Un nouveau test vérifie qu'à 01:30, à Paris, la même modification signalée est refusée
  (a71e3f0) [Verifie].

## Attentes de test changées exprès

- "The hotel set in the new Stray Kids MV" passe désormais. Le test garde le P0 sur "Stray Kids hotel tomorrow"
  [Suppose, rapport CMB].
- Le spam en majuscules ou en répétitions est signalé et non plus bloqué (`engine.test.ts`, `suite.test.ts`)
  [Suppose, rapport CMB].
- Le faux magasin accepte un signalement de 13 et 14 ans et refuse les moins de 13 ans (`fake-store.ts:1384`) [Verifie].
- `contract-cases.test.ts` et `devtests.test.ts` continuent d'épingler C01 à C06 sans AM. AM01 change exprès les règles du
  signalement, et ses cas sont dans `am01.test.ts` (31 tests) [Suppose, rapport CMA].

## Vérifications finales

Preuves dans `~/kpq-o1/evidence/automod-1/`.

| Vérification | Résultat |
|---|---|
| tsc | rc 0, sur a71e3f0 [Verifie, `tsc-final.log`] |
| Suite complète, sans l'enveloppe hors ligne | 972 fichiers, 17361 tests passés, 4 ignorés, 0 échec, sur a71e3f0, lancée à 02:05 Paris [Verifie, `suite-day.log`] |
| check:routes, check:docs-secrets | rc 0 [Verifie, `routes.log`, `docs-secrets.log`] |
| Builds sous build-lock, hors ligne : kpop flags coupés, anime, hub, kpop flags allumés, kpop avec indexation | rc 0 tous les 5, aucun "whole project was traced" [Verifie, `build-*.log`] |
| Tirets longs et moyens, points de suspension, dans le diff du lot | 0 [Verifie] |

- **Premier passage (01:07 à 01:15 Paris) : 157 échecs** [Verifie, `suite.log`].
  - 153 dans les cartes : leurs fichiers SQL refusent de tourner entre 23:50 et 00:30 UTC. Le lot ne touche aucun
    fichier des cartes. Après 00:30 UTC, 24 fichiers sur 25 passent [`suite-cards-rerun.log`]. Le 25e, admin-stats
    "counts every figure", est l'échec connu de nuit.
  - 4 dans les routes community, corrigés dans a71e3f0.
- Les builds ont tourné sur 202b40c. a71e3f0 ne change que deux fichiers de test.

## Décisions prises par ORCH (à valider)

- Nuit à l'heure de Paris : le brief dit CET.
- Les nouvelles règles et lignes démarrent en shadow. Les corrections de normalisation et de faux positifs s'appliquent
  tout de suite.
- Les ventes entre fans sont retenues. "bitch" et "puto" sont signalés, pas bloqués. Les mots de la famille ne comptent
  que près d'un nom.
- Le filtre des profils ne tourne qu'avec `NET_COMMUNITY`.
- 8 actions des listes abaissées avant le seed, et 41 entrées retirées par CMB parce qu'elles cassaient un cas bénin (11 de
  C04, 29 de LDNOOBW, 1 des listes du lot), par exemple "add me", "my tiktok", "where is", "mother", "ass" et "sexy" [Verifie, `filters/lists/`, `defaults.ts`].

## Ce qui reste

- Le mode d'une ligne de terme ne se change pas dans la console. `cm_filter_list` et `cm_filter_upsert` ne l'exposent pas :
  pour l'instant, le propriétaire le change dans le SQL Editor (K-15).
- `cm_filter_hits.channel_kind` n'accepte pas `profile`. Le profil n'écrit que dans le journal, pas dans les hits
  [Suppose, rapport CMA].
- Les numéros d'aide exclus de la détection des téléphones ont été écrits de mémoire, sans vérification en ligne
  [Suppose] : FR 3114 et 09 72 39 40 50, US 988, UK 116 123, KR 1393 et 109, ES 024, BR 188.
- `notification-text.ts` dit encore "A moderator removed your message" pour un retrait automatique [Suppose, rapport CMC].
- Le fil récent du chat (`server/recent-texts.ts`) est en mémoire, par instance : il peut manquer un texte entre deux
  instances, mais ne bloque jamais à tort [Suppose].
- Les brouillons juridiques (points ouverts 6 à 9 de `LEGAL-DRAFTS.md`) attendent le conseil (K-07).

## Pour le propriétaire

Pousser `o1/automod-1` après `o1/cm-1b`, dans l'ordre déjà donné. Puis K-03 : C01 à C07, puis AM01, AM01v et AM02, depuis
les liens bruts figés sur le SHA. Aucun drapeau avant cela.
