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
   - Ou à la main, avec les noms exacts : section 5.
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

## 5. Supprimer à la main les fichiers des 62 stems refusés et de la photo 321 (après SQL 142)

C'est la voie à la main, à la place du nettoyage du workflow (section 3, point 2) : l'un ou l'autre, pas les deux. Les noms viennent de requêtes HEAD sur les fichiers publics du bucket `cards` le 9 décembre (16 noms possibles par stem : `-1x`, `-2x`, et les moitiés, tiers et panoramas), et la liste des photos en ligne de l'export du même jour. Aucune lecture de la base n'a été refaite.

En tout : 63 stems (les 62 refusés et `chaeryeong-itzy-s4-50-30`), 117 fichiers à supprimer, en 50 recherches. Les 18 stems de la règle des mineurs sont dans les recherches 1 à 17, à faire en premier.

**Quand.** Après SQL 142 et ses Verify, jamais avant : tant que 142 n'est pas appliqué, la carte BV1-0518 affiche encore les fichiers de `chaeryeong-itzy-s4-50-30`.

**Étape 0, le contrôle (SQL Editor, lecture seule).** Il dit qu'aucune photo ne porte plus ces stems. Attendu : 0 ligne. S'il rend une ligne, arrête-toi et dis-le moi.

```sql
select id, status, storage_path from public.cards_photos where storage_path = any (array['ahyeon-babymonster-50-30', 'asa-babymonster-50-30', 'beomgyu-txt-s5-50-30', 'daesung-bigbang-50-30', 'daniela-katseye-50-30', 'dino-seventeen-s2-50-30', 'ej-team-s2-50-30', 'eunchae-le-sserafim-50-30', 'gahyun-dreamcatcher-s3-50-30', 'hongjoong-ateez-s2-50-30', 'hyungwon-monsta-x-s3-50-30', 'i-m-monsta-x-s5-50-30', 'jay-park-s5-78-40', 'jinsoul-loona-s5-50-30', 'jisoo-blackpink-50-30', 'jisoo-blackpink-s3-50-30', 'jiu-dreamcatcher-s6-50-30', 'jiwoong-zerobaseone-s5-50-30', 'joohoney-monsta-x-s6-50-30', 'joshua-seventeen-s3-50-30', 'jungwon-enhypen-s2-50-30', 'k-team-s2-50-30', 'k-team-s3-50-30', 'k-team-s4-50-30', 'k-team-s5-50-30', 'k-team-s6-50-30', 'katseye-50-50', 'kihyun-monsta-x-50-30', 'kim-lip-loona-s5-50-30', 'lara-katseye-s3-50-30', 'lay-exo-s3-50-30', 'manon-katseye-s3-50-30', 'megan-katseye-s3-50-30', 'mingi-ateez-s2-50-30', 'mingi-ateez-s3-50-30', 'mj-astro-s4-50-30', 'nicholas-team-50-30', 'rora-babymonster-50-30', 'sakura-le-sserafim-s6-50-30', 'seonghwa-ateez-50-30', 'seonghwa-ateez-s2-50-30', 'shownu-monsta-x-50-30', 'shownu-monsta-x-s2-50-30', 'siyeon-dreamcatcher-s3-50-30', 'suhyun-akmu-s5-50-30', 'suhyun-akmu-s6-50-30', 'sunghoon-enhypen-s3-50-30', 'taeyang-50-30', 'taeyang-s5-50-30', 'taeyang-s6-50-30', 'tzuyu-twice-s4-50-30', 'vernon-seventeen-s6-50-30', 'wonhee-illit-s2-50-30', 'wonhee-illit-s3-50-30', 'wooyoung-ateez-s2-50-30', 'yeojin-loona-50-30', 'yeosang-ateez-50-30', 'yoohyeon-dreamcatcher-s3-50-30', 'yoohyeon-dreamcatcher-s5-50-30', 'yuha-hearts2hearts-50-30', 'yunho-ateez-s2-50-30', 'yves-loona-50-30', 'chaeryeong-itzy-s4-50-30']);
```

**Étape 1, pour chaque recherche ci-dessous.** Supabase, Storage, bucket `cards`.
1. Tape la recherche dans le champ de recherche du bucket.
2. Coche exactement les fichiers « À supprimer », puis supprime-les.
3. Les fichiers « À garder » sont ceux de photos en ligne : ne les coche pas. Si la recherche montre un fichier qui n'est dans aucune des deux listes, ne le touche pas et dis-le moi.

**Étape 2, la vérification.** Dis-moi quand c'est fait : je refais les requêtes HEAD sur les 117 noms (attendu : plus aucun en 200) et sur les fichiers à garder (attendu : tous en 200).

### A. Les recherches qui portent une photo refusée pour la règle des mineurs (en premier)

**1. Recherche `ahyeon-babymonster-`** : `ahyeon-babymonster-50-30` (règle des mineurs).

À supprimer (2) :

```text
ahyeon-babymonster-50-30-1x.webp
ahyeon-babymonster-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
ahyeon-babymonster-s2-50-30-1x.webp
ahyeon-babymonster-s2-50-30-2x.webp
ahyeon-babymonster-s4-50-30-1x.webp
ahyeon-babymonster-s4-50-30-2x.webp
```

**2. Recherche `asa-babymonster-`** : `asa-babymonster-50-30` (règle des mineurs).

À supprimer (2) :

```text
asa-babymonster-50-30-1x.webp
asa-babymonster-50-30-2x.webp
```

À garder (2, photos en ligne) :

```text
asa-babymonster-s2-50-30-1x.webp
asa-babymonster-s2-50-30-2x.webp
```

**3. Recherche `daniela-katseye-`** : `daniela-katseye-50-30` (règle des mineurs).

À supprimer (2) :

```text
daniela-katseye-50-30-1x.webp
daniela-katseye-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
daniela-katseye-s3-50-30-1x.webp
daniela-katseye-s4-50-30-1x.webp
daniela-katseye-s5-50-30-1x.webp
daniela-katseye-s5-50-30-2x.webp
```

**4. Recherche `dino-seventeen-`** : `dino-seventeen-s2-50-30` (règle des mineurs).

À supprimer (1) :

```text
dino-seventeen-s2-50-30-1x.webp
```

À garder (1, photos en ligne) :

```text
dino-seventeen-50-30-1x.webp
```

**5. Recherche `eunchae-le-sserafim-`** : `eunchae-le-sserafim-50-30` (règle des mineurs).

À supprimer (2) :

```text
eunchae-le-sserafim-50-30-1x.webp
eunchae-le-sserafim-50-30-2x.webp
```

À garder (3, photos en ligne) :

```text
eunchae-le-sserafim-s2-50-30-1x.webp
eunchae-le-sserafim-s2-50-30-2x.webp
eunchae-le-sserafim-s3-50-30-1x.webp
```

**6. Recherche `gahyun-dreamcatcher-`** : `gahyun-dreamcatcher-s3-50-30` (règle des mineurs).

À supprimer (2) :

```text
gahyun-dreamcatcher-s3-50-30-1x.webp
gahyun-dreamcatcher-s3-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
gahyun-dreamcatcher-50-30-1x.webp
gahyun-dreamcatcher-50-30-2x.webp
gahyun-dreamcatcher-s2-50-30-1x.webp
gahyun-dreamcatcher-s2-50-30-2x.webp
```

**7. Recherche `jiu-dreamcatcher-`** : `jiu-dreamcatcher-s6-50-30` (règle des mineurs).

À supprimer (2) :

```text
jiu-dreamcatcher-s6-50-30-1x.webp
jiu-dreamcatcher-s6-50-30-2x.webp
```

À garder (10, photos en ligne) :

```text
jiu-dreamcatcher-50-30-1x.webp
jiu-dreamcatcher-50-30-2x.webp
jiu-dreamcatcher-s2-50-30-1x.webp
jiu-dreamcatcher-s2-50-30-2x.webp
jiu-dreamcatcher-s3-50-30-1x.webp
jiu-dreamcatcher-s3-50-30-2x.webp
jiu-dreamcatcher-s4-50-30-1x.webp
jiu-dreamcatcher-s4-50-30-2x.webp
jiu-dreamcatcher-s5-50-30-1x.webp
jiu-dreamcatcher-s5-50-30-2x.webp
```

**8. Recherche `kihyun-monsta-x-`** : `kihyun-monsta-x-50-30` (règle des mineurs).

À supprimer (2) :

```text
kihyun-monsta-x-50-30-1x.webp
kihyun-monsta-x-50-30-2x.webp
```

À garder (2, photos en ligne) :

```text
kihyun-monsta-x-s2-50-30-1x.webp
kihyun-monsta-x-s2-50-30-2x.webp
```

**9. Recherche `lay-exo-`** : `lay-exo-s3-50-30` (règle des mineurs).

À supprimer (2) :

```text
lay-exo-s3-50-30-1x.webp
lay-exo-s3-50-30-2x.webp
```

À garder (5, photos en ligne) :

```text
lay-exo-50-30-1x.webp
lay-exo-50-30-2x.webp
lay-exo-s2-50-30-1x.webp
lay-exo-s4-50-30-1x.webp
lay-exo-s4-50-30-2x.webp
```

**10. Recherche `rora-babymonster-`** : `rora-babymonster-50-30` (règle des mineurs).

À supprimer (2) :

```text
rora-babymonster-50-30-1x.webp
rora-babymonster-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
rora-babymonster-s2-50-30-1x.webp
rora-babymonster-s2-50-30-2x.webp
rora-babymonster-s3-50-30-1x.webp
rora-babymonster-s3-50-30-2x.webp
```

**11. Recherche `shownu-monsta-x-`** : `shownu-monsta-x-50-30` (règle des mineurs), `shownu-monsta-x-s2-50-30` (règle des mineurs).

À supprimer (4) :

```text
shownu-monsta-x-50-30-1x.webp
shownu-monsta-x-50-30-2x.webp
shownu-monsta-x-s2-50-30-1x.webp
shownu-monsta-x-s2-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
shownu-monsta-x-s3-50-30-1x.webp
shownu-monsta-x-s3-50-30-2x.webp
shownu-monsta-x-s4-50-30-1x.webp
shownu-monsta-x-s4-50-30-2x.webp
```

**12. Recherche `siyeon-dreamcatcher-`** : `siyeon-dreamcatcher-s3-50-30` (règle des mineurs).

À supprimer (2) :

```text
siyeon-dreamcatcher-s3-50-30-1x.webp
siyeon-dreamcatcher-s3-50-30-2x.webp
```

À garder (8, photos en ligne) :

```text
siyeon-dreamcatcher-50-30-1x.webp
siyeon-dreamcatcher-50-30-2x.webp
siyeon-dreamcatcher-s2-50-8-1x.webp
siyeon-dreamcatcher-s2-50-8-2x.webp
siyeon-dreamcatcher-s4-50-30-1x.webp
siyeon-dreamcatcher-s4-50-30-2x.webp
siyeon-dreamcatcher-s5-50-30-1x.webp
siyeon-dreamcatcher-s5-50-30-2x.webp
```

**13. Recherche `wonhee-illit-`** : `wonhee-illit-s2-50-30` (refusée), `wonhee-illit-s3-50-30` (règle des mineurs).

À supprimer (4) :

```text
wonhee-illit-s2-50-30-1x.webp
wonhee-illit-s2-50-30-2x.webp
wonhee-illit-s3-50-30-1x.webp
wonhee-illit-s3-50-30-2x.webp
```

À garder (2, photos en ligne) :

```text
wonhee-illit-50-30-1x.webp
wonhee-illit-50-30-2x.webp
```

**14. Recherche `yeosang-ateez-`** : `yeosang-ateez-50-30` (règle des mineurs).

À supprimer (2) :

```text
yeosang-ateez-50-30-1x.webp
yeosang-ateez-50-30-2x.webp
```

À garder (5, photos en ligne) :

```text
yeosang-ateez-s2-50-30-1x.webp
yeosang-ateez-s2-50-30-2x.webp
yeosang-ateez-s3-50-30-1x.webp
yeosang-ateez-s3-50-30-2x.webp
yeosang-ateez-s4-50-30-1x.webp
```

**15. Recherche `yoohyeon-dreamcatcher-`** : `yoohyeon-dreamcatcher-s3-50-30` (règle des mineurs), `yoohyeon-dreamcatcher-s5-50-30` (refusée).

À supprimer (4) :

```text
yoohyeon-dreamcatcher-s3-50-30-1x.webp
yoohyeon-dreamcatcher-s3-50-30-2x.webp
yoohyeon-dreamcatcher-s5-50-30-1x.webp
yoohyeon-dreamcatcher-s5-50-30-2x.webp
```

À garder (8, photos en ligne) :

```text
yoohyeon-dreamcatcher-50-30-1x.webp
yoohyeon-dreamcatcher-50-30-2x.webp
yoohyeon-dreamcatcher-s2-50-30-1x.webp
yoohyeon-dreamcatcher-s2-50-30-2x.webp
yoohyeon-dreamcatcher-s4-50-30-1x.webp
yoohyeon-dreamcatcher-s4-50-30-2x.webp
yoohyeon-dreamcatcher-s6-50-30-1x.webp
yoohyeon-dreamcatcher-s6-50-30-2x.webp
```

**16. Recherche `yuha-hearts2hearts-`** : `yuha-hearts2hearts-50-30` (règle des mineurs).

À supprimer (2) :

```text
yuha-hearts2hearts-50-30-1x.webp
yuha-hearts2hearts-50-30-2x.webp
```

À garder (2, photos en ligne) :

```text
yuha-hearts2hearts-s2-50-30-1x.webp
yuha-hearts2hearts-s2-50-30-2x.webp
```

**17. Recherche `yunho-ateez-`** : `yunho-ateez-s2-50-30` (règle des mineurs).

À supprimer (2) :

```text
yunho-ateez-s2-50-30-1x.webp
yunho-ateez-s2-50-30-2x.webp
```

À garder (9, photos en ligne) :

```text
yunho-ateez-50-30-1x.webp
yunho-ateez-50-30-2x.webp
yunho-ateez-s3-50-30-1x.webp
yunho-ateez-s3-50-30-2x.webp
yunho-ateez-s4-50-30-1x.webp
yunho-ateez-s4-50-30-2x.webp
yunho-ateez-s5-50-30-1x.webp
yunho-ateez-s5-50-30-2x.webp
yunho-ateez-s6-50-30-1x.webp
```

### B. Les photos qui ne montrent pas le sujet

**18. Recherche `jungwon-enhypen-`** : `jungwon-enhypen-s2-50-30` (pas le sujet).

À supprimer (2) :

```text
jungwon-enhypen-s2-50-30-1x.webp
jungwon-enhypen-s2-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
jungwon-enhypen-50-30-1x.webp
jungwon-enhypen-50-30-2x.webp
jungwon-enhypen-s3-50-30-1x.webp
jungwon-enhypen-s3-50-30-2x.webp
```

**19. Recherche `taeyang-`** : `taeyang-50-30` (refusée), `taeyang-s5-50-30` (pas le sujet), `taeyang-s6-50-30` (pas le sujet).

À supprimer (3) :

```text
taeyang-50-30-1x.webp
taeyang-s5-50-30-1x.webp
taeyang-s6-50-30-1x.webp
```

À garder (5, photos en ligne) :

```text
taeyang-s2-50-25-1x.webp
taeyang-s2-50-25-2x.webp
taeyang-s3-50-22-1x.webp
taeyang-s4-50-30-1x.webp
taeyang-s4-50-30-2x.webp
```

### C. La photo 321 (Chaeryeong), seulement après 142

**20. Recherche `chaeryeong-itzy-`** : `chaeryeong-itzy-s4-50-30` (photo 321, libre après 142).

À supprimer (2) :

```text
chaeryeong-itzy-s4-50-30-1x.webp
chaeryeong-itzy-s4-50-30-2x.webp
```

À garder (10, photos en ligne) :

```text
chaeryeong-itzy-50-30-1x.webp
chaeryeong-itzy-50-30-2x.webp
chaeryeong-itzy-s2-50-30-1x.webp
chaeryeong-itzy-s2-50-30-2x.webp
chaeryeong-itzy-s3-50-30-1x.webp
chaeryeong-itzy-s3-50-30-2x.webp
chaeryeong-itzy-s5-50-30-1x.webp
chaeryeong-itzy-s5-50-30-2x.webp
chaeryeong-itzy-s6-50-30-1x.webp
chaeryeong-itzy-s6-50-30-2x.webp
```

### D. Les autres photos refusées

**21. Recherche `beomgyu-txt-`** : `beomgyu-txt-s5-50-30` (refusée).

À supprimer (1) :

```text
beomgyu-txt-s5-50-30-1x.webp
```

À garder (7, photos en ligne) :

```text
beomgyu-txt-50-30-1x.webp
beomgyu-txt-50-30-2x.webp
beomgyu-txt-s2-50-30-1x.webp
beomgyu-txt-s2-50-30-2x.webp
beomgyu-txt-s3-50-30-1x.webp
beomgyu-txt-s3-50-30-2x.webp
beomgyu-txt-s4-50-30-1x.webp
```

**22. Recherche `daesung-bigbang-`** : `daesung-bigbang-50-30` (refusée).

À supprimer (1) :

```text
daesung-bigbang-50-30-1x.webp
```

À garder : aucun fichier.

**23. Recherche `ej-team-`** : `ej-team-s2-50-30` (refusée).

À supprimer (1) :

```text
ej-team-s2-50-30-1x.webp
```

À garder (2, photos en ligne) :

```text
ej-team-s3-50-30-1x.webp
ej-team-s3-50-30-2x.webp
```

**24. Recherche `hongjoong-ateez-`** : `hongjoong-ateez-s2-50-30` (refusée).

À supprimer (2) :

```text
hongjoong-ateez-s2-50-30-1x.webp
hongjoong-ateez-s2-50-30-2x.webp
```

À garder (5, photos en ligne) :

```text
hongjoong-ateez-50-30-1x.webp
hongjoong-ateez-50-30-2x.webp
hongjoong-ateez-s3-50-30-1x.webp
hongjoong-ateez-s5-50-30-1x.webp
hongjoong-ateez-s5-50-30-2x.webp
```

**25. Recherche `hyungwon-monsta-x-`** : `hyungwon-monsta-x-s3-50-30` (refusée).

À supprimer (2) :

```text
hyungwon-monsta-x-s3-50-30-1x.webp
hyungwon-monsta-x-s3-50-30-2x.webp
```

À garder (6, photos en ligne) :

```text
hyungwon-monsta-x-50-30-1x.webp
hyungwon-monsta-x-50-30-2x.webp
hyungwon-monsta-x-s2-50-30-1x.webp
hyungwon-monsta-x-s2-50-30-2x.webp
hyungwon-monsta-x-s5-50-30-1x.webp
hyungwon-monsta-x-s6-50-30-1x.webp
```

**26. Recherche `i-m-monsta-x-`** : `i-m-monsta-x-s5-50-30` (refusée).

À supprimer (2) :

```text
i-m-monsta-x-s5-50-30-1x.webp
i-m-monsta-x-s5-50-30-2x.webp
```

À garder (10, photos en ligne) :

```text
i-m-monsta-x-50-30-1x.webp
i-m-monsta-x-50-30-2x.webp
i-m-monsta-x-s2-50-30-1x.webp
i-m-monsta-x-s2-50-30-2x.webp
i-m-monsta-x-s3-50-30-1x.webp
i-m-monsta-x-s3-50-30-2x.webp
i-m-monsta-x-s4-50-30-1x.webp
i-m-monsta-x-s4-50-30-2x.webp
i-m-monsta-x-s6-50-30-1x.webp
i-m-monsta-x-s6-50-30-2x.webp
```

**27. Recherche `jay-park-`** : `jay-park-s5-78-40` (refusée).

À supprimer (2) :

```text
jay-park-s5-78-40-1x.webp
jay-park-s5-78-40-2x.webp
```

À garder (12, photos en ligne) :

```text
jay-park-34-30-1x.webp
jay-park-34-30-2x.webp
jay-park-s2-50-28-1x.webp
jay-park-s2-50-28-2x.webp
jay-park-s3-22-35-1x.webp
jay-park-s3-22-35-2x.webp
jay-park-s4-60-35-1x.webp
jay-park-s4-60-35-2x.webp
jay-park-s5-50-30-1x.webp
jay-park-s5-50-30-2x.webp
jay-park-s6-50-25-1x.webp
jay-park-s6-50-25-2x.webp
```

**28. Recherche `jinsoul-loona-`** : `jinsoul-loona-s5-50-30` (refusée).

À supprimer (2) :

```text
jinsoul-loona-s5-50-30-1x.webp
jinsoul-loona-s5-50-30-2x.webp
```

À garder (7, photos en ligne) :

```text
jinsoul-loona-50-30-1x.webp
jinsoul-loona-50-30-2x.webp
jinsoul-loona-s2-50-30-1x.webp
jinsoul-loona-s3-50-30-1x.webp
jinsoul-loona-s4-50-30-1x.webp
jinsoul-loona-s4-50-30-2x.webp
jinsoul-loona-s6-50-30-1x.webp
```

Aussi dans cette recherche, un fichier de la liste des 16 (section 3, point 3), à supprimer s'il est encore là : `jinsoul-loona-s2-50-30-2x.webp`.

**29. Recherche `jisoo-blackpink-`** : `jisoo-blackpink-50-30` (refusée), `jisoo-blackpink-s3-50-30` (refusée).

À supprimer (4) :

```text
jisoo-blackpink-50-30-1x.webp
jisoo-blackpink-50-30-2x.webp
jisoo-blackpink-s3-50-30-1x.webp
jisoo-blackpink-s3-50-30-2x.webp
```

À garder (6, photos en ligne) :

```text
jisoo-blackpink-s2-50-30-1x.webp
jisoo-blackpink-s2-50-30-2x.webp
jisoo-blackpink-s4-50-30-1x.webp
jisoo-blackpink-s4-50-30-2x.webp
jisoo-blackpink-s5-50-30-1x.webp
jisoo-blackpink-s5-50-30-2x.webp
```

**30. Recherche `jiwoong-zerobaseone-`** : `jiwoong-zerobaseone-s5-50-30` (refusée).

À supprimer (1) :

```text
jiwoong-zerobaseone-s5-50-30-1x.webp
```

À garder (7, photos en ligne) :

```text
jiwoong-zerobaseone-50-30-1x.webp
jiwoong-zerobaseone-50-30-2x.webp
jiwoong-zerobaseone-s2-50-30-1x.webp
jiwoong-zerobaseone-s2-50-30-2x.webp
jiwoong-zerobaseone-s3-50-30-1x.webp
jiwoong-zerobaseone-s3-50-30-2x.webp
jiwoong-zerobaseone-s4-50-30-1x.webp
```

**31. Recherche `joohoney-monsta-x-`** : `joohoney-monsta-x-s6-50-30` (refusée).

À supprimer (1) :

```text
joohoney-monsta-x-s6-50-30-1x.webp
```

À garder (10, photos en ligne) :

```text
joohoney-monsta-x-50-30-1x.webp
joohoney-monsta-x-50-30-2x.webp
joohoney-monsta-x-s2-50-30-1x.webp
joohoney-monsta-x-s2-50-30-2x.webp
joohoney-monsta-x-s3-50-30-1x.webp
joohoney-monsta-x-s3-50-30-2x.webp
joohoney-monsta-x-s4-50-30-1x.webp
joohoney-monsta-x-s4-50-30-2x.webp
joohoney-monsta-x-s5-50-30-1x.webp
joohoney-monsta-x-s5-50-30-2x.webp
```

**32. Recherche `joshua-seventeen-`** : `joshua-seventeen-s3-50-30` (refusée).

À supprimer (2) :

```text
joshua-seventeen-s3-50-30-1x.webp
joshua-seventeen-s3-50-30-2x.webp
```

À garder (9, photos en ligne) :

```text
joshua-seventeen-50-30-1x.webp
joshua-seventeen-50-30-2x.webp
joshua-seventeen-s2-50-30-1x.webp
joshua-seventeen-s4-50-30-1x.webp
joshua-seventeen-s4-50-30-2x.webp
joshua-seventeen-s5-50-30-1x.webp
joshua-seventeen-s5-50-30-2x.webp
joshua-seventeen-s6-50-30-1x.webp
joshua-seventeen-s6-50-30-2x.webp
```

Aussi dans cette recherche, un fichier de la liste des 16 (section 3, point 3), à supprimer s'il est encore là : `joshua-seventeen-s2-50-30-2x.webp`.

**33. Recherche `k-team-`** : `k-team-s2-50-30` (refusée), `k-team-s3-50-30` (refusée), `k-team-s4-50-30` (refusée), `k-team-s5-50-30` (refusée), `k-team-s6-50-30` (refusée).

À supprimer (10) :

```text
k-team-s2-50-30-1x.webp
k-team-s2-50-30-2x.webp
k-team-s3-50-30-1x.webp
k-team-s3-50-30-2x.webp
k-team-s4-50-30-1x.webp
k-team-s4-50-30-2x.webp
k-team-s5-50-30-1x.webp
k-team-s5-50-30-2x.webp
k-team-s6-50-30-1x.webp
k-team-s6-50-30-2x.webp
```

À garder (2, photos en ligne) :

```text
k-team-50-30-1x.webp
k-team-50-30-2x.webp
```

**34. Recherche `katseye-50-50`** : `katseye-50-50` (refusée).

À supprimer (10) :

```text
katseye-50-50-1x.webp
katseye-50-50-2x.webp
katseye-50-50-p3-1x.webp
katseye-50-50-p3-2x.webp
katseye-50-50-t1-1x.webp
katseye-50-50-t1-2x.webp
katseye-50-50-t2-1x.webp
katseye-50-50-t2-2x.webp
katseye-50-50-t3-1x.webp
katseye-50-50-t3-2x.webp
```

À garder : aucun fichier.

**35. Recherche `kim-lip-loona-`** : `kim-lip-loona-s5-50-30` (refusée).

À supprimer (1) :

```text
kim-lip-loona-s5-50-30-1x.webp
```

À garder (7, photos en ligne) :

```text
kim-lip-loona-50-30-1x.webp
kim-lip-loona-50-30-2x.webp
kim-lip-loona-s2-50-30-1x.webp
kim-lip-loona-s2-50-30-2x.webp
kim-lip-loona-s3-50-30-1x.webp
kim-lip-loona-s3-50-30-2x.webp
kim-lip-loona-s4-50-30-1x.webp
```

**36. Recherche `lara-katseye-`** : `lara-katseye-s3-50-30` (refusée).

À supprimer (1) :

```text
lara-katseye-s3-50-30-1x.webp
```

À garder (3, photos en ligne) :

```text
lara-katseye-50-30-1x.webp
lara-katseye-50-30-2x.webp
lara-katseye-s2-50-30-1x.webp
```

**37. Recherche `manon-katseye-`** : `manon-katseye-s3-50-30` (refusée).

À supprimer (1) :

```text
manon-katseye-s3-50-30-1x.webp
```

À garder (5, photos en ligne) :

```text
manon-katseye-s2-50-30-1x.webp
manon-katseye-s2-50-30-2x.webp
manon-katseye-s4-50-30-1x.webp
manon-katseye-s5-50-30-1x.webp
manon-katseye-s5-50-30-2x.webp
```

**38. Recherche `megan-katseye-`** : `megan-katseye-s3-50-30` (refusée).

À supprimer (1) :

```text
megan-katseye-s3-50-30-1x.webp
```

À garder (3, photos en ligne) :

```text
megan-katseye-50-30-1x.webp
megan-katseye-50-30-2x.webp
megan-katseye-s2-50-30-1x.webp
```

**39. Recherche `mingi-ateez-`** : `mingi-ateez-s2-50-30` (refusée), `mingi-ateez-s3-50-30` (refusée).

À supprimer (3) :

```text
mingi-ateez-s2-50-30-1x.webp
mingi-ateez-s2-50-30-2x.webp
mingi-ateez-s3-50-30-1x.webp
```

À garder (3, photos en ligne) :

```text
mingi-ateez-50-30-1x.webp
mingi-ateez-50-30-2x.webp
mingi-ateez-s4-50-30-1x.webp
```

**40. Recherche `mj-astro-`** : `mj-astro-s4-50-30` (refusée).

À supprimer (2) :

```text
mj-astro-s4-50-30-1x.webp
mj-astro-s4-50-30-2x.webp
```

À garder (10, photos en ligne) :

```text
mj-astro-50-30-1x.webp
mj-astro-50-30-2x.webp
mj-astro-s2-50-30-1x.webp
mj-astro-s2-50-30-2x.webp
mj-astro-s3-50-30-1x.webp
mj-astro-s3-50-30-2x.webp
mj-astro-s5-50-30-1x.webp
mj-astro-s5-50-30-2x.webp
mj-astro-s6-50-30-1x.webp
mj-astro-s6-50-30-2x.webp
```

**41. Recherche `nicholas-team-`** : `nicholas-team-50-30` (refusée).

À supprimer (2) :

```text
nicholas-team-50-30-1x.webp
nicholas-team-50-30-2x.webp
```

À garder (1, photos en ligne) :

```text
nicholas-team-s4-50-30-1x.webp
```

**42. Recherche `sakura-le-sserafim-`** : `sakura-le-sserafim-s6-50-30` (refusée).

À supprimer (2) :

```text
sakura-le-sserafim-s6-50-30-1x.webp
sakura-le-sserafim-s6-50-30-2x.webp
```

À garder (10, photos en ligne) :

```text
sakura-le-sserafim-50-30-1x.webp
sakura-le-sserafim-50-30-2x.webp
sakura-le-sserafim-s2-50-30-1x.webp
sakura-le-sserafim-s2-50-30-2x.webp
sakura-le-sserafim-s3-50-30-1x.webp
sakura-le-sserafim-s3-50-30-2x.webp
sakura-le-sserafim-s4-50-30-1x.webp
sakura-le-sserafim-s4-50-30-2x.webp
sakura-le-sserafim-s5-50-30-1x.webp
sakura-le-sserafim-s5-50-30-2x.webp
```

**43. Recherche `seonghwa-ateez-`** : `seonghwa-ateez-50-30` (refusée), `seonghwa-ateez-s2-50-30` (refusée).

À supprimer (4) :

```text
seonghwa-ateez-50-30-1x.webp
seonghwa-ateez-50-30-2x.webp
seonghwa-ateez-s2-50-30-1x.webp
seonghwa-ateez-s2-50-30-2x.webp
```

À garder (1, photos en ligne) :

```text
seonghwa-ateez-s4-50-30-1x.webp
```

**44. Recherche `suhyun-akmu-`** : `suhyun-akmu-s5-50-30` (refusée), `suhyun-akmu-s6-50-30` (refusée).

À supprimer (2) :

```text
suhyun-akmu-s5-50-30-1x.webp
suhyun-akmu-s6-50-30-1x.webp
```

À garder (8, photos en ligne) :

```text
suhyun-akmu-50-30-1x.webp
suhyun-akmu-50-30-2x.webp
suhyun-akmu-s2-50-30-1x.webp
suhyun-akmu-s2-50-30-2x.webp
suhyun-akmu-s3-50-30-1x.webp
suhyun-akmu-s3-50-30-2x.webp
suhyun-akmu-s4-50-30-1x.webp
suhyun-akmu-s4-50-30-2x.webp
```

**45. Recherche `sunghoon-enhypen-`** : `sunghoon-enhypen-s3-50-30` (refusée).

À supprimer (2) :

```text
sunghoon-enhypen-s3-50-30-1x.webp
sunghoon-enhypen-s3-50-30-2x.webp
```

À garder (6, photos en ligne) :

```text
sunghoon-enhypen-50-30-1x.webp
sunghoon-enhypen-50-30-2x.webp
sunghoon-enhypen-s2-50-30-1x.webp
sunghoon-enhypen-s2-50-30-2x.webp
sunghoon-enhypen-s4-50-30-1x.webp
sunghoon-enhypen-s5-50-30-1x.webp
```

**46. Recherche `tzuyu-twice-`** : `tzuyu-twice-s4-50-30` (refusée).

À supprimer (2) :

```text
tzuyu-twice-s4-50-30-1x.webp
tzuyu-twice-s4-50-30-2x.webp
```

À garder (7, photos en ligne) :

```text
tzuyu-twice-50-30-1x.webp
tzuyu-twice-50-30-2x.webp
tzuyu-twice-s2-50-30-1x.webp
tzuyu-twice-s3-50-30-1x.webp
tzuyu-twice-s3-50-30-2x.webp
tzuyu-twice-s5-50-30-1x.webp
tzuyu-twice-s5-50-30-2x.webp
```

Aussi dans cette recherche, un fichier de la liste des 16 (section 3, point 3), à supprimer s'il est encore là : `tzuyu-twice-s2-50-30-2x.webp`.

**47. Recherche `vernon-seventeen-`** : `vernon-seventeen-s6-50-30` (refusée).

À supprimer (1) :

```text
vernon-seventeen-s6-50-30-1x.webp
```

À garder (6, photos en ligne) :

```text
vernon-seventeen-50-30-1x.webp
vernon-seventeen-s2-50-30-1x.webp
vernon-seventeen-s3-50-30-1x.webp
vernon-seventeen-s3-50-30-2x.webp
vernon-seventeen-s4-50-30-1x.webp
vernon-seventeen-s5-50-30-1x.webp
```

Aussi dans cette recherche, 3 fichiers de la liste des 16 (section 3, point 3), à supprimer s'il est encore là : `vernon-seventeen-50-30-2x.webp`, `vernon-seventeen-s2-50-30-2x.webp`, `vernon-seventeen-s4-50-30-2x.webp`.

**48. Recherche `wooyoung-ateez-`** : `wooyoung-ateez-s2-50-30` (refusée).

À supprimer (2) :

```text
wooyoung-ateez-s2-50-30-1x.webp
wooyoung-ateez-s2-50-30-2x.webp
```

À garder (4, photos en ligne) :

```text
wooyoung-ateez-50-30-1x.webp
wooyoung-ateez-50-30-2x.webp
wooyoung-ateez-s3-50-30-1x.webp
wooyoung-ateez-s4-50-30-1x.webp
```

**49. Recherche `yeojin-loona-`** : `yeojin-loona-50-30` (refusée).

À supprimer (2) :

```text
yeojin-loona-50-30-1x.webp
yeojin-loona-50-30-2x.webp
```

À garder : aucun fichier.

**50. Recherche `yves-loona-`** : `yves-loona-50-30` (refusée).

À supprimer (2) :

```text
yves-loona-50-30-1x.webp
yves-loona-50-30-2x.webp
```

À garder (8, photos en ligne) :

```text
yves-loona-s2-50-30-1x.webp
yves-loona-s2-50-30-2x.webp
yves-loona-s3-50-30-1x.webp
yves-loona-s3-50-30-2x.webp
yves-loona-s4-50-30-1x.webp
yves-loona-s5-50-30-1x.webp
yves-loona-s5-50-30-2x.webp
yves-loona-s6-50-30-1x.webp
```


Notes et données brutes de la vérification : `/Users/louis/kpq-o1/notes/photo-data-1/` (hors dépôt).
