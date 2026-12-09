# CARDS-UPGRADE-1, lane C : rapport

Branche `cards-upgrade-1-c` (coupée de 54819be, A0 6226696 fusionné). Écrans du rythme, lobby téléphone, invitations, image de partage.
Tout est derrière `NET_CARDS_RHYTHM` et `NET_CARDS_INVITES` : drapeaux éteints, l'écran d'aujourd'hui est inchangé (épinglé par `upgrade-flags-off.test.ts`, non touché).

## 1. Ce qui a été fait, point par point

| Périmètre (CONTRACT 9, lane C) | Fait | Fichiers |
|---|---|---|
| Section B côté écran : choix du groupe et épingle | `GroupPicker` (recherche, `kcu.group()`), carte "My group" : bouton du pack de groupe (`kcPath.open('group')`), ligne et barre du Starter set, noms manquants, bouton de réclamation, lien vers le classeur du groupe, "Change group" ou la date de déblocage | `rhythm-group.tsx` |
| Objectif de départ | "Starter set: k of n. Finish it for 2 packs." (texte UPGRADE_COPY), réclamation par `starterClaim` | `rhythm-group.tsx`, `rhythm-view.ts` |
| Semaine d'accueil | 7 points, "Day 3 of 7. Come back any day for gift 4.", bouton "Take gift N" (`welcomeClaim`), carte masquée une fois finie | `rhythm-welcome.tsx` |
| "Your next packs" | Liste dans l'ordre du serveur (Pack of the day, pack de groupe, Next free pack, Stack full again, Bonus pack), heures en heure locale (Today / Tomorrow / jour), "Ready now" avec bouton Open seulement quand c'est prêt. Montrée seulement quand la pile est vide | `rhythm-today.tsx` (`RhythmNext`) |
| "Play while you wait" | Manche de 10 s, photo floue (un `img`, pas `CardFront` : le nom n'est pas dans le DOM), 4 réponses, "Show the answer" au délai, "Skip"; seulement en bas de pile; le serveur décide tout | `rhythm-wait.tsx` |
| Lobby téléphone | Premier écran = pack, Open, une ligne de minuteur, pack du jour (et pack de groupe). Puces, indice, semaine d'accueil, groupe, compteurs : sous le pli | `rhythm-today.tsx`, `rhythm-lobby.tsx`, `cards-rhythm.css`, `lobby-view.tsx` |
| Open all dès 2 packs, compteur Full Art | `openAllCount` (2 à 5, "Open all (N)", "Open 5" au-dessus de 5), `goOpen(kind, packs)` vers `kcPath.open(theme, packs)`; puce Full Art et ligne "Full Art guaranteed in N packs" | `rhythm-view.ts`, `lobby-view.tsx` |
| POST de la zone depuis kc-shell | `useZonePost`, une fois par visite (garde sessionStorage) | `rhythm-zone.ts`, `kc-shell.tsx` |
| Carte d'invitation et page `/kpopcards/add/[code]` | `RhythmInviteCard` (lien lecture seule, Copy link, Share, New link, Turn off, compteurs). Page serveur : 404 si INVITES éteint ou code invalide, noindex. Visiteur : "Open a free pack" (démo) puis "Sign in to add X"; le code attend dans le navigateur (`kc:invite-pending`) et l'amitié se fait à la connexion | `rhythm-invite.tsx`, `rhythm-invite-landing.tsx`, `rhythm-zone.ts`, `add/[code]/page.tsx` |
| Règle du panneau amis (`friendsPanelOn`) | Utilisée dans le lobby (boîte Friends) et dans le dialogue `friends-panel.tsx` : avec INVITES la carte "Your invite link" remplace "Your code" | `lobby-view.tsx`, `friends-panel.tsx` |
| Image de partage `/api/cards/share/[n]` | PNG 1080x1920 (`f=story`, défaut) ou 1200x630 (`f=og`); 404 hors build, NET_CARDS éteint, INVITES éteint, lancement privé, carte absente, Standard ou autre édition que Gold et Full Art, format inconnu; aucun pseudo, aucune session, aucun client base | `share/[n]/route.tsx` |
| Ligne "Bonus pack ready" | Capturée avec `?kcup=bonus` (voir preuves) | Playwright |

Décisions et points de la critique tenus : pas de signal de pression (heures simples, aucun compte à rebours, aucun "last chance" ni perte de série, vérifié par test); le serveur décide du jeu d'attente, du pack de groupe, des cadeaux et de la récompense d'invitation; aucun tiret long, demi-cadratin ni points de suspension dans les textes (test et grep); le CSS est borné à `.bvc` et `.kcu-rhythm` dans `styles/cards/cards-rhythm.css` (le layout est à la lane A).
Retouche faite pendant les preuves : en bas de pile, "Your next packs" liste déjà les packs, donc le bloc du haut ne garde que la ligne de minuteur (`timerOnly`), et "Play while you wait" ne s'affiche qu'en bas de pile.

## 2. Tests et portes

- `tsc --noEmit -p .` : propre.
- `vitest run src/lib/kpopcards src/lib/cards src/app/api/cards src/lib/site/contract.test.ts src/components/cards --testTimeout=60000` : 144 fichiers, 2141 tests verts, 2 ignorés (déjà ignorés avant). Un premier passage sous forte charge avait donné 4 timeouts, verts relancés seuls.
- Nouveaux : `rhythm-view.test.ts` (20 tests), `rhythm-ui.test.ts` (17 tests, par drapeau), `share.route.test.ts` (8 tests : 404, PNG 1080x1920 et 1200x630, aucun pseudo). `upgrade-flags-off.test.ts` vert.
- Playwright (390 et 1280, mouvement réduit, axe) : 95 sur 95. L'en-tête global du hub (`.ux-brand`, `.ux-sw-btn`) est exclu d'axe : son contraste est celui du site, hors lane C.
- Grep tirets/points de suspension sur le diff : vide.

## 3. Tests existants modifiés exprès

Un : `components/cards/cards-landing.test.ts`, le décompte des pages noindex passe de 10 à 11 (la page `/kpopcards/add/[code]` demandée par le lot), et la liste en commentaire l'inclut. La vérification `robotsFor(false)` sur chaque page, nouvelle comprise, reste entière. À confirmer par ORCH. `upgrade-flags-off.test.ts` et les pins HTML de `__cards_upgrade_off__/` sont intacts et verts.

## 4. Ordre d'activation (CONTRACT 6.2)

1. `NET_CARDS_RHYTHM` (indépendant).
2. `NET_CARDS_INVITES` en premier pour les amis.
3. `NET_CARDS_SOCIAL_HIDDEN` éteint seulement après INVITES allumé : tant que SOCIAL_HIDDEN est allumé, `friendsPanelOn` ne montre la boîte Friends qu'avec INVITES; l'éteindre avant INVITES rendrait la saisie de code manuel au public sans la carte de lien.

## 5. Demandes à ORCH (diffs exacts)

1. **Preuves** : le garde de propriété refuse `docs/proofs/CARDS-UPGRADE-1-C/**` (28 fichiers, non stagés, présents sur disque dans le worktree). ORCH est prié de les commiter (ou d'étendre OWNERSHIP.json pour CARDS).
2. **`invitePeek`** : `app/sites/[site]/(hub)/kpopcards/add/[code]/page.tsx` a un `readPeek` provisoire (fixture : `{valid:true, nickname:'mingi', cards:[]}`, sinon `valid:false`). Quand `lib/kpopcards/server-upgrade.ts` existe :
   ```diff
   -async function readPeek(code: string): Promise<InvitePeek> {
   -  if (cardsFixtureOn()) return { code, valid: true, nickname: 'mingi', cards: [] };
   -  return { code, valid: false, nickname: null, cards: [] };
   -}
   +import { invitePeek } from '@/lib/kpopcards/server-upgrade';
   +const readPeek = (code: string): Promise<InvitePeek> => invitePeek(code);
   ```
3. **`ranking-view.tsx` (lane D)**, ligne 78 : la partie "panneau amis" doit suivre `friendsPanelOn(socialHidden, useUpgrade())`; le classement "Everyone" garde `socialHidden` seul.
4. Boutons de partage (utiliser `shareImagePath(n, 'story'|'og')` de `rhythm-view.ts`) : résumé v7 (lane B) et page carte (lane D); épingle du groupe dans la page collection (lane D).
5. Page d'ouverture (lane B) : doit lire `?packs=2..4` et `/open/group`.

## 6. Points ouverts

- `readPeek` est provisoire (demande 2); la page ne montre aucune carte de l'invitant tant qu'il n'est pas branché.
- La fixture n'a aucune carte Full Art : la route de partage est prouvée en test unitaire (PNG des deux formats, IHDR lu) mais pas en capture visuelle navigateur.
- Hauteur du premier écran téléphone : mesurée à 844 px de haut (iPhone 390x844) : le pack du jour et le pack de groupe finissent à 830 px. Sur un écran plus court, le pack de groupe passe sous le pli (le minuteur et le pack du jour restent dedans jusqu'à 774 px).
- Le grand lobby (1280) montre les puces et le texte d'aide comme avant.
- Les captures utilisent le mock A0 (`?kcup=`, `?kcflags=`); aucune base réelle n'a été touchée.
