# NETLINKS-1, rapport de la voie SEO2

Branche o1/netlinks-1, base origin/main ad3d16a plus 666db91 (ORCH). Hors ligne seulement.

## 1. Ce qui change, fichier par fichier

Credits
- `apps/quiz/src/app/sites/[site]/credits/page.tsx` : OtakuQuiz /credits passe de `robotsFor(true)` a `robotsFor(false)` (noindex, comme kpopquiz.org). Le hub lit en plus les photos de series OtakuQuiz.
- `apps/quiz/src/app/sites/[site]/(hub)/fr/credits/page.tsx` : meme ajout pour /fr/credits (meme liste que /credits).
- `apps/quiz/src/lib/credits/series-photo-pictures.ts` (nouveau, pur) : transforme les credits des photos de series (photos embarquees CC BY / CC BY-SA, envois du proprietaire qui demandent un credit) en lignes de la section "Anime series". Une photo remplacee par le proprietaire est omise ; une serie deja creditee par une ligne stockee est listee une fois.
- Tests : `credits.site.test.ts` (2 tests ajoutes), `series-images.test.ts` (robots attendu noindex), `hub-credits.test.ts` (le mock expose `getOwnerCreditRows`).

Liens hub et OtakuQuiz
- `apps/quiz/src/components/site-switch/site-switch.tsx` : le lien entre Bunnyverse et OtakuQuiz (meme domaine) n'a plus `rel="nofollow"`. Le saut vers kpopquiz.org reste nofollow. Tests mis a jour : `site-switch.test.ts` (nouveau cas OtakuQuiz), `hub-site-switch.test.ts`, `kc-site-switch.test.ts`, `home-hub.test.ts`.

Regle 16
- `apps/quiz/src/components/network/net-footer-line.tsx` : la ligne reseau du pied de page ne s'affiche jamais sur kpopquiz.org, quelle que soit la valeur de NEXT_PUBLIC_NET_FOOTER. OtakuQuiz la garde (contrat link-allowlist.json). Tests mis a jour : `net-components.test.ts`, `ux-footer.net.test.ts` (kpop flag on = flag off).

JSON-LD
- `apps/quiz/src/lib/site/jsonld.ts` : l'Organization d'OtakuQuiz est Bunnyverse : @id du hub, nom Bunnyverse, https://bunnyverse.org, logo du hub, email de la constante MAILBOX. Pas de parentOrganization, pas de founder, pas de sameAs. `organizationId()` renvoie l'@id du hub pour OtakuQuiz, donc le publisher du WebSite et le parent de l'auteur Team pointent vers un noeud imprime. Tests : `entity-graph.test.ts`, `chrome-identity.test.ts`.

Suites de SEO-2A
- `e2e/ux-v1/p5.spec.ts`, `e2e/ux-v12/a1.spec.ts`, `e2e/ux-v12/community-posts.spec.ts`, `e2e/ux-v12/g5.spec.ts` : plus aucun fichier /idols/ attendu. g5 et a1 attendent la photo Commons creditee du Storage (`group-photos/<slug>.jpg`) ou aucune image ; community-posts envoie `public/logo-512.png` ; p5 compare a `SAMPLE_DRAFT.cover`. Ces specs n'ont pas ete lancees (pas de production, pas de base).
- `scripts/verse/02-wikidata-backfill.mjs` : sort tout de suite avec un message clair (`process.exit(1)` avant toute lecture ou ecriture). Verifie par lecture du fichier ; jamais lance.
- La ligne perimee de OWNERSHIP.json est deja retiree par ORCH (666db91).

Aucune nouvelle URL indexable : pas de ligne TARGETS.md. Les pages credits restent noindex.

## 2. Portes (hors ligne)

- `tsc --noEmit -p .` : vert.
- vitest cible (site, seo, site-switch, hub, credits, footer, network, series-images) : vert.
- vitest complet, via le verrou, sans env.sh offline, depuis le worktree `lane-netlinks` (chemin avec `worktrees`) : 12789 passes, 1 rouge, 2 ignores (753 fichiers). Le rouge est `admin-lock.static.test.ts` (delai de charge) ; relance seule : 285 passes. `kpopdle-photos-script.test.ts` passe maintenant (le chemin contient `worktrees`). Le premier passage, dans `kpq-netlinks`, avait un rouge de plus (`series-images.test.ts`, robots du credits OtakuQuiz, corrige dans le commit).
- check-route-allowlist : vert, 552 routes, sans aucune modification de `route-allowlist.ts` (avec et sans les lignes demandees : identique, rien a ajouter).
- check-docs-secrets : vert. check-verse-tokens : vert.
- check-indexability et check-metadata-dupes : sautes, ils exigent un serveur sur le port 3021.
- Builds anime et hub, via le verrou, hors ligne, flags UX v1 et v12 : anime rc=0, hub rc=0 (depuis `lane-netlinks`). Le premier essai dans `kpq-netlinks` avait echoue sur un lien node_modules hors de la racine.
- `next start` du build hub sur le port 3300 : `/` repond 200 ; `/credits`, `/fr/credits` et `/anime/credits` repondent 404 hors ligne (rien a lister sans base, comportement attendu CR-021 ; `/anime/credits` n'existe pas sur le build hub).
- Playwright 390 et 1280, mouvement reduit, axe : NON LANCE. Le spec `apps/quiz/e2e/o1/SEO2/netlinks.o1.ts` est ecrit et commite (variables `O1_NL_URL`, `O1_NL_PATHS`), mais le run est reste en file derriere le verrou d'une autre voie ; arrete sur demande d'ORCH (disque presque plein), serveur arrete, `.next` supprime. Hors ligne, les pages credits sont de toute facon des 404 : seuls l'accueil et le selecteur de sites auraient pu etre verifies. A relancer par ORCH avec des donnees. Rien n'a ete lance contre la production.
- check-indexability et check-metadata-dupes (ORCH, sur le build garde de la tete d505d67, port 3381, donnees de production en lecture seule par le banc de parite) : indexability vert, parcours complet des 1240 URL du sitemap, toutes coherentes ; metadata-dupes vert, 1240 URL, titres et descriptions uniques, aucune description vide.
- Parite kpop (ORCH, `scripts/o1/parity.sh ad3d16a d505d67`, 60 URL) : 3 pages sur 60 differentes (`/`, `/groups`, `/seventeen-quiz`), toutes du bruit connu du banc : heure relative ("21 hours ago" contre "22 hours ago") et renumerotation des lignes RSC ($L1b, $L1c, IconMark). Controle sur un arbre identique (commit 0a9d739, meme arbre que ad3d16a) : 4 pages sur 60 differentes (`/groups`, `/cortis-quiz`, `/newjeans-quiz`, `/leaderboard`), memes motifs. Verdict : aucune difference due au lot. Ecritures refusees : 2, la meme RPC ensure_daily_debate des deux cotes, aucune en echec. Preuves : `~/kpq-o1/evidence/netlinks-1/`.
- Les commits apres d505d67 ne changent que des specs e2e, des commentaires (site-switch.tsx, jsonld.ts), des scripts hors build et des docs : la parite et les deux portes ci-dessus valent pour la tete.
- Zero tiret long, demi-cadratin, points de suspension ou emoji dans les lignes ajoutees : verifie par grep du diff.

## 2b. Corrections de la relecture

- a1.spec.ts et g5.spec.ts : assertions exactes. Elles lisent `groupPhotoUrl` (la fonction du composant) : si le groupe a une photo creditee et que l'adresse Storage est posee, exactement une image avec cette adresse (et l'alt pour a1) ; sinon zero image. TWICE et BLACKPINK n'ont pas de photo creditee (group-photo-credits.ts) : zero image attendue.
- Refuse par la garde a la voie (fichiers qui ne sont pas a SEO2). Suite donnee par ORCH :
  - `docs/design/ux-dashboard-v1/v11/reports/P5/sample-draft.mjs` : FAIT (commit 3e37b4c, apres e38e0c7 qui donne le fichier a SEO2), `cover: '/logo-512.png'`.
  - `scripts/apply-idol-images.ts` : FAIT (commit 3e37b4c) : le script s'arrete avant toute lecture ou ecriture, comme 02-wikidata-backfill.
  - `apps/quiz/e2e/o1/leak/link-allowlist.json` ligne 5 : NON APPLIQUE. Essaye par ORCH, ce changement fait echouer `scripts/o1/leak-lib.test.mjs` (le test "links: via on an anonymous page..." attend `link-must-be-followed` pour un pied de page kpop et obtient `link-not-allowed`). Ce test fixe le comportement de la liste de la suite de fuite ; le modifier pour suivre le contrat serait affaiblir une porte. La liste de la suite reste donc telle quelle ; sans effet en production tant que NEXT_PUBLIC_NET_FOOTER est eteint et que la ligne kpop du pied de page ne s'affiche jamais (net-footer-line.tsx). A trancher par le proprietaire : aligner la liste et le test ensemble dans un lot Q0a.
- Commentaires : en-tete de site-switch.tsx et commentaires de jsonld.ts corriges.
- Constat hors lot : la violation axe color-contrast de l'accueil du hub (`.hub-h2-brand-tail`, styles/sites/hub/h2.css:74) existait deja ; ce diff ne touche aucun CSS. La ligne KpopCards du selecteur reste nofollow (non demande).

## 3. Demandes a ORCH

- Aucune ligne a ajouter a `route-allowlist.ts` ni a son test : check:routes est vert tel quel.
- `sample-draft.mjs` : fait par ORCH (voir 2b).
- `kpopdle-photos-script.test.ts` depend du nom du dossier du worktree (il passe sous `worktrees`).

## 4. Fichiers partages avec les patchs ADS

Comparaison des lignes `diff --git` de `ADS-READY-1-kpopquiz.patch` et `ADS-READY-1-cards.patch` avec les fichiers de ce lot : aucun fichier en commun.

## 5. Points ouverts

- Pour le proprietaire : ces fichiers ecrivent encore des chemins /idols/ et n'ont pas ete modifies : `scripts/seed-name-all-games.ts` (ligne 669), `scripts/seed-this-or-that.ts`, `scripts/seed-expanded-games.ts`, `scripts/update-idol-images.sql`, `scripts/update-name-all-images.sql`. Aucun ne doit tourner avant le nettoyage des lignes de la base.

- L'hypothese retenue pour "la meme liste que la page credits" : la liste existante du hub (photos stockees, idols Kpopdle, groupes Commons, Cards) plus les series OtakuQuiz. Le hub liste toutes les photos de series qui demandent un credit, pas seulement celles de la section Hot de l'accueil.
- Le site switcher de kpopquiz.org vers le hub reste un saut nofollow (hors du domaine).
- La ligne reseau du pied de page d'OtakuQuiz vers le hub est conservee (contrat B6) ; la regle 16 de la skill la ferait retirer si le proprietaire le veut.
