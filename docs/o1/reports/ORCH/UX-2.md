# UX-2 (ORCH, 14/12/2026) : nouvelle page d'accueil de kpopquiz.org

Brief : `docs/ux-review/2026-12-14/brief-worker-UX-2.md`. Source unique : `docs/ux-review/2026-12-14/home/FINAL-accueil.html` (cadres 1440 états 1 et 2, cadres mobiles v2, section Specification). Commit seulement : rien n'est poussé, aucun SQL, aucun drapeau, aucune écriture en base, aucune lecture de connecteur.

| Branche | Tête | Contenu |
|---|---|---|
| `o1/ux-2` | 6474158 | part de `o1/ux-1` (e945de8), contient le rapport UX-1 (fusion 89bcc5a), 9 commits de section, 3 commits ORCH |

Ligne : UXH (Sonnet), relue par ORCH. Preuves hors dépôt : `~/kpq-o1/evidence/ux-2/`. 53 fichiers, +2376 / -76 depuis e945de8 [Verifie].

## Commits (un par section de la spécification) [Verifie]

| # | Commit | Section | Ce qui change |
|---|---|---|---|
| 1 | 460074a | A en-tête | H1 "Play today's K-pop quiz", sous-titre, ligne d'état ; bandeau HE11 retiré de l'accueil |
| 2 | 0a0a5c2 | B Today | les jeux du jour, état "Played", script de tête `data-kq-played` (aucun saut à l'hydratation) |
| 3 | a77734e | E Pick your group | champ T1, 12 photos puis puces, "Show 21 more groups" dans un `<details>` fermé, groupe gardé dès le 1er tap |
| 4 | 7788e99 | F Trending | rail de 156 px sur téléphone, 4 x 2 avec rang et puce de groupe en 1440, "Surprise me" dessous |
| 5 | e3d16f0 | All time best | même carte que Trending (`UxQuizCard`), sans rang, lien "Most liked", 4 cartes en 1440 ; BestRows retiré |
| 6 | d7168eb | G New, communauté, KpopCards | deux colonnes, lignes cliquables, "Vote", KpopCards sous la liste |
| 7 | dbf8084 | H P2 et pied | "What is KpopQuiz?" dans une carte avec la mascotte |
| 8 | 316d28a | C Continue et D coin | Continue playing sur une ligne, "Your {Group} corner", route `/api/home/group-corner` |
| 9 | 6b60de1 | Performance | une seule image prioritaire, plus de préchargement de la mascotte, couverture holographique en pause hors écran |
| ORCH | 0425746 | contrat | ligne de la route du coin dans `docs/o1/contracts/routes.md` (F0) |
| ORCH | 45b9209 | D coin | la moyenne du quiz du coin suit la règle du site (`group-corner.ts:85`, `avgScorePct`) : un quiz guess-from-clues donne 3 points par question ; avant, il affichait 100 % au lieu de 60 % |
| ORCH | 6474158 | A en-tête | le sous-titre compte les jeux offerts (`home-header-kpop.tsx:26-27`) ; avant, "Three free games" était écrit en dur même quand Kpopdle est éteint |

La route du coin est demandée en toutes lettres par la spécification ("route /api/home/group-corner?slug= (ISR 1 h)"), d'où l'exception notée dans `routes.md` malgré le gel 5.3 [Verifie]. Elle répond 404 hors kpop, 404 sans coin, `s-maxage=3600, stale-while-revalidate=86400` (`app/api/home/group-corner/route.ts`) [Verifie].

## Contrôles [Verifie]

Sur 0425746 (`~/kpq-o1/evidence/ux-1/gates-ux2-final/`) :
- 5 builds sous build-lock : kpop drapeaux off, anime, hub, kpop drapeaux on, kpop index.
- Chaque build rc 0, `check:trace` OK, 0 avertissement "whole project was traced".

Sur la tête finale 6474158 (`gates-ux2-final2/`) :
- tsc rc 0.
- Suite complète : 1022 fichiers, 17381 réussis, 4 sautés, 0 échec.
- check:routes et check:docs-secrets rc 0.
- Build kpop de production derrière le proxy en lecture seule rc 0 (`build-after.log`) : "/" reste statique, revalidation 5 min, `check:trace` OK.
- Contrôles SEO, parcours complet sur ce build :
  - check:metadata-dupes rc 0, 1249 URL ;
  - check:orphans rc 0, 1248 pages ;
  - check:indexability rc 0, 1249 pages, contrôle inverse en base fait à travers le proxy.
- Sur toute sa durée (UX-1 et UX-2), le proxy a refusé 441 appels RPC hors de sa liste de lecture (6 fonctions, dont `dle_day`, `get_personality_counts` et `cards_age_locks`). Aucune écriture n'a atteint la base.

Le lint ne tourne pas : le script `lint` appelle `next lint`, retiré de Next 16.2.1 (la commande lit "lint" comme un dossier), et le dépôt n'a pas de configuration ESLint.

## Skill kpopquiz-seo, sur le HTML servi par le build de production [Verifie]

- **H1 :** un seul, "Play today's K-pop quiz" (`home-header-kpop.tsx:24`).
- **Titre :** inchangé, "K-pop Quiz - 1,000+ Free Fan-Made Quizzes for Every Group". `page.tsx` ne change que la feuille CSS et deux props.
- **Bloc de réponse :** dans le HTML serveur, 59 mots, texte inchangé (`lib/seo/home-answer.ts` intact), dans une carte.
- **Groupes en plus :** les 21 liens sont dans un `<details class="kqh-more">` fermé, résumé "Show 21 more groups" puis "Show fewer" (`home-groups.tsx:59-60`).
- **Liens dans `<main>`, après :**
  - 64 ancres, dont 63 internes et 1 externe (le lien Discord) ;
  - 29 hubs de groupe ;
  - 21 liens `/q/`.
  - Avant, selon la mesure de la ligne : 65 internes et 29 hubs. Le delta est donc -2, comme la spécification (66 puis 64 en prod, où Kpopdle ajoute 1 lien) [Suppose pour le chiffre avant].
- **Image prioritaire :** une seule, l'image du quiz du jour (`today-block.tsx:63`, `priority` et `fetchPriority="high"`, un seul `<link rel="preload" as="image">`). À 750 px de large (téléphone 390, DPR 2) :
  - AVIF 74,8 Ko ;
  - WebP 82,4 Ko ;
  - JPEG 102,4 Ko (repli des navigateurs sans WebP).

  La limite de 90 Ko est tenue pour AVIF et WebP. L'image change chaque jour avec le quiz du jour [Suppose : un autre jour peut peser plus].
- **Personnalisation :** côté client, par-dessus le HTML de la 1re visite. Un script de tête pose `data-kq-played`, `data-kq-hero`, `data-kq-cont` et `data-kq-group` avant la 1re peinture. Le slug lu en localStorage est filtré par `/^[a-z0-9][a-z0-9-]{0,80}$/` avant d'entrer dans le CSS (`group-memory.ts`). Aucune clé nouvelle pour la série, aucune série pour les invités.

## LCP et CLS de l'accueil, avant (e945de8) et après (6474158) [Verifie]

Builds de production, données réelles par le proxy en lecture seule, Chromium headless, médiane de 5 essais (`home-vitals.mjs`, `vitals-before.txt`, `vitals-after.txt`).
- **390 px :** DPR 2, CPU ralenti 4 fois, 1,6 Mbit/s, 150 ms de latence.
- **1440 px :** sans bridage.
- **État 1 :** invité, 1re visite.
- **État 2 :** visite de retour avec un groupe gardé, une partie jouée, une partie en cours et un profil de test (série 3).

| Cas | LCP avant | LCP après | CLS avant | CLS après | Élément LCP après |
|---|---|---|---|---|---|
| 390, état 1 | 4236 ms | 3688 ms (-13 %) | 0 | 0 | image du quiz du jour |
| 390, état 2 | 3680 ms | 3688 ms | 0 | 0 | image du quiz du jour |
| 1440, état 1 | 100 ms | 104 ms | 0,0001 | 0,0019 | image du quiz du jour |
| 1440, état 2 | 108 ms | 104 ms | 0,0258 | 0,0027 | image du quiz du jour |

Après, tous les CLS restent sous 0,01, très loin du seuil de 0,1 ; le CLS de 1440 état 2 baisse de 90 %. En local, Kpopdle est absent (`NET_KPOPDLE_HOME` non posé) : la page mesurée offre 2 jeux [Verifie].

## Captures après / maquette

`docs/ux-review/2026-12-14/after/home-<section>.png`, 9 fichiers (dossier ignoré par git) : header, today, groups, trending, best, new, answer, continue, corner [Verifie]. Chaque planche montre la maquette, l'avant (quand la section existait) et l'après, à 390 et 1440, états 1 et 2. Captures brutes : `~/kpq-o1/evidence/ux-2/raw/<section>/`. L'état 2 est simulé (profil de test, groupe gardé, partie 7/10), comme le dit chaque légende.

## Écarts avec la maquette

- **Police et texte :**
  - Inter remplace la police de repli de la maquette : le H1 et le sous-titre mobiles coupent autrement [Suppose, rapport de ligne].
  - En local, "0 of 2 played" et "Two free games" au lieu de 3 : Kpopdle est absent. En prod, avec le drapeau, ce sera 3 [Verifie pour le code].
- **Données réelles :** 155 groupes au lieu de 104, "1,000+" au lieu de "720+", le vrai quiz le plus joué du groupe dans le coin. Le "exemple" de la maquette n'est pas reproduit.
- **Non capturés :** la carte Kpopdle (drapeau absent en local) et la rangée KpopCards (drapeau absent).
- **Coin du groupe :**
  - Les icônes de This or that et Play live sont un éclair et un appareil, là où la maquette montre vs et tv.
  - L'avatar et le fond flou s'affichent cassés en local seulement. L'URL de la photo vient de `NEXT_PUBLIC_SUPABASE_URL` (`lib/ux-v1/a0/group-photos.ts:66-67`), qui pointe vers le proxy en local [Verifie]. En prod, c'est l'hôte réel, celui de toutes les photos de groupe du site [Suppose : non vu en prod].
- **Tailles mobiles :** les tableaux mobiles de la spécification sont ceux de la v1, que la section 4.5 remplace. La ligne a suivi les cadres v2 (Continue 116 px, coin 320 px), et 340 px pour le coin en 1440.
- **Sans JS :** chaque jeu du jour s'affiche en rangée.
- **Sur téléphone :** les rangées "Played" peuvent apparaître en cartes séparées plutôt qu'en liste jointe [Suppose].
- **Repli des groupes :** l'anneau "saved" passe par un `<style>` injecté. L'animation du repli (`::details-content`) ne joue que là où le navigateur la gère.
- **Lint :** il n'a pas tourné (voir Contrôles).

**Images cachées en 1440, restées dans le DOM en chargement différé, comme dans les cadres 1440 validés :**
- les 17 photos des puces de groupes ;
- les cartes 5 et 6 de All time best.

Aucune autre image n'est retirée.

## Décisions pour le propriétaire

1. **Couvertures typographiques.** Quand un quiz n'a pas d'image à lui, les cartes Trending et All time best montrent la photo du groupe. La maquette, elle, montre la couverture typographique (dégradé du kit, nom du groupe, mascotte). La ligne a gardé les photos, à cause de la règle "photos visibles" du 12/12. La couverture typographique n'apparaît que sans photo de groupe (`components/ux-v1/quiz-card.tsx`). Pour passer à la couverture typographique dès qu'un quiz n'a pas sa propre image, il faut un oui explicite.
2. **Marque de l'en-tête.** La mascotte de 28 px passe de `loading="eager"` à `lazy` (`components/ux-v1/brand.tsx:21`), sur les 3 sites. Le but : laisser l'image du jour seule en priorité. Elle reste dans le premier écran et se charge aussitôt, sans saut (taille fixe) [Suppose : non mesuré sur anime et hub].
3. **Format JPEG.** Le repli JPEG de l'image prioritaire pèse 102 Ko. Le passer sous 90 Ko demande une qualité plus basse, autorisée par `images.qualities` dans `next.config.ts`, un réglage partagé par les 3 sites. Non fait.
4. **Toast du hub.** Le toast de 4 s "saved on this device" sur le hub du groupe n'a pas été fait (hors lot).
5. **Drapeaux.** `NET_KPOPDLE_HOME` doit être allumé pour que Today montre ses 3 jeux et "0 of 3", et `NET_CARDS_BRIDGES` pour la rangée KpopCards au pied de la page (propriétaire seulement).

## Métrique à suivre

1. **Part des visiteurs qui lancent une partie depuis l'accueil.**
   - **Lecture aujourd'hui :** dans Vercel Web Analytics, l'événement `game_start` avec `from=home`, divisé par les visiteurs de `/`.
   - **Limite :** seul le bouton du quiz du jour porte `from=home` (`today-block.tsx:82`). Le test de chansons (`/blindtest?daily=true`, `today-block.tsx:117`), Kpopdle (autre site) et les cartes `/q/<slug>` arrivent en `direct`. La mesure sous-compte donc [Verifie].
   - **Proposition, non faite :** un marqueur en sessionStorage posé au clic sur l'accueil et lu par `readFrom()` (`lib/analytics.ts:128`, enum `FROMS` ligne 37). Les liens internes restent canoniques, sans paramètre ajouté.
2. **Taux de 2e partie.**
   - **Lecture aujourd'hui :** aucun événement ne compte les parties d'une visite. `game_complete` porte `depth`, les pages vues (`lib/analytics.ts:183`), pas un rang de partie. `analytics.gameStart` est appelé dans `components/quiz/ux-v1/quiz-run.tsx:348` [Verifie].
   - **Proposition, non faite :** un champ `run_n` (`1`, `2`, `3+`) sur `game_start`, tiré d'un compteur en sessionStorage.
   - **Comparaison :** 14 jours avant contre 14 jours après la mise en ligne.

## Poussée (propriétaire)

`o1/ux-2` contient `o1/ux-1` et `o1/kq-fix-1` [Verifie]. La pousser seule suffit : un build par site au lieu de trois.

```bash
git push origin o1/ux-2
```

Titre de PR : `UX-1 and UX-2 pixel pass and new kpopquiz.org home [deploy: kpop, anime, hub]` (anime et hub à cause des fichiers partagés d'UX-1 et de la marque de l'en-tête).
