// Bunnyverse Cards, lot CARDS-LADDER-6 (run O1, 2026-12): the text of 143b-ladder6.sql and its rollback, derived from the committed 143-ladder6.sql.
// Why: 143 was planned on the export of 2026-12-10, before 142 was applied. 142 refused the pending photos 1020 (Seungkwan) and 1165 (The8), two duo photos with
// no card, so the rows of these two subjects no longer matched the export and 143 left both alone, as it must. Neither photo is used by the plan: the two units
// are still right. 143b takes them as they are in 143 and expects the two photos refused.
import { buildLadder6, type L6Data, type L6Unit } from './ladder6-sql';

export const LADDER6B_DAY = '2026-12-12';
/** The subjects 143 left alone, and the photo 142 refused for each (pending in the export). */
export const LADDER6B: ReadonlyArray<{ entity: string; refused: number }> = [
  { entity: 'idol:seungkwan-seventeen', refused: 1020 },
  { entity: 'idol:the8-seventeen', refused: 1165 },
];
/** The highest card number once 142 and 143 are applied (owner, 2026-12-12: 1264 to 1436 given by 143). */
export const LADDER6B_MAX_BEFORE = 1436;

export function unitsOf143(sql143: string): L6Unit[] {
  const m = /\$l6\$([\s\S]*?)\$l6\$/.exec(sql143);
  if (!m) throw new Error('143-ladder6.sql: no $l6$ data');
  return (JSON.parse(m[1]!) as { units: L6Unit[] }).units;
}

export function ladder6bUnits(sql143: string): L6Unit[] {
  const all = unitsOf143(sql143);
  return LADDER6B.map(({ entity, refused }) => {
    const u = all.find((x) => x.entity === entity);
    if (!u) throw new Error(`143-ladder6.sql: no unit for ${entity}`);
    const p = u.photos.find((x) => x.id === refused);
    if (!p || p.status !== 'pending') throw new Error(`${entity}: photo ${refused} is not a pending photo of 143`);
    if (u.approve.some((a) => a.id === refused) || u.editions.some((e) => e.photo === refused) || u.cards.some((c) => c.photo === refused)) throw new Error(`${entity}: photo ${refused} is used by the plan`);
    return { ...u, photos: u.photos.map((x) => (x.id === refused ? { ...x, status: 'rejected' } : x)) };
  });
}

const header = (units: L6Unit[], created: number, photos: number, zoom: number): string => {
  const max = LADDER6B_MAX_BEFORE + created;
  return `-- 143b-ladder6.sql (Bunnyverse Cards, lot CARDS-LADDER-6 of run O1, ${LADDER6B_DAY}; the two subjects 143 left alone: Seungkwan and The8)
--
-- What:   in ONE DO block, the units of 143-ladder6.sql for idol:seungkwan-seventeen (Gold, Full Art) and idol:the8-seventeen (Era, Gold, Full Art), word for
--         word but for the status of one photo of each subject: 1020 and 1165 are expected rejected, no longer pending. ${photos} photo rows (1 new Commons photo,
--         ${photos - 1} second framings of a photo the subject already has), ${created} new cards numbered AT APPLY TIME (max + 1), the lock reasons of both subjects emptied.
-- Why:    143 was planned on the export of 2026-12-10, before 142. 142 refused 1020 and 1165 (two duo photos with no card and no file), so the rows of both
--         subjects had changed and 143 left them alone ("changed since the export"). The plan does not use these two photos: nothing else differs.
-- Scope:  the rules of 119 and of 143 hold (no minor, a free Commons licence with a named author, one occasion per edition, never a new photo of the day of
--         a live photo; a second framing is the same photo, owner yes of 2026-12-10). No card is renumbered, cards_owned is not touched, no XP, level, streak or badge.
-- Rows:   ${units.length} subjects, ${photos} photo rows (${zoom} with a zoom), ${created} new cards. After the file on the state of 2026-12-12: ${max} numbered cards.
-- Needs:  142 and 143 applied. Apply after a backup, never between 23:50 and 00:30 UTC. Then run the publish workflow (Cards publish): lot9/photos.json already
--         lists these ${photos} photos, it cuts them and their cards enter the packs.
-- Verify: select count(*) from public.cards_ladder6_log;   expect 111 (109 of 143 and these 2)
-- Verify: select count(*), min(card_no), max(card_no) from public.cards_catalog;   expect ${max}, 1, ${max}
-- Verify: select entity_id, string_agg(rarity, ' ' order by card_no) from public.cards_catalog where card_no > ${LADDER6B_MAX_BEFORE} group by 1 order by 1;   expect idol:seungkwan-seventeen UR L, idol:the8-seventeen SR UR L
-- Verify: select id, lock_reasons from public.cards_entities where id in ('idol:seungkwan-seventeen', 'idol:the8-seventeen') order by id;   expect {} twice
-- Verify: select id, status from public.cards_photos where id in (1020, 1165) order by id;   expect rejected twice (not touched)
-- Verify: select count(*) from (select entity_id, sha1 from public.cards_photos where status in ('auto', 'approved') and sha1 is not null group by 1, 2 having count(*) > 2) x;   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where p.entity_id <> c.entity_id;   expect 0
-- Verify (after Cards publish): select count(*) from public.cards_catalog where card_no > ${LADDER6B_MAX_BEFORE} and in_packs;   expect ${created}
-- Refuses: as 143: between 23:50 and 00:30 UTC, without 142, and it leaves a subject alone with a notice when one of its rows changed again. The checks of 143
--          run after the writes; one that fails rolls the whole file back.
-- Undo:   143b-ladder6.rollback.sql (these two subjects only). 143-ladder6.rollback.sql, run later, also gives these two back: same log table.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run says "already applied" and changes nothing.
`;
};

const swap = (text: string, from: string, to: string): string => {
  if (!text.includes(from)) throw new Error(`143b: "${from}" is not in the text of 143`);
  return text.split(from).join(to);
};

export function buildLadder6b(sql143: string): { sql: string; rollback: string; units: number } {
  const units = ladder6bUnits(sql143);
  const add = units.flatMap((u) => u.add);
  const created = units.reduce((n, u) => n + u.editions.filter((e) => !u.cards.some((c) => c.rarity === e.rarity)).length, 0);
  const zoom = add.filter((a) => a.zoom !== null).length;
  const data: L6Data = {
    checked_on: LADDER6B_DAY, export: 'the units of 143-ladder6.sql, with photos 1020 and 1165 refused by 142', units,
    expect: { units: units.length, created, panoramas: 0, photos: add.length, approved: 0, activated: 0, kept: 0, maxCard: LADDER6B_MAX_BEFORE + created, maxPano: 121, inPacksAfterPublish: null },
  };
  const base = buildLadder6(data, LADDER6B_DAY);
  const cut = (text: string, at: string): string => { const i = text.indexOf(at); if (i < 0) throw new Error(`143b: no ${at}`); return text.slice(i); };
  let sql = cut(base.sql, '\ndo $c143$');
  sql = swap(swap(sql, '$c143$', '$c143b$'), '143-ladder6:', '143b-ladder6:');
  let undo = cut(base.rollback, '\ndo $r143$');
  undo = swap(swap(undo, '$r143$', '$r143b$'), '143-ladder6 rollback:', '143b-ladder6 rollback:');
  const list = LADDER6B.map((x) => `'${x.entity}'`).join(', ');
  undo = swap(undo, 'from public.cards_ladder6_log g order by g.entity_id loop', `from public.cards_ladder6_log g where g.entity_id in (${list}) order by g.entity_id loop`);
  undo = swap(undo, 'changed since 143\'', 'changed since 143b\'');
  const rollbackHeader = `-- 143b-ladder6.rollback.sql (Bunnyverse Cards, lot CARDS-LADDER-6, ${LADDER6B_DAY}; undoes 143b-ladder6.sql)
--
-- What:   the rollback of 143 for idol:seungkwan-seventeen and idol:the8-seventeen only: their new cards and photo rows go, their lock reasons come back, their two
--         log rows go. The log table and the zoom column stay while 143 is applied. A subject whose new card a player owns is left alone with a notice.
-- Verify: select count(*) from public.cards_ladder6_log;   expect 109 (more when a notice says a subject was left alone)
-- Verify: select max(card_no) from public.cards_catalog;   expect ${LADDER6B_MAX_BEFORE}
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails rolls the whole file back.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.
`;
  return { sql: header(units, created, add.length, zoom) + sql, rollback: rollbackHeader + undo, units: units.length };
}
