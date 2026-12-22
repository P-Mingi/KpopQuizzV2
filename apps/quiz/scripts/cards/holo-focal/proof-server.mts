// Render harness (CARDS-C1b): the real CardFront markup of Holo cards, to static HTML. Reads JSON {cards:[{num,name,fx,fy,src}]} from argv[2].
import { readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardFront } from '../../../src/components/cards/card-art';

const cfg = JSON.parse(readFileSync(process.argv[2], 'utf8')) as { cards: Array<{ num: string; name: string; fx: number; fy: number; src: string; group?: string | null }>; out: string };
const parts = cfg.cards.map((c) => {
  const card: any = { n: 1, num: c.num, entity: `idol:${c.name.toLowerCase()}`, kind: 'idol', rarity: 'R', edition: 'holo', name: c.name, group: c.group ?? null, debutYear: 2018, img: { src: c.src }, fx: c.fx, fy: c.fy, sub: null, part: 0, pairN: null };
  return `<figure><div class="bvc cell" style="width:100%">${renderToStaticMarkup(createElement(CardFront, { card, live: false }))}</div><figcaption>${c.num} ${c.name} ${c.fx}/${c.fy}</figcaption></figure>`;
});
writeFileSync(cfg.out, parts.join('\n'));
