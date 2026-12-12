# INSTA-1, lane C : panneau /admin/insta, idées d'articles, brouillons IA

Branche `insta-1-c` (depuis `insta-1` à 20b2146). Commits locaux, rien de poussé.

## Écrans (français, noindex, derrière requireAdmin, 390 px et 1280 px)

Le panneau est dans le groupe de routes `(site)` : `apps/quiz/src/app/(site)/admin/insta/`. Avec `INSTA_ENABLED` éteint, toute page et toute route répond 404. Chaque action serveur revérifie le drapeau et le verrou admin (`gate.ts`).

- Bandeau commun : mode (api ou kit), essai à blanc, pause (bouton), âge du jeton avec alerte orange à J+45 et rouge à J+52, quota Meta, abonnés, dépense IA du mois.
- Calendrier : vue semaine (heures UTC), glisser-déposer d'une carte sur un créneau, et sur chaque carte un formulaire « Déplacer » (clavier et téléphone). Plateau « Sans créneau ».
- File : brouillons, à approuver, programmés, publiés, échecs, rejetés.
- Fiche post : aperçu pleine taille de chaque slide (rendu lane B via `compose`), légende éditable avec compteur et 5 hashtags au plus, choix du gabarit et de la couleur, emplacement image (téléversement, auteur, licence, lien, case « vérifié » décochée au départ), boutons Approuver, Rejeter, Reprogrammer, Publier maintenant, Retirer du créneau, Télécharger le kit (JPEG et légende), Exporter pour Canva (PNG à emplacement transparent et légende), Marquer publié à la main, Brouillon IA (articles).
- Idées d'articles : accepter une idée crée un brouillon d'article (dedupe `article:idea:<id>`).
- Anniversaires : 14 prochains jours via `idol_birthdays_upcoming()` (noms et jour-mois seulement, jamais l'année ni l'âge), compteurs, litiges à trancher (le serveur retient la date Wikidata ou MusicBrainz choisie, ne renvoie jamais la date au client, refuse mineurs et décédés), drapeau controverse.
- Réglages : pause générale, essai à blanc (double confirmation pour en sortir), plafonds par jour, mode automatique par type (quiz et Kpopdle seulement ; articles, explainers, anniversaires et débats toujours approuvés), gabarit d'anniversaire, créneaux, état des brouillons IA.
- Journal et jeton : âge lu dans `insta_settings.token_set_on` (aucune fonction lane D n'existe sur cette branche).

## Actions (actions.ts)

moveAction, rescheduleAction, approveAction, publishNowAction, rejectAction, restoreAction, unscheduleAction, markHandAction, saveContentAction, attachImageAction, verifyAssetAction, aiDraftAction, acceptIdeaAction, dismissIdeaAction, refreshIdeasAction, setPausedAction, saveSettingsAction, saveSlotAction, deleteSlotAction, resolveDisputeAction, setControversyAction. Chacune journalise `insta_log` (kind `admin`).

« Publier maintenant » approuve le post avec `scheduled_at = maintenant` ; le panneau n'appelle jamais Meta. Routes : `upload` (POST multipart, même origine, ré-encodage JPEG sans métadonnées, ligne `insta_assets` non vérifiée), `p/[id]/slide/[n]` (aperçu PNG, kit JPEG, Canva PNG), `p/[id]/zip?kind=kit|canva`.

## Brouillons IA

Vercel AI Gateway par `fetch` simple, sans dépendance. Authentification : jeton OIDC du projet s'il est présent, sinon `AI_GATEWAY_API_KEY`. Entrée : titre, chapo et lien de la source seulement. Sortie : titre de 60 caractères au plus, résumé de 2 à 4 lignes, sans guillemets. Rejet de tout brouillon qui reprend 8 mots d'affilée ou plus de la source (test dédié). Dépense du mois = somme de `insta_log.cost_usd` (kind `ai`) ; au plafond (`INSTA_AI_MONTHLY_CAP`, 5 USD) les brouillons s'arrêtent et le panneau le dit. Fetch injecté, mocké en test.

Coût estimé par brouillon : environ 0,0009 USD (320 jetons d'entrée et 110 de sortie au tarif Haiku 4.5, modèle par défaut `anthropic/claude-haiku-4.5`, réglable par `INSTA_AI_MODEL`). Le plafond de 5 USD couvre donc plusieurs milliers de brouillons.

## Flux d'idées

Seulement YG Life (RSS), hello82 (Atom) et GDELT DOC ; Soompi exclu par hôte même si GDELT le renvoie. On garde titre, lien et date, jamais le texte ni la photo. Cron `/api/cron/insta-ideas` (flag `INSTA_ENABLED`), et bouton « Actualiser les flux ».

## Tests et portes

- `tsc --noEmit` : propre.
- vitest ciblé (compose, ideas, ai, week, actions) : tous verts (compose 30, ideas 9, ai 25, cron 5, week 12, actions 8).
- Suite complète (verrou) : 13131 réussis, 41 échecs, tous dans `admin-lock.refusal.test.ts` et `admin-lock.static.test.ts`. Après correction de la structure (pas de layout imbriqué, `requireAdmin()` dans chaque page, routes qui répondent à toutes les méthodes), il ne reste que des compteurs figés et deux listes de ces deux fichiers (voir demandes). Les deux fichiers rejoués seuls : 6 échecs, tous de ce type.
- Build kpop (verrou, env offline) : réussi.
- `check-route-allowlist.mts` : passe, aucune ligne d'allowlist nécessaire pour /admin/insta. `check-docs-secrets.mts` : passe.
- Playwright : `e2e/o1/INSTA/panel/panel.o1.ts`. Le volet « porte » (visiteur : même statut que la page témoin /admin/songs, en-têtes noindex) a tourné hors ligne contre `next start` du build : 8 réussis, 12 ignorés. Hors ligne le proxy répond 500 au lieu de 404 sur toute page admin (témoin compris), d'où la comparaison au témoin. Le volet « panneau » (390 et 1280, mouvement réduit, axe, captures) exige un admin aal2 et un magasin Supabase qui répond : il ne peut pas tourner hors ligne ; il est écrit mais non exécuté.

## Demandes à l'ORCH

1. `vercel.json` : `{ "path": "/api/cron/insta-ideas", "schedule": "15 5 * * *" }`.
2. Charge utile Kpopdle : champ `idolIsMinor` (lu comme extra optionnel ; sans lui le rendu refuse).
3. Charge utile explainer : champs cells, tip, example (lus comme extras optionnels).
4. Gabarits bday-1, bday-3, bday-4, bday-5 non dessinés (seul bday-2 l'est).
5. Rendu des médias à l'approbation : le panneau rend les JPEG dans le bucket `insta-media` pour les posts en mode api quand `media_ready` est faux ; les posts manuels (débat, article sans image) passent `media_ready = true` avec médias vides. À coordonner avec la lane D.
6. Aucune ligne d'allowlist de routes nécessaire.
7. Garde admin (`admin-lock.*.test.ts`, que je n'ai pas le droit de modifier) : passer les compteurs 22 à 29 pages kpop, 30 à 37 pages (refusal), 51 à 54 routes (static et refusal), et ajouter `app/api/cron/insta-birthdays/route.ts` et `app/api/cron/insta-ideas/route.ts` à la liste des portes cron de `OTHER_SITES` (même motif CRON_GATE que les autres).

## Points ouverts

- Version de licence inconnue : les lignes de crédit n'en portent pas.
- Clés `insta_settings` du quota (`quota.used`, `quota.total`) et des abonnés (`account.followers_count`) devinées.
- Âge du jeton lu dans `insta_settings.token_set_on`.
- Hashtags stockés avec le `#`.
- Panneau sous `(site)`, pas sous `app/admin/` directement.
