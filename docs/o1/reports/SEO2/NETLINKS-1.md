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
- vitest complet, via le verrou, sans env.sh offline : 12788 passes, 2 rouges, 2 ignores (753 fichiers). Apres correction de `series-images.test.ts` (robots du credits OtakuQuiz, ma modification voulue), il reste 1 rouge : `kpopdle-photos-script.test.ts` ligne 147 exige que le chemin du depot finisse par KpopQuizzV2 ou contienne `worktrees` ; le worktree s'appelle `kpq-netlinks`. Cause environnementale, sans lien avec ce lot ; ne serait pas rouge dans un worktree sous `.claude/worktrees`.
- check-route-allowlist : vert, 552 routes, sans aucune modification de `route-allowlist.ts` (avec et sans les lignes demandees : identique, rien a ajouter).
- check-docs-secrets : vert. check-verse-tokens : vert.
- check-indexability et check-metadata-dupes : sautes, ils exigent un serveur sur le port 3021.
- Builds anime et hub, via le verrou, hors ligne : NON REUSSIS, panique Turbopack "Symlink [project]/apps/quiz/node_modules is invalid, it points out of the filesystem root" (node_modules du worktree est un lien vers le worktree o1, hors de la racine). Cause d'environnement, sans lien avec le code ; a relancer par ORCH depuis un worktree dont node_modules est dans la racine.
- Playwright 390 et 1280 avec axe : non lance (il demande un build ou un serveur de dev, qui ne demarre pas pour la meme raison, et une base). Rien n'a ete lance contre la production.
- Zero tiret long, demi-cadratin, points de suspension ou emoji dans les lignes ajoutees : verifie par grep du diff.

## 3. Demandes a ORCH

- Aucune ligne a ajouter a `route-allowlist.ts` ni a son test : check:routes est vert tel quel.
- Optionnel : `docs/design/ux-dashboard-v1/v11/reports/P5/sample-draft.mjs` ligne 12 garde `cover: '/idols/BTS.jpg'` (une simple chaine du brouillon, p5.spec ne la nomme plus). A remplacer par un chemin d'une image existante si l'on veut effacer toute mention.
- Le test `kpopdle-photos-script.test.ts` depend du nom du dossier du worktree (voir plus haut).

## 4. Fichiers partages avec les patchs ADS

Comparaison des lignes `diff --git` de `ADS-READY-1-kpopquiz.patch` et `ADS-READY-1-cards.patch` avec les fichiers de ce lot : aucun fichier en commun.

## 5. Points ouverts

- L'hypothese retenue pour "la meme liste que la page credits" : la liste existante du hub (photos stockees, idols Kpopdle, groupes Commons, Cards) plus les series OtakuQuiz. Le hub liste toutes les photos de series qui demandent un credit, pas seulement celles de la section Hot de l'accueil.
- Le site switcher de kpopquiz.org vers le hub reste un saut nofollow (hors du domaine).
- La ligne reseau du pied de page d'OtakuQuiz vers le hub est conservee (contrat B6) ; la regle 16 de la skill la ferait retirer si le proprietaire le veut.
