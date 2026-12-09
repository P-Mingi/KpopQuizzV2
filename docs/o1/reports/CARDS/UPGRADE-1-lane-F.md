# CARDS-UPGRADE-1, lane F (contenu): listes candidates de photos

Branche `cards-upgrade-1-f`, coupee de 328564d. Rien n'est publie, rien n'est approuve, rien n'est ecrit en base. Le proprietaire valide dans l'admin.

## Methode

1. **Qui est adulte.** Le drapeau `locked` de `docs/design/cards/data/lot6/photos.json` (calcule au lot 6 par la regle des 18 ans, inchangee). Un membre non verrouille est "adult"; verrouille, inconnu du lot 6 ou sans Wikidata id : "excluded by the age rule". Aucune date de naissance n'est lue, derivee ou ecrite.
2. **Age a la date de la photo.** Sans date de naissance, la preuve vient des photos que le jeu detient deja : une photo qui a passe la regle des 18 ans a une date D (la sienne ou celle de son groupe) prouve que le membre etait adulte a D, donc a toute date posterieure. Un candidat n'est garde que si sa date est >= a cette preuve. Pas de preuve, date plus ancienne, pas de jour lisible, annee seule, date future : exclu. Le jour de preuve n'est ecrit nulle part.
3. **Decouverte (seul reseau).** API publique de Wikimedia Commons via `commons-io.mts` tel quel (User-Agent, 1 requete par seconde, 10 titres par requete), metadonnees seulement, aucune image ni miniature. Le membre est la categorie Commons dont l'id Wikidata est le sien (QID de `lot6/subjects.json`), plus ses sous-categories (40 max), 400 fichiers max par membre. Aucun autre site.
4. **Regles reutilisees telles quelles** (`photo-checks.ts`, `harvest-checks.ts`) : licence CC0, domaine public, CC BY, CC BY-SA, KOGL 1 (jamais NC/ND), auteur nomme, pas de demande de suppression, jpeg/png/webp, licence en revision ouverte, avertissement "droits de la personnalite" (`PERSONALITY_RIGHTS`) = candidat a decider par le proprietaire. Ajouts de la lane : fenetre >= 320 px, titre non photo (signature, logo, affiche...), fichier liste sous 2 membres ou plus = pas une photo solo, deja dans le catalogue (page ou sha1, lots 3, 6, 8), meme occasion (garde le plus grand), classement par taille et "places libres" (6 - photos detenues vivantes ou en attente).
5. Chaque candidat porte la ligne de credit de `rules.ts` (`creditLine`).

Scripts : `apps/quiz/scripts/cards/upgrade-1/` (`candidates-core.mts` pur, `harvest-candidates.mts` reseau + ecriture, `candidates-core.test.mts`). Donnees : `docs/design/cards/data/upgrade-1/{katseye,babymonster,enhypen,twice,blackpink,stray-kids,ateez,txt}.json` et `SUMMARY.md`. Par membre : statut, categorie Commons, detenu vivant / en attente, places libres, fichiers lus, candidats, candidats a decider, sortis, et pour chaque fichier la raison d'entree ou de sortie, licence, auteur, ligne de credit.

## Comptes (lus le 2026-12-09)

| Groupe | Detenu vivant / en attente | Fichiers lus | Candidats | A decider (droits, revision) | Sortis | Nouvelles cartes possibles |
|---|---|---|---|---|---|---|
| KATSEYE | 12 / 7 | 116 | 12 | 6 | 98 | 9 |
| BABYMONSTER | 11 / 4 | 23 | 3 | 0 | 20 | 3 |
| ENHYPEN | 7 / 7 | 10 | 0 | 0 | 10 | 0 |
| TWICE | 58 / 8 | 125 | 11 | 0 | 114 | 0 |
| BLACKPINK | 18 / 4 | 0 | 0 | 0 | 0 | 0 |
| Stray Kids | 23 / 24 | 18 | 0 | 0 | 18 | 0 |
| ATEEZ | 34 / 11 | 6 | 0 | 0 | 6 | 0 |
| TXT | 16 / 8 | 13 | 1 | 0 | 12 | 0 |
| Total | 179 / 73 | 311 | 27 | 6 | 278 | 12 |

"Candidats" compte les candidats propres ; la colonne suivante les candidats que le proprietaire doit trancher (6, tous KATSEYE : 1 avertissement ou revision de licence ouverte chacun). "Nouvelles cartes possibles" = min(candidats dans les places libres, places libres) par membre. Les compteurs "detenu" comptent chaque page une fois (une photo du lot 3 repetee au lot 6 n'est comptee qu'une fois).

Par membre (candidats / a decider, places libres) : Daniela 3/1 (1), Lara 3/2 (3), Manon 3/1 (1), Megan 2/1 (2), Sophia 1/1 (4), Pharita 1/0 (3), Rora 2/0 (3), Chaeyoung 1/0 (0), Dahyun 2/0 (0), Jeongyeon 4/0 (0), Tzuyu 4/0 (0), Soobin 1/0 (0). Tous les autres : 0 candidat. Le detail de chaque membre est dans `SUMMARY.md`.

Raisons de sortie (un fichier peut en avoir plusieurs) : liste sous plusieurs membres (pas solo) 123 ; deja dans le catalogue 56 ; age a la date non prouve 52 ; titre qui n'est pas une photo (signatures surtout) 52 ; trop petit 46 ; meme occasion qu'un candidat plus grand 23 ; svg 14 ; pas de date lisible 11 ; date a l'annee 7 ; video/audio 3.

Exclus par la regle des 18 ans : un membre de BABYMONSTER (sujet verrouille au lot 6). CORTIS et ILLIT : aucune carte photo, aucun fichier lu. Non couverts (hors des sujets du lot 6, donc pas de membre adulte connu) : Yoonchae (KATSEYE), et tout ancien membre.

Lecture : Commons a tres peu de photos libres de ces groupes. TWICE, Stray Kids, ATEEZ, TXT, BLACKPINK sont deja pleins (0 place libre pour la plupart) : leurs candidats ne donnent aucune carte neuve sans remplacer une photo existante. Seuls KATSEYE (9) et BABYMONSTER (3) gagneraient des cartes : 12 au total.

## Ce qui demande le regard du proprietaire

- **Miniatures : aucune n'a ete lue** (pas de oui de l'integrateur pour ce lot). Donc pour les 33 candidats (27 + 6), le nombre de personnes dans le cadre et l'apparence d'age sont a verifier : chaque candidat porte la note "need a look". Liste : les `candidates_list` des fichiers JSON (rang 1 = plus grand). Priorite : les 12 qui rempliraient une place libre (`fits_free_slots: true`).
- **Droits de la personnalite / revision de licence ouverte** : les 6 candidats `candidate_review` de KATSEYE (cf. `look`). Le proprietaire decide, comme au lot 6. Jamais de 116c.
- Photos paysage a grande taille (un cadre large, par ex. Lara 4009x3207) : plus susceptibles d'etre des photos de groupe cataloguees sous un seul membre.

## SQL 142

**Non necessaire, aucun fichier 142 ecrit.** Les listes sont des donnees a relire; ranger 33 lignes non regardees (nombre de personnes inconnu) dans la file de l'admin avant ce regard n'apporte rien et le builder du lot 6 suppose les entites, les slots et les images deja en place. Quand le proprietaire retient des photos, le chemin du lot 6 (`verify-harvest.mts` puis `gen-harvest-sql.mts`) les ingere sans changement, avec `needs_review`, jamais actives, jamais en packs.

## Portes

- `node_modules/.bin/tsc --noEmit -p .` (apps/quiz) : sortie vide, code 0.
- `vitest run src/lib/kpopcards src/lib/cards src/lib/site/contract.test.ts` (via `build-lock.sh run cu1-f-vitest`) : 112 fichiers passes, 1552 tests passes, 2 ignores.
- Tests des scripts : `../../node_modules/.bin/tsx --test scripts/cards/upgrade-1/candidates-core.test.mts` : 12 tests, 12 passes. Ils sont en `.test.mts` car vitest ne lit que `src/**`; ils couvrent aussi les donnees (aucune cle ou date de naissance, aucun tiret long/demi-cadratin/points de suspension, statut exact, licences libres).
- `git diff -U0 328564d | grep '^+' | grep -n $'\xe2\x80\x94\|\xe2\x80\x93\|\xe2\x80\xa6'` : rien.
- Garde de proprietaire (`o1-owner-guard.mjs --agent CARDS`) : verte sur tous les chemins commites.

## Demandes a ORCH

Aucune modification de fichier hors de la lane n'est demandee. Note : `catalog-sql.test.ts` n'est pas touche (pas de 142).

## Points ouverts

- 6 membres sans categorie Commons liee a leur id Wikidata, donc 0 fichier lu : Rami, Jihyo, Jennie, Jisoo, Lisa, Rose (leurs categories existent peut-etre sous un autre nom, sans lien Wikidata, par ex. celle de Lisa). Sauf Rami, ils n'ont plus de place (0 ou 1). Si le proprietaire donne les noms de categorie, une relance (cache hors depot) est immediate.
- La preuve d'age vient des photos du jeu : un membre sans photo validee (Rami) n'a aucun candidat possible tant qu'une photo ne passe pas la regle.
- Le cache des reponses Commons est hors depot : `$HOME/kpq-o1/cu1-f/cache` (metadonnees seulement); `--offline` regenere les listes sans reseau.
- Aucun processus ne tourne.
