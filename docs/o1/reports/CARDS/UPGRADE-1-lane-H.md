# CARDS-UPGRADE-1, lane H : rapport (docs : FAQ, aide, Terms, page du propriétaire)

Branche `cards-upgrade-1-h`, coupée de 9dde970 (branche train : contrat, patchs ADS, lanes B, C, D, F fusionnées). Locale, jamais poussée.
Lane A lue sur `cards-upgrade-1-a` à la tête `976a0eb` (SQL 131 à 138 finaux à ce commit ; les routes serveur de A sont encore en cours).

## 1. Ce qui a été fait

| Livrable | Fichier |
|---|---|
| Page du propriétaire, en français : sauvegarde, SQL 131 à 138 (puis 141), fusion, `CARDS_DEMO_SECRET`, interrupteur push, six drapeaux un par un avec vérifications, conversion unique, photos de la lane F, captures de la lane E | `docs/o1/reports/CARDS/OWNER-CARDS-UPGRADE.md` |
| FAQ de l'aide : lignes rendues fausses ou incomplètes par le lot, nouvelles règles, derrière les drapeaux quand elles en dépendent | `apps/quiz/src/components/cards/cards-faq.tsx` |
| Données de l'aide (API et mock) : mêmes règles, mêmes textes (une seule source) | `apps/quiz/src/lib/kpopcards/help-data.ts` |
| Test des nouvelles lignes (nouveau fichier, voir 6) | `apps/quiz/src/components/cards/cards-faq-upgrade.test.ts` |
| `help-demo.tsx`, `app/sites/[site]/terms/page.tsx`, `app/(site)/terms/page.tsx` | lus, aucune ligne fausse, non modifiés (voir 3 et 4) |

## 2. Chaque ligne changée (avant, après, pourquoi)

Tous les chiffres viennent des constantes (`rules.ts` : `CRAFT_COST`, `SHARDS` ; `upgrade-contract.ts` : `FULL_ART_GUARANTEE_PACKS`, `COPY_SHARDS`, `MY_GROUP`, `WELCOME_GIFTS`, `WAIT_GAME`, `INVITE` ; `contract.ts` : `KC`). Aucun nombre tapé dans un texte.
Ligne « sans drapeau » : suit le SQL (contrat 6.4), toujours là. Ligne « avec drapeau » : visible seulement quand le drapeau est effectif (lu par `upgradeFlags()` sur le serveur ; `CardsFaq` prend `flags`, défaut `upgradeFlags()`).

| # | Où | Avant | Après | Pourquoi |
|---|---|---|---|---|
| 1 | FAQ « How do the odds work? » (sans drapeau) | rien sur le Full Art | ajoute « Full Art guarantee. Every 100th pack since your last pack with a Full Art card has a Full Art card as its fifth card. It is a Full Art card you wished for and do not own, if there is one, else one you are missing, else any. Crafting a card does not move the count. » | 132 : la garantie suit le SQL ; 6.4 dit que la FAQ et l'aide la disent avec le SQL |
| 2 | FAQ « What are shards? » (sans drapeau) | « You can also craft a card you're missing: Standard 200, ... Gold 3200. Full Art only comes from packs. » (liste figée sur 5 raretés) | « A card you are missing can be crafted with free shards: <prix de CRAFT_COST pour chaque rareté qui a un prix>. Shards from ads never craft. » La phrase « Full Art only comes from packs » ne reste que si `CRAFT_COST.L` n'existe pas | 133 : les prix tombent, le Full Art devient fabricable. Les prix sont lus de `CRAFT_COST`, donc la ligne est vraie avant et après la fusion de la lane A. Les shards libres seuls fabriquent (déjà vrai pour les shards de pub, maintenant dit) |
| 3 | FAQ « What are shards? » (AUTO_SHARDS) | « Extra copies become shards when you recycle them: ... » | « A copy of a card you already own turns into shards when you open it: Standard 1, ... Full Art 80. » | avec la conversion à la révélation, « quand vous recyclez » serait faux. Sans drapeau, la phrase d'aujourd'hui reste |
| 4 | FAQ, nouvelle question « What happens to my extra copies? » (AUTO_SHARDS) | n'existait pas dans la FAQ | conversion à l'ouverture, valeurs par édition, copies d'un pack ouvert avec des shards de pub = shards de pub, carte verrouillée garde ses copies, conversion unique relue, ce qu'on laisse reste et peut être recyclé | décision 7 |
| 5 | FAQ, nouvelles questions « What is My group? », « What is the welcome week? », « What is Play while you wait? » (RHYTHM) | n'existaient pas | règles lues de `MY_GROUP`, `WELCOME_GIFTS` (somme des paquets et des shards), `WAIT_GAME` | décision 5, semaine d'accueil, jeu d'attente |
| 6 | FAQ, nouvelle question « How do I invite a friend? » (INVITES) | n'existait pas | lien unique, 50 amis par lien, 3 nouveaux liens par jour, récompense de 1 pack chacun (compte de 48 h au plus, 10 fois au plus), la page du lien montre le pseudo et 3 cartes, pas de chat | lien d'invitation (D-14) |
| 7 | Aide (`help-data.ts`) « Shards » | « Extra copies recycle into shards. 50 shards open a pack, and a card you miss can be crafted. » | texte selon AUTO_SHARDS, plus les prix de fabrication (mêmes constantes) | mêmes raisons que 2 et 3 ; l'aide n'avait aucun prix |
| 8 | Aide, nouvelle étape « Full Art guarantee » (sans drapeau) | n'existait pas | même phrase que 1 (`fullArtGuaranteeText`) | 6.4 |
| 9 | Aide « What happens to my extra copies? » (AUTO_SHARDS) | « You can recycle them into shards. One copy of every card stays, ... » | texte de la conversion automatique (même fonction que 4) | « recycle » est faux avec le drapeau |
| 10 | Aide « How do I add a friend? » (INVITES) | « Make a one-time code in the Ranking tab ... expires after 24 hours. » | texte du lien d'invitation (même fonction que 6) | D-15 : l'écran montre le lien à la place du code |
| 11 | Aide, 3 questions « What is My group? », « What is the welcome week? », « What is Play while you wait? » (RHYTHM) | n'existaient pas | mêmes textes que 5 | décision 5 |

Lignes lues et laissées telles quelles (vraies avant et après) :
- « Is it free? » (pas d'achat, quelques pubs), « Why are there ads? » (déjà réécrite par les patchs ADS : 50 shards, plafond par jour, jamais devant un pack), l'âge (« KpopCards is for players aged 15 and up. », gardée, testée), notifications, photos, écran d'accueil.
- « Is there crypto, NFTs or a marketplace? » : « there is no market and no auction ». L'échange et l'hôtel des ventes sont en pause, ce lot n'y touche pas : la ligne reste vraie. Elle ne l'est plus le jour où l'échange sort : voir points ouverts.
- `help-demo.tsx` : « No account yet? Open one demo pack. Sign in with your Bunnyverse account to keep the 5 cards. » reste vrai.
- Avec les six drapeaux éteints, l'aide garde ses 11 questions et ses 3 étapes (le test existant le vérifie sans changement). Les lignes 1, 2, 7 et 8 changent le texte de l'aide même drapeaux éteints : c'est voulu (6.4, elles disent des règles du SQL). Le test `upgrade-flags-off.test.ts` n'épingle pas l'aide.

## 3. Terms : ce qui change pour la recherche

Rien. Les deux fichiers de ma ligne sont `app/(site)/terms/page.tsx` (Terms de kpopquiz.org, quiz seulement) et `app/sites/[site]/terms/page.tsx` (Terms d'OtakuQuiz, et l'aiguillage vers `HubTerms` pour bunnyverse.org). Ni l'un ni l'autre ne parle de KpopCards, de marché, d'échange, de pub ni de copies : aucune ligne n'est rendue fausse par le lot (les deux disent « We do not charge for any features », toujours vrai ; l'âge de 15 ans est inchangé). Titre, description, canonical, robots, date « Last updated » : inchangés. Aucun nombre de mots, aucun lien, aucun balisage ne bouge : rien à signaler à IndexNow ni au sitemap.

Les lignes de Terms de bunnyverse.org qui parlent de KpopCards sont dans `components/hub/legal/hub-legal-pages.tsx`, hors de ma ligne. Je n'y ai pas touché ; voir la demande 1.

## 4. Valeurs copiées de la lane A (tête `cards-upgrade-1-a` = `976a0eb`)

Dans `OWNER-CARDS-UPGRADE.md`, les lignes Verify de chaque fichier sont extraites mécaniquement de `git show cards-upgrade-1-a:docs/pending-migrations/cards/<fichier>.sql` (aucune frappe à la main). Les md5 qui y figurent :

| Fichier | md5 (corps replié) | Ce que c'est |
|---|---|---|
| 131 | `839fd2896f7e9659c9687c3e569fe741` | les 10 fonctions de 131 (agrégat) |
| 132 | `dab1e35d8f17c6bff5b6a0e0cb096128` (lane K ; avant `92972792fb92bae5e4624c8806dd74f3`, puis `c4e68bbf2391a938d9403c6c5b9d4a73` après la lane A) | `cards_open` à 12 arguments |
| 133 | `69b2286748dce0a459320e93936102fc` | `cards_craft` de 133 |
| 134 | `31dc3d72a250c3ff0cd4224672ffed4c` | `cards_convert_preview` et `cards_convert` (agrégat) |
| 134 | `6f1306476880efe6e5ddbd56c668f9ec` | `cards_recycle` de 127, inchangé |
| 135 | `9219b937f388aefb401c728ced7242b9` | les 2 fonctions (agrégat) |
| 136 | `d52c3a111db7408b4977ae18de013420` (lane K ; avant `592c29aaf9827b535bf8e7ee11de2948`) | les 2 fonctions (agrégat) |
| 137 | `48e772d3735c33d1b91410957a8f3913` (lane K ; avant `ed72175f738946fb27dd9593e0ab25c1`) | les 5 fonctions (agrégat) |
| 138 | `d8c4f04e5c90bb6432f64b7ce00a9bf2` | `cards_wish` de 138 |
| 138 | `77e42050f22151af8e734ae94c958577` | les 4 autres fonctions (agrégat) |

(Les md5 de garde du corps remplacé, 3c16d8a0..., da2772fe..., ea8e4cc6..., 50d2438f..., sont dans les en-têtes, pas dans les lignes Verify de la page.) Si A change un fichier plus tard, ORCH relance l'extraction et rafraîchit cette page à l'intégration. Le script d'extraction n'est pas commité (il était dans le dossier temporaire) : la commande est `git show cards-upgrade-1-a:docs/pending-migrations/cards/<n>.sql | grep '^-- Verify:'`.

## 5. Portes

- `node_modules/.bin/tsc --noEmit -p .` (apps/quiz) : propre.
- `vitest run src/components/cards src/lib/kpopcards src/lib/cards src/lib/site/contract.test.ts src/app/sites --testTimeout=60000` (via `build-lock.sh run cu1-h-vitest2`) : 157 fichiers, 2191 tests verts, 2 ignorés (déjà ignorés avant). Dedans : `upgrade-flags-off.test.ts`, `cards-lot3-ui.test.ts`, `cap5-texts.test.ts`, `week1-ui.test.ts`, `dup-texts.test.ts`, `cards-faq-upgrade.test.ts` (8), les tests des pages Terms sous `src/app/sites` (`hub-legal-pages.site.test.ts`).
- `git diff -U0 9dde970 | grep '^+' | grep -n $'\xe2\x80\x94\|\xe2\x80\x93\|\xe2\x80\xa6'` : vide (relancé juste avant le commit).

## 6. Tests

- Modifié exprès : aucun test existant (aucune ligne épinglée par un test n'a changé de texte avec les drapeaux éteints : « Standard 200 ... Gold 3200 » est toujours le texte tant que la lane A n'est pas fusionnée ; avec A fusionnée, la ligne devient « Standard 100, ... Gold 1500, Full Art 6400 » et le test `cards-lot3-ui.test.ts` de A, déjà mis à jour sur sa branche, la contient encore comme sous-chaîne).
- Nouveau : `components/cards/cards-faq-upgrade.test.ts` (8 tests) : l'aide sans drapeau (11 questions, rien d'un drapeau), la garantie Full Art et les prix toujours là et lus des constantes, chaque drapeau n'ajoute que ses lignes, aucun tiret long ni points de suspension, l'âge gardé. Ce fichier est hors des lignes du tableau 8 du contrat (c'est un test nouveau de mes propres lignes) : ORCH tranche s'il le garde.
- `upgrade-flags-off.test.ts` : vert, non touché, jamais `-u`.

## 7. Demandes à ORCH (diffs exacts)

1. `apps/quiz/src/components/hub/legal/hub-legal-pages.tsx` (Terms de bunnyverse.org, hors de ma ligne), à appliquer quand NET_CARDS_INVITES s'allume. Deux lignes deviennent incomplètes avec le lien d'invitation (rien n'est faux tant que INVITES est éteint). Le test `app/sites/[site]/hub-legal-pages.site.test.ts` et `lib/privacy` peuvent épingler ces lignes : à relire à ce moment-là.
   ```diff
   -        <li>You can add friends with a one-time code. There is no chat. Do not use a code to bother another player.</li>
   +        <li>You can add friends with a one-time code or an invite link. There is no chat. Do not use a code or a link to bother another player.</li>
   ```
   et section 3, après « Your wishlist is shown to your friends only. » :
   ```diff
   +        The page of your invite link shows your nickname and up to three of your cards to anyone who has the link.
   ```
   Le reste de la section 4 reste vrai (« Extra copies of a card become shards, and shards can craft a card you are missing » l'est avant et après ; « bonuses » couvre le pack du groupe, la semaine d'accueil et la récompense d'invitation).
2. `apps/quiz/src/lib/kpopcards/mock-api.ts` (lane A), pour que l'aide du mode fixture suive `?kcflags=` : `helpData()` lit `upgradeFlags()` de l'environnement ; le mock devrait passer ses drapeaux.
   ```diff
   -    async help() { return helpData(); },
   +    async help() { return helpData(flags); },
   ```
   (avec `flags` les drapeaux du mock). Sans cette demande, l'aide du mock reste celle des drapeaux éteints : sans conséquence en production.
3. `apps/quiz/src/lib/kpopcards/server.ts` : `export const help = () => helpData();` est correct tel quel (lit l'environnement à chaque requête).

## 8. Points ouverts

- La page d'aide est construite au build (comme missions, odds, credits) : un drapeau ne change l'aide qu'après le redéploiement, que chaque étape de la page du propriétaire demande déjà.
- Le jour où l'échange ou l'hôtel des ventes sort, trois lignes deviennent fausses et sont à réécrire d'abord : FAQ « Is there crypto, NFTs or a marketplace? » (« there is no market and no auction »), Terms de bunnyverse.org section 4 (« there is no market »), `lib/kpopcards/seo.ts` ligne « There is no market and no auction » ; et la bannière « No money, no market » de `components/cards-bridge/cards-banner.tsx` et `lib/site/root-files.ts`. Texte proposé par C4 : « Can I trade? Only with friends you added by code, one card for one card of the same edition. Cards never cost money and can't be sold. » Hors lot (paused).
- Les questions de la lane E (types de cartes) et de la collection (toploaders, liste de souhaits) ne sont pas dans la FAQ : la lane E n'a pas encore livré ses règles ; ajouter une ligne quand elle les fixe.
- `141-new-types.sql` : la page du propriétaire a une section vide qui attend ses lignes Verify. ORCH les ajoute quand la lane E a fini.
- Aucune vérification en production n'a été faite (aucun connecteur). Les vérifications de la page du propriétaire sont tirées des rapports des lanes B, C, D, F et du contrat.
- Rien ne tourne.
