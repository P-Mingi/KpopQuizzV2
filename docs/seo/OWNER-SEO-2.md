# SEO-2 owner conditions

Things SEO-2A leaves to the owner, with the condition written down so nothing is filled without it.

## T-08: before a localized blind test landing is listed (LANDING_REVIEW.fr, es or id set)

Today `LANDING_REVIEW` in `apps/quiz/src/lib/growth/bt-landing.ts` is null for fr, es and id, so the localized landings are noindex, outside the sitemap, and the hreflang set is English plus x-default. Nothing to do until a native review is recorded.

Before setting `LANDING_REVIEW.fr` (or es, id), both must hold:

1. The server HTML of `/fr/blind-test-kpop` says `lang="fr"` (today the shared root layout sends `lang="en"`).
2. The response carries `Content-Language: fr`. The hub build already sends it on `/fr/:path*` (A3-09); the kpop build does not, so a rule for the kpop build is needed first.

`zones.test.ts`, block "a reviewed French landing needs Content-Language fr first (T-08)", fails when `LANDING_REVIEW.fr` is filled and the kpop build has no `Content-Language: fr` answer for `/fr/blind-test-kpop`. Point 1 (lang in the HTML) is not tested; check it by hand.

## T-11: after the SEO-2A deploy

The `(intermediate value) is not iterable` error on `/[slug]` was hardened in code (editorial accounts read, group comments team list) but not pinned to one line without the Vercel source maps. After the deploy, open Vercel, Runtime Logs or Errors, filter `/[slug]` and the text `not iterable`, and confirm it stops. If it continues, send the stack trace line.

## A7-05: the derived pages that remain

SEO-2A demoted the 39 variant pages with 0 clicks (noindex,follow, out of the sitemap). The 37 with 1 or more clicks and under 300 impressions are listed in `docs/o1/reports/SEO2/low-demand-lists.md`, section 1. Answer "go" or the slugs to keep; a go is one edit of `DEMAND_DEMOTED` in `apps/quiz/src/lib/seo/demand-gate.ts`.

## A7-06: the quality floor of the fan quizzes (a switch, off)

Coded in `apps/quiz/src/lib/seo/ugc-quality-floor.ts`, behind `NET_UGC_FLOOR=1` on the kpop project (Vercel, Production). Order: 1. run the two commands of `docs/o1/reports/SEO2/low-demand-lists.md`, section 2, and read the list; 2. change a threshold in the constants if wanted; 3. load the Search Console export (`--write-data`, one commit), without it only the question count (under 5) can apply; 4. set `NET_UGC_FLOOR=1` and redeploy. To turn it off, remove the variable. The pages leave the index (noindex,follow) and the sitemap together.

Duplicates (A7-06, owner decision): exact duplicate fan quizzes (same group, 80 percent of the prompts equal) are merged with a 301 through `QUIZ_MERGES`, not floored. Steps: `docs/o1/reports/SEO2/low-demand-lists.md`, section 3. Nothing was merged by an agent: a merge removes a URL for good and needs production data.

## A7-04 : les photos de public/idols (en français, choix du propriétaire)

Fait dans SEO-2A : aucune page de kpopquiz.org ne montre plus les 211 fichiers de `apps/quiz/public/idols/` (source et licence jamais enregistrées). Les 33 groupes qui avaient une photo de groupe dans ce dossier (BTS, BLACKPINK, Stray Kids, BABYMONSTER, SEVENTEEN et 28 autres) montrent la couverture typographique ; seules restent les 59 photos Wikimedia Commons créditées (`group-photo-credits.ts`). Les visages de membres des listes "Name them all" (rangée des membres du hub) deviennent des monogrammes, et les quatre quiz de départ qui utilisaient ces photos comme réponses se jouent en texte. La liste fichier par fichier, avec le groupe et les pages qui les montraient : `docs/o1/reports/SEO2/unverified-photos.md`. Aucun fichier n'a été supprimé.

Ton choix, une réponse suffit (A ou B) :

- **A. Retirer les fichiers de `public/`** (un commit qui supprime `apps/quiz/public/idols/`). Leurs adresses `https://kpopquiz.org/idols/<fichier>` répondent alors 404, et Google Images abandonne ces URL au fil de ses passages (quelques semaines). Avant : vider les lignes de la base qui les nomment encore (requêtes en lecture seule de la section 3 du rapport : les listes des jeux "Name them all", les quatre quiz de départ, `idols.photo_url` des pages Verse réservées aux comptes connectés), sinon ces endroits pointent vers des 404 (les pages publiques n'affichent déjà plus rien). Le script `apps/quiz/scripts/cards/kpopdle-photos/kpopdle-photos.mjs` lit ce dossier : il ne doit plus être lancé.
- **B. Les garder sans référence** jusqu'à la revue des photos Commons. Aucune page ne les montre, mais chaque fichier reste accessible à son adresse, et Google Images peut garder les URL déjà indexées. Rien à faire maintenant.

Dans les deux cas, la suite est la même : trouver pour les 33 groupes une photo Commons CC BY ou CC BY-SA par le circuit de revue existant (vérifiée à l'oeil, enregistrée dans `group-photo-credits.ts` et `docs/design/growth-v12/run/group-photos.json`, créditée sur /credits) ; le hub du groupe la montre alors sans autre changement.

À vérifier aussi (lecture seule, section 3 du rapport, dernière requête) : si `kpopdle-photos.mjs --publish` a été lancé, des copies de ces fichiers sont dans le stockage avec la licence "other", la case "licence vérifiée" cochée et la note "source not recorded". Kpopdle (bunnyverse.org) les montre et /credits les liste. Les retirer dans l'admin, onglet Photos, Idols.

## A7-10 : l'option noimageindex (non codée, ta décision)

Fait dans SEO-2A : l'image de partage d'un quiz (`/api/og/{slug}`) ne contient plus la couverture du créateur : c'est une carte texte (le titre affiché dans le H1 de la page, le nombre de questions, les couleurs du groupe, aucun logo). Le texte alternatif de la couverture et de og:image:alt devient "{titre affiché}, a {Groupe} fan quiz" ("a {Groupe} quiz" pour un quiz de l'équipe, qui n'est pas un quiz de fan). La couverture du créateur reste sur la page (procédure DMCA).

L'option : ajouter `noimageindex` (balise robots, "Do not index images on this page" selon Google) aux pages /q/ dont la couverture est un envoi d'un créateur ou un hôte tiers. Google Images n'indexerait plus ces images sous kpopquiz.org ; la page elle-même reste indexée et son og:image (la carte texte) n'est pas concernée.

- Pages concernées : chaque quiz publié de kpopquiz.org dont `quizzes.cover_image_url` est rempli. Leur nombre demande une lecture de la base : `select slug, split_part(split_part(cover_image_url, '://', 2), '/', 1) as host from public.quizzes where status = 'published' and site_id = 'kpop' and cover_image_url is not null order by host, slug;` (lecture seule).
- Effet de bord : ces pages ne pourraient plus apparaître dans Google Images ni avec une grande image tirée de la page ; Discover utilise l'og:image, déjà la carte texte.
- Si tu dis oui : une ligne dans `generateMetadata` de `apps/quiz/src/app/(site)/q/[slug]/page.tsx` (`robots: { index: true, follow: true, noimageindex: true }` quand la couverture est remplie), un test, et rien sur les pages de `top-clicks-freeze.ts` avant le 3 décembre (règle de prudence A1-01).

## A7-18 : l'image de partage d'un groupe

Fait dans SEO-2A : `/api/og/group/{slug}` (hubs, pages trivia et jeux d'un groupe) ne dessine plus `groups.logo_url` (un logo hébergé ailleurs) : le nom et les couleurs seulement, et un seul nombre, les quiz publiés que le hub liste (la même lecture que le hub, `getHubQuizzes`). Les compteurs `quiz_count` (qui compte aussi les brouillons) et `total_plays` ne sont plus imprimés ; un nombre que la lecture ne donne pas est omis.

Après le déploiement, rien à faire pour Google (mêmes URL d'images). Facultatif, pour les messageries : Facebook Sharing Debugger, "Scrape again", sur 2 ou 3 hubs ; Discord et X se mettent à jour seuls.

## Points vus en passant (hors du point 1, pour décision)

- La couverture de repli de General K-pop (`GENERAL_KPOP_FALLBACK_COVER`, ton choix du 2026-11-04) est la couverture envoyée par un créateur pour un autre quiz ; sa licence n'est pas enregistrée. Elle s'affiche sur les cartes des quiz General K-pop sans couverture. À confirmer ou à retirer.
- Les logos de groupe (`groups.logo_url`) s'affichent encore dans le corps des pages /{groupe}-trivia (`sourced-trivia-page.tsx` l. 97, `group-trivia-page.tsx` l. 233) et de /trivia (`trivia/page.tsx` l. 57) : règle 6.6, à traiter dans un lot à part.
