// CARDS-DESIGN-3: the cards the D1 tests draw (six editions, then the edge cases: a long name, a soloist, no photo, a group, an event, a card without its photo).
// Stand-in names and addresses only: no photo of a person, no real file.
import type { SlimCard } from '@/lib/cards/ui-types';

const pic = (f: string): { src: string; srcSet: null; cut: boolean } => ({ src: `/test/${f}.webp`, srcSet: null, cut: true });
let n = 0;
const mk = (o: Partial<SlimCard>): SlimCard => ({
  n: ++n, num: `BV1-${String(1000 + n).padStart(4, '0')}`, entity: `idol:${n}`, kind: 'idol', rarity: 'C', edition: 'std', name: 'Name', group: 'Group', debutYear: 2018, img: pic('a'), fx: 50, fy: 30, sub: null, ...o,
});

/** The six editions, one card each, in the order of the ladder. */
export const SIX: SlimCard[] = [
  mk({ rarity: 'C', edition: 'std', name: 'Winter', group: 'aespa', num: 'BV1-0060', debutYear: 2020, photoYear: 2023 }),
  mk({ rarity: 'U', edition: 'stage', name: 'Miyeon', group: '(G)I-DLE', num: 'BV1-0002', photoYear: 2022 }),
  mk({ rarity: 'R', edition: 'holo', name: 'Felix', group: 'Stray Kids', num: 'BV1-1080', photoYear: 2022 }),
  mk({ rarity: 'SR', edition: 'era', name: 'Hyunjin', group: 'Stray Kids', num: 'BV1-1090', photoYear: 2024 }),
  mk({ rarity: 'UR', edition: 'gold', name: 'Yeji', group: 'ITZY', num: 'BV1-0539', debutYear: 2019, photoYear: 2021 }),
  mk({ rarity: 'L', edition: 'full', name: 'Bang Chan', group: 'Stray Kids', num: 'BV1-1072', photoYear: 2023, rate: '0.3%' }),
];

/** The edge cases. */
export const EDGE: SlimCard[] = [
  mk({ rarity: 'SR', edition: 'era', name: 'Manon Bannerman', group: 'A Group With A Very Long Name', photoYear: 2019 }),
  mk({ rarity: 'U', edition: 'stage', name: 'Soloist Person', group: null }),
  mk({ rarity: 'R', edition: 'holo', name: 'No Photo', group: 'Group', img: null }),
  mk({ rarity: 'UR', edition: 'gold', kind: 'group', name: 'Girl Group', group: null }),
  mk({ rarity: 'L', edition: 'full', kind: 'event', name: 'Award Show', group: null, sub: 'Award show', img: null }),
  mk({ rarity: 'C', edition: 'std', name: 'Gone Photo', group: 'Group', img: null, soon: true }),
  mk({ rarity: 'U', edition: 'stage', kind: 'group', name: 'Half Pair', group: null, part: 1, parts: 2, pairN: 2 }),
];
