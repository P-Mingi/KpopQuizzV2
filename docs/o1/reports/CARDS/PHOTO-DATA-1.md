# PHOTO-DATA-1 : photos des cartes, crédits et fichiers (9 décembre 2026)

**Recommandation.** Appliquer `docs/pending-migrations/cards/142-photo-data-1.sql` (après une sauvegarde, jamais entre 23:50 et 00:30 UTC). Ensuite, lancer le nettoyage du workflow de publication et supprimer à la main les 16 fichiers 2x listés en section 3.

Aucune écriture par un agent. Seules sources :
- requêtes SELECT par le connecteur sur `cards_photos`, `cards_catalog` et `cards_entities` (exception du 9 décembre) ;
- requêtes HEAD sur les fichiers publics du bucket `cards` ;
- l'API publique de Commons et de Wikidata.

## 1. Constats

### BV1-0518 (Chaeryeong, std) : confirmé

- La carte pointe vers la photo 321 : statut auto, emplacement 4, fichier Commons `18052026_ITZY_YUNA_1.png`.
- La page Commons se contredit :
  - le titre, la catégorie (« Shin Yu-na in 2026 ») et la donnée structurée « depicts » (Q60870263, Shin Yu-na) nomment Yuna ;
  - seule la description nomme Chaeryeong.
- Le sujet de l'image ne peut donc pas être garanti. Je n'ai pas cherché à reconnaître la personne sur l'image.
- La vérification de licence a été rouverte sur Commons le 25 novembre (« License review needed »), après notre contrôle du 16.
- Chaeryeong a 6 éditions en paquets, une par photo. Il n'y a pas de photo de réserve.

### Autres noms de fichier qui nomment un autre membre

Recherche sur les 1439 photos.
- **321** est le seul cas en ligne.
- **1020** (Seungkwan, `DK_SK_Serenade_1.jpg`) et **1165** (The8, `Yoon_Jeong-han,_Xu_Minghao_during_a_fan_signing_event_in_June_2017.png`) : photos de duo en attente, sans carte ni fichier. 142 les refuse.
- **218** (group:nct, approuvée) montre NCT Dream. Le sujet est inactif et n'a aucune carte : rien à corriger aujourd'hui, à revoir si NCT revient.
- Les autres signalements de la recherche automatique sont des faux positifs : syllabes de noms coréens, titres de chansons, noms de famille.

### storage_path en double : confirmé, 117 stems

- Chaque stem porte exactement deux lignes, toujours la même paire, pour le même sujet, le même emplacement et le même point focal :
  - une photo refusée le 17 novembre (fichier 119) ;
  - une photo approuvée le 18 (fichier 123, ids 1371 à 1496).
- La cause : 123 a mis la nouvelle photo dans l'emplacement libéré par la refusée, d'où le même nom de fichier.
- Les trois cas cités :

| Stem | Ligne refusée | Ligne approuvée | Carte |
|---|---|---|---|
| gaeul-ive-s2-50-30 | 447 | 1393 | BV1-0552 |
| liz-ive-s3-50-30 | 788 | 1433 | BV1-0562 |
| rei-ive-50-30 | 937 | 1447 | BV1-0568 |

- Les cartes pointent toujours vers la ligne approuvée : 0 carte sur une photo refusée, 0 doublon entre deux photos en ligne.
- **Le crédit affiché correspond au fichier montré.**
  - Les 117 fichiers 1x datent du 20 novembre : c'est la découpe de la photo approuvée, qui a remplacé l'ancienne.
  - Le crédit affiché est celui de la ligne approuvée.
- **Exception : 16 fichiers 2x datent du 17 novembre.** Ce sont encore les découpes des photos refusées.
  - Le site ne les demande pas : la photo approuvée est `small_2x`, donc sans 2x affichée.
  - Ils restent publics par leur adresse. Parmi eux figurent des photos refusées pour la règle des mineurs et deux qui ne montrent pas le sujet (un emballage, un vêtement).
  - Le nettoyage du workflow les garde, car il ne regarde que l'emplacement et le point focal. D'où la suppression à la main (section 3).
- Un stem n'a pas de 2x du tout : c'est normal.

### Fichiers de photos refusées encore publics

- 143 stems ne sont portés que par des photos refusées. 62 ont encore leurs fichiers dans le bucket :
  - 18 photos refusées pour la règle des mineurs ;
  - 3 qui ne montrent pas le sujet.
- Aucune page ne les montre. Le nettoyage du workflow de publication les propose déjà à la suppression : il suffit de le lancer et de confirmer.

### Contrôles sans anomalie

- 0 ligne dont `storage_path` diffère de son propre stem.
- 0 sha1 partagé entre deux sujets.
- 0 page Commons en ligne deux fois.
- 0 photo en attente avec un fichier.
- 0 carte sur une photo qui n'est pas en ligne.

## 2. La correction : 142-photo-data-1.sql (un bloc DO, journal, retour arrière)

### A. Photo 321 refusée, avec une note qui dit pourquoi

La règle du propriétaire du 17 novembre (119, puis 123) s'applique : 5 bonnes photos pour 6 éditions, donc l'édition la plus rare part et les photos montent d'un cran.

| Carte | Édition | Avant | Après |
|---|---|---|---|
| BV1-0518 | C | 321 | 1376 |
| BV1-0519 | U | 319 | 319 (photo de scène, inchangée) |
| BV1-0520 | R | 1376 | 320 |
| BV1-0521 | SR | 320 | 322 |
| BV1-0522 | UR | 322 | 318 |
| BV1-0523 | L | 318 | aucune : hors paquets, verrou « photo » |

- Les numéros ne changent pas.
- Une copie possédée de BV1-0523 reste dans le classeur, au cadre « New photo coming » (124). Les quatre autres cartes changent de photo pour leurs possesseurs, comme en 119.
- Le test vérifie ce plan avec `planSubject`, la fonction de 119.
- **Variante possible** : retirer seulement la C (BV1-0518 hors paquets, les autres cartes ne bougent pas). Elle déroge à la règle du 17 novembre. Je l'écris sur demande.

### B. 1020 et 1165 refusées (photos de duo)

### C. Un stem, une ligne

Les 260 photos qui ne sont pas en ligne et portent un stem rendent `storage_path`, `file_focal_x` et `file_focal_y`. Une photo refusée puis approuvée à nouveau sera découpée de nouveau, au lieu de nommer les fichiers d'une autre photo.

### Garanties du fichier

- **Journal.** `cards_photodata1_log` : RLS activé, sans policy, `service_role` seul.
- **Contrôles après écriture.** Si l'un échoue, tout le fichier est annulé : stem en double, photo refusée avec stem, carte en paquets sans photo en ligne, carte sur la photo d'un autre sujet, photo sur deux éditions.
- **Retour arrière exact.** `142-photo-data-1.rollback.sql` rend chaque ligne tant qu'elle est encore celle que 142 a écrite.
- **Indépendant de 127 à 141.** Si 141 passe avant, sa carte anniversaire ou début de Chaeryeong prend la photo de la carte standard (1376), comme 141 le prévoit.
- **Rien à découper ensuite.** Chaque photo déplacée garde ses fichiers.

### Chiffres attendus (données du 9 décembre)

- Photos : approved 351, auto 631, pending 176, rejected 281.
- Cartes en paquets : 1049.
- Stems en double : 0.
- Journal : 269 lignes.

### Preuves

- `apps/quiz/src/lib/cards/photo-data-1-sql.test.ts` : 7 tests sur PGlite.
  - le plan suit la règle ;
  - refus entre 23:50 et 00:30 ;
  - application, puis seconde exécution sans effet, puis retour arrière à l'identique ;
  - sujet modifié depuis le contrôle : laissé de côté, le reste s'applique ;
  - carte de 141 sur la photo 321 ;
  - un contrôle en échec annule tout.
- `catalog-sql.test.ts` : la liste des fichiers SQL gagne 142. La liste s'allonge, aucun contrôle n'est affaibli.

## 3. Ce qui reste au propriétaire

1. **SQL 142.** Appliquer, puis lancer les Verify de l'en-tête. Le lien brut figé est dans OWNER-TODO une fois la branche poussée.
2. **Nettoyage du bucket.** Lancer la publication des cartes (`pnpm --filter quiz owner:cards`) et taper `delete` au nettoyage.
   - Il propose les fichiers des 62 stems refusés et, après 142, ceux de `chaeryeong-itzy-s4-50-30`.
   - La liste s'affiche avant toute suppression.
3. **16 fichiers 2x à supprimer à la main.** Dans Supabase Storage, bucket `cards`, ce sont d'anciennes découpes de photos refusées, sous un stem en ligne :

```text
chaeyoung-twice-s4-50-30-2x.webp
dahyun-twice-50-30-2x.webp
dahyun-twice-s3-50-30-2x.webp
jay-b-got7-s2-50-30-2x.webp
jinsoul-loona-s2-50-30-2x.webp
joshua-seventeen-s2-50-30-2x.webp
kazuha-le-sserafim-s5-50-30-2x.webp
san-ateez-50-30-2x.webp
san-ateez-s2-50-30-2x.webp
tzuyu-twice-s2-50-30-2x.webp
vernon-seventeen-50-30-2x.webp
vernon-seventeen-s2-50-30-2x.webp
vernon-seventeen-s4-50-30-2x.webp
yeonjun-txt-s2-50-30-2x.webp
youngjae-got7-s4-50-30-2x.webp
yugyeom-got7-s2-50-30-2x.webp
```

## 4. Pour que ça ne revienne pas (lots à part, sur décision)

- **Les 2x orphelins.** Le stem ne dépend que du sujet, de l'emplacement et du point focal. Avec 142, une ligne refusée n'a plus de stem, donc plus de doublon en base. Mais une nouvelle photo `small_2x` laisse en place le 2x de l'ancienne. Deux pistes dans le code de publication :
  - supprimer le 2x d'une photo `small_2x` ;
  - ou mettre l'id de la photo dans le stem.
- **Les licences rouvertes.** La licence de 321 a été rouverte sur Commons après notre contrôle. Piste : relancer la vérification Commons (verify-harvest) sur les photos en ligne.

Notes et données brutes de la vérification : `/Users/louis/kpq-o1/notes/photo-data-1/` (hors dépôt).
