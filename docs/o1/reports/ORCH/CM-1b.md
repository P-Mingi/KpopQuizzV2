# CM-1b : rapport ORCH (14/12/2026)

Branche locale `o1/cm-1b`, partie de `o1/cm` @03c58d2. 33 commits, 135 fichiers. Rien de poussé, aucun SQL appliqué, aucun
flag allumé. Source : `docs/challenge/2026-12-13/community-1/audit.md` et la section C du brief worker.

## Gates (worktree o1-cm1b, après la dernière fusion)

| Gate | Résultat |
|---|---|
| tsc --noEmit | 0 erreur [Verifie] |
| Suite complète (sans le wrapper hors ligne) | 945 fichiers, 16865 tests verts, 4 sautés, 0 échec [Verifie] |
| check:routes, check:docs-secrets | rc 0 [Verifie] |
| Build kpop, flags coupés | rc 0 au 2e essai. Le 1er a échoué sur `next/font/google` (Big Shoulders), une erreur de police hors ligne : le même arbre a construit kpop flags allumés juste après [Verifie] |
| Builds anime, hub, kpop flags allumés, kpop + NET_COMMUNITY_INDEXING=1 | rc 0, aucune alerte "whole project was traced", trace-guard OK [Verifie] |
| e2e `e2e/community/long-words.spec.ts` (UX3) | 1/1, passé par la ligne UI [Verifie] |
| Tirets longs, moyens, points de suspension, guillemets courbes dans le diff | aucun [Verifie] |
| Parité flags coupés | non lancée : disque à 99 % (5,8 Go libres), elle construit 2 copies de plus [Verifie] |

Preuves : `~/kpq-o1/evidence/cm-1b/` (hors dépôt).

## Ce qui est fait

- **MOD1** : alertes P0 et mails DSA art. 16 et 17 partent avec `NET_COMMUNITY` seul (`safetyMailOn`, lib/community/flags.ts:84) ; le digest reste derrière `NET_COMMUNITY_EMAIL` (`sendDigestTo`, server/email.ts:190). escalations-tab.tsx:67 et :70 disent "P0 items and escalations reach you by email within minutes" [Verifie].
- **MOD3** : `cm_appeals.owner_decision` (C04-safety.sql:95). Un appel contre une décision du propriétaire lui est assigné, et l'avis le dit (notices.ts:16) [Verifie].
- **MOD6** : section "Point of contact (Digital Services Act)" dans (site)/legal/page.tsx:30, visible flags coupés [Verifie].
- **MOD4, MOD5** : brouillons CGU et confidentialité pour les 3 sites, dans lib/community/legal/ et `docs/community/LEGAL-DRAFTS.md` (un test vérifie que les deux sont identiques). Affichés seulement avec `NET_COMMUNITY`. Ils couvrent 13 et 14 ans, accord parental, modération, recours, durées [Verifie].
- **UX1** : entrées seulement si status et access valent `open` (server/entry.ts:24). **UX2** : invité ou chat coupé vont au forum. **UX3** : cm.css:18. **UX6** : "Usually under 12 hours" n'existe plus dans src [Verifie].
- **SEC1** : les rollbacks C02 à C05 refusent tant que C07 est appliqué (C02-chat.rollback.sql:17 et les 3 autres) [Verifie].
- **SEC3, OPS10** : C06 et QC ajoutent la contrainte NOT VALID ; `C06v-validate.sql` valide à part, sous lock_timeout 5 s [Verifie].
- **SEC4** : QC seulement après C06, puis C06v (README.md:19) [Verifie].
- **OPS2 à OPS5** : aucun polling sur un onglet caché (chat-store.ts:333), backoff 4 à 60 s, épingles au premier chargement seulement, aucun `/api/community/me` sans cookie de session (lib/auth/use-me.ts:48) [Verifie].
- **OPS6** : runbook "Retour arrière d'urgence" dans OWNER-COMMUNITY.md (leviers SQL, puis Instant Rollback par projet) [Verifie].
- **OPS7** : le digest boucle par lots jusqu'à 240 s (crons.ts:77) [Verifie].
- **REG1** : cm_daily exclut auteurs Team, spoilers anime et flags paroles (C05-growth.sql:20) [Verifie]. **REG2** : une URL de règles indexable par domaine, copie anime en noindex (page-meta.ts:19), ligne du sitemap derrière `indexingOn` [Verifie]. **REG3** : `COMMUNITY_E2E=1` fait échouer une condition manquante au lieu de sauter (lib/community/e2e/run-mode.ts:14) [Verifie]. **REG4** : `text` dans le JSON-LD d'un post indexable seulement (seo/post-text.ts:29) [Verifie].
- **Ajouts du lot** :
  - le lockdown du propriétaire s'arrête à 7 jours, côté client aussi (permissions.ts:188) ;
  - "Closing is final" ;
  - un bénévole ne compte pour ouvrir un espace qu'avec un facteur TOTP vérifié (C01-core.sql:1495) ;
  - les posts et commentaires masqués sont effacés 183 jours après le masquage (C03-posts.sql:91, :133), sauf appel ouvert ou legal_hold ;
  - nom, email et ip_hash du notifiant sont effacés 365 jours après la clôture (C05-growth.sql:768) ;
  - l'en-tête de C07 dit 730 days (C07-deletion.sql:17) [Verifie].
- **OWNER-COMMUNITY.md** : K-07 renvoie à LEGAL-DRAFTS.md, K-08 et K-09 suivent le code, l'ordre SQL inclut C06v, et une section range ce qui reste avant chaque étape [Verifie].

## Attentes de tests changées exprès

- `console.test.ts` et `notify.test.ts` (MOD1 : les mails de sécurité ne dépendent plus de l'email).
- Le chat "never polls while hidden" (OPS2).
- `lockdownCapMinutes` du propriétaire : Infinity devient 10080 [Verifie].
- `notices.test.ts`, `notice-page.test.ts` et `legal-drafts.test.ts` : le nouveau texte de conservation est le correctif [Verifie].
- Aucun fichier check-*.mts touché [Verifie].

## Décisions qui restent au propriétaire

1. **Accord parental.** Aucune étape ne le demande ni ne l'enregistre. Le texte dit qu'il est confirmé par l'usage du site. Ton conseil décide si un lot à part est nécessaire [Verifie].
2. **"Verrouillée" pour les 13 et 14 ans** veut dire lecture seule : pas d'adhésion, donc ni post, ni commentaire, ni chat (C01-core.sql:975). Les brouillons le disent ainsi [Suppose que c'est ton intention].
3. **Probation.** Un bénévole en probation (30 jours) compte pour ouvrir un espace. Avec 1 seul bénévole, seules les Lounges de kpopquiz.org et de /anime peuvent ouvrir (C01-core.sql:1503) [Verifie].
4. **SEC2.** Le texte d'un fan effacé reste dans la copie d'un signalement jusqu'à 365 jours après sa clôture. C'est une décision RGPD, à prendre avec ton conseil [Verifie].
5. **Durées proposées au conseil** :
   - chat : 365 jours ;
   - contenu masqué : 183 jours ;
   - historiques d'édition : 30 jours ;
   - snapshot et notifiant : 365 jours après clôture ;
   - sanctions, appels et journal : 730 jours ;
   - réponse à un appel : 7 jours.

   La ligne de signalement elle-même n'a pas de fin [Verifie].
6. **Hors lot.** La page de confidentialité kpop actuelle dit "within 30 days" pour la suppression, alors que le code fait 7 jours (lib/passport/deletion/policy.ts:11). Les dates "last updated" sont à mettre le jour de la publication [Verifie].

## Pas fait dans CM-1b

- **AUTOMOD-1 (lot D)** reprend MOD2 (mode nuit), MOD7 à MOD12, et le signalement par les 13 et 14 ans (C04 refuse encore).
- **Non détaillés dans l'audit, placés comme gates dans OWNER-COMMUNITY.md** : UX5, UX7 à UX14, SEC5 à SEC10, OPS1, OPS8, OPS9, OPS11, OPS12, REG5 à REG8.
- **Petits restes UI** :
  - notice-model dit "See your message in #room" même chat coupé ;
  - mod-queue.tsx:185 interroge toutes les 60 s même onglet caché (staff seulement) ;
  - nav-dot et viewer font 2 appels par page pour un membre connecté [Verifie].
- **Parité flags coupés**, faute de disque.

## Suite

Le lot D part d'`o1/cm-1b`. L'ordre du propriétaire reste : push après D, puis C01 à C06, C06v, C07, et aucun flag avant.
