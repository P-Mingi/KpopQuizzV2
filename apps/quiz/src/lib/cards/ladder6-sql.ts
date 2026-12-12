// Bunnyverse Cards, lot CARDS-LADDER-6 (run O1, 2026-12): the text of docs/pending-migrations/cards/143-ladder6.sql and its rollback, built by
// scripts/cards/gen-ladder6-sql.mts from the plan of the lot. Pure: no file, no network, no database. ladder6-sql.test.ts runs both files on PGlite.
//
// One UNIT per subject, in the work order of the brief (D1: biggest first). A unit gives a subject the editions its photos allow:
//   - new Commons photos (cards_photos rows, status approved, no file yet: the publish workflow cuts them and the trigger cards_photos_ready of 103
//     puts their cards in the packs); a second row of a photo the subject already has is a FALLBACK row (same source and sha1, another slot, its own
//     focal point and its own zoom: a different framing of the same photo);
//   - pending photos it approves;
//   - for each edition of the unit: the card keeps its number when it is already numbered (a card out of the packs), else it is numbered AT APPLY
//     TIME: card_no = max(card_no) + 1 in the order of the units, then C U R SR UR L (a group Gold: its parts, then its panorama, pano_no = max + 1);
//   - the lock reasons an edition that comes back loses, and the activation of a subject that now has its six editions.
// A unit is applied only when every row of the subject is still the one the export showed (photos, cards, panoramas, lock reasons, active); otherwise
// it is left alone with a notice. What a unit wrote is kept in cards_ladder6_log, so a second run changes nothing and the rollback gives the rows back.

export const LADDER6_DAY = '2026-12-11';
export type L6Rarity = 'C' | 'U' | 'R' | 'SR' | 'UR' | 'L';
export const L6_EDITION: Record<L6Rarity, string> = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
const ORDER: L6Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];

export interface L6NewPhoto {
  /** The name the editions of the unit use for it (the photo id is known only once the row is in). */
  key: string;
  slot: number;
  page: string;
  url: string;
  sha1: string;
  author: string;
  author_url: string | null;
  licence: string;
  licence_url: string;
  share_alike: boolean;
  date: string;
  event: string | null;
  stage: boolean;
  quality: number;
  fx: number;
  fy: number;
  /** null: the widest window (today); 101 to 250 (percent of the widest window): a zoomed framing, a person only. */
  zoom: number | null;
  width: number;
  height: number;
  /** A group photo: the cards of the edition it goes on (2 or 3). A person: null. */
  parts: 2 | 3 | null;
  /** True: a second row of a photo the subject already holds (a fallback framing); the page and the sha1 are then expected in cards_photos. */
  twin: boolean;
  note: string;
}
export interface L6Edition {
  rarity: L6Rarity;
  /** A photo id, or the key of a new photo of the unit. */
  photo: number | string;
  /** A group edition: its number of parts (2 or 3); a person: absent. */
  parts?: 2 | 3;
}
export interface L6Unit {
  entity: string;
  /** Every photo of the subject as the export shows it: the unit is applied only when they are all still so (and there is no other). */
  photos: Array<{ id: number; status: string; slot: number; fx: number; fy: number }>;
  /** Every card of the subject (a card of another type excluded) as the export shows it. */
  cards: Array<{ no: number; rarity: L6Rarity; part: number; photo: number | null; in_packs: boolean }>;
  panos: Array<{ no: number; photo: number | null }>;
  lock: { old: Record<string, string>; new: Record<string, string> } | null;
  /** A subject that was inactive and now holds its six editions: becomes active (an idol only). */
  activate: boolean;
  approve: Array<{ id: number; note: string }>;
  add: L6NewPhoto[];
  editions: L6Edition[];
  /** The editions the subject has after the unit (with a photo): every one is checked. */
  final: L6Rarity[];
}
export interface L6Expect {
  units: number;
  /** New numbered cards (a group Gold counts its parts). */
  created: number;
  panoramas: number;
  photos: number;
  approved: number;
  activated: number;
  /** Cards of the export that keep their number and get a photo. */
  kept: number;
  maxCard: number;
  maxPano: number;
  /** The cards in the packs once the workflow has cut the new photos (information for the Verify lines), when the generator knows it. */
  inPacksAfterPublish: number | null;
}
export interface L6Data { checked_on: string; export: string; units: L6Unit[]; expect: L6Expect }
export interface L6Sql { sql: string; rollback: string; units: number }

const LICENCE = /^(cc0( 1\.0)?|public domain|pd|cc by(-sa)? \d(\.\d)?( [a-z]{2,6})?|kogl type (1|i))$/i;

/** Checks the data and writes it as the jsonb literal of the file (every character beyond ASCII escaped, so no dash or ellipsis is ever written). */
export function dataLiteral(data: L6Data): string {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(String(data.checked_on)) || !Array.isArray(data.units)) throw new Error('ladder6 data: { checked_on, export, units } expected');
  const int = (v: unknown, what: string, min = 1, max = Number.MAX_SAFE_INTEGER): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Error(`ladder6 data: ${what} must be an integer from ${min} to ${max}`);
    return v;
  };
  const text = (v: unknown, what: string, max = 600): string => {
    if (typeof v !== 'string' || v.trim() === '' || v.length > max) throw new Error(`ladder6 data: ${what} must be a line of text`);
    return v;
  };
  const entities = new Set<string>();
  const pagesNew = new Set<string>();
  const cardsSeen = new Set<number>();
  const units = data.units.map((u, i) => {
    const at = `units[${i}]`;
    if (typeof u.entity !== 'string' || !/^(idol|group):[a-z0-9-]+$/.test(u.entity)) throw new Error(`ladder6 data: ${at}.entity must be idol:<slug> or group:<slug>`);
    if (entities.has(u.entity)) throw new Error(`ladder6 data: ${u.entity} is listed twice`);
    entities.add(u.entity);
    const group = u.entity.startsWith('group:');
    const keys = new Set<string>();
    const slots = new Map<number, string>(u.photos.filter((p) => p.status === 'auto' || p.status === 'approved').map((p) => [p.slot, `photo ${p.id}`]));
    const add = u.add.map((n, j) => {
      const w = `${at}.add[${j}]`;
      if (typeof n.key !== 'string' || !/^[a-z0-9-]{3,60}$/.test(n.key) || keys.has(n.key)) throw new Error(`ladder6 data: ${w}.key must be a short unique name`);
      keys.add(n.key);
      if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(n.page)) throw new Error(`ladder6 data: ${w}.page must be a Commons file page`);
      if (!/^https:\/\/upload\.wikimedia\.org\//.test(n.url)) throw new Error(`ladder6 data: ${w}.url must be an upload.wikimedia.org address`);
      if (!/^[0-9a-f]{40}$/.test(n.sha1)) throw new Error(`ladder6 data: ${w}.sha1 must be 40 hex digits`);
      if (!LICENCE.test(n.licence)) throw new Error(`ladder6 data: ${w}.licence "${n.licence}" is not a free licence of the list`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date)) throw new Error(`ladder6 data: ${w}.date must be YYYY-MM-DD`);
      if (n.twin !== true) {
        if (pagesNew.has(n.page)) throw new Error(`ladder6 data: ${w}.page is added twice without a twin flag`);
        pagesNew.add(n.page);
      }
      if (slots.has(n.slot)) throw new Error(`ladder6 data: ${w}.slot ${n.slot} is held by ${slots.get(n.slot)}`);
      slots.set(n.slot, n.key);
      if (n.zoom !== null && (group || int(n.zoom, `${w}.zoom`, 101, 250) < 101)) throw new Error(`ladder6 data: ${w}.zoom is for a person only`);
      return {
        key: n.key, slot: int(n.slot, `${w}.slot`, 1, 40), page: n.page, url: n.url, sha1: n.sha1, author: text(n.author, `${w}.author`, 200),
        author_url: n.author_url, licence: n.licence, licence_url: text(n.licence_url, `${w}.licence_url`), share_alike: n.share_alike === true, date: n.date,
        event: n.event, stage: n.stage === true, quality: int(n.quality, `${w}.quality`, 1, 5), fx: int(n.fx, `${w}.fx`, 0, 100), fy: int(n.fy, `${w}.fy`, 0, 100),
        zoom: n.zoom, width: int(n.width, `${w}.width`, 1, 20000), height: int(n.height, `${w}.height`, 1, 20000), parts: group ? n.parts : null,
        twin: n.twin === true, note: text(n.note, `${w}.note`),
      };
    });
    const liveIds = new Set(u.photos.map((p) => p.id));
    const editions = u.editions.map((e, j) => {
      const w = `${at}.editions[${j}]`;
      if (!ORDER.includes(e.rarity)) throw new Error(`ladder6 data: ${w}.rarity`);
      if (j > 0 && ORDER.indexOf(u.editions[j - 1]!.rarity) >= ORDER.indexOf(e.rarity)) throw new Error(`ladder6 data: ${w} out of order (C U R SR UR L, once each)`);
      if (typeof e.photo === 'string' ? !keys.has(e.photo) : !liveIds.has(e.photo)) throw new Error(`ladder6 data: ${w}.photo is neither a photo of the subject nor a new key`);
      if (group && e.parts !== 2 && e.parts !== 3) throw new Error(`ladder6 data: ${w}.parts must be 2 or 3`);
      if (!group && e.parts !== undefined) throw new Error(`ladder6 data: ${w}.parts is for a group`);
      return e.parts ? { rarity: e.rarity, photo: e.photo, parts: e.parts } : { rarity: e.rarity, photo: e.photo };
    });
    for (const c of u.cards) {
      if (cardsSeen.has(c.no)) throw new Error(`ladder6 data: card ${c.no} is in two units`);
      cardsSeen.add(c.no);
    }
    for (const e of editions) {
      const have = u.cards.filter((c) => c.rarity === e.rarity).length;
      if (have > 0 && have !== (e.parts ?? 1)) throw new Error(`ladder6 data: ${u.entity} ${e.rarity} has ${have} numbered cards, the edition has ${e.parts ?? 1} parts`);
    }
    // the same photo on two editions of the unit is allowed only through two rows (a fallback twin), never one row twice
    const used = editions.map((e) => String(e.photo));
    if (new Set(used).size !== used.length) throw new Error(`ladder6 data: ${u.entity} puts one photo row on two editions`);
    return {
      entity: u.entity, photos: u.photos, cards: u.cards, panos: u.panos, lock: u.lock, activate: u.activate === true,
      approve: u.approve.map((a, j) => ({ id: int(a.id, `${at}.approve[${j}].id`), note: text(a.note, `${at}.approve[${j}].note`) })), add, editions, final: u.final,
    };
  });
  const json = JSON.stringify({ checked_on: data.checked_on, export: data.export, units });
  const out = json.replace(/[\u0080-￿]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
  if (out.includes('$l6$') || out.includes('$$')) throw new Error('ladder6 data: a dollar quote tag inside the data');
  return out;
}

const RARITY_SQL = `case %R when 'C' then 'std' when 'U' then 'stage' when 'R' then 'holo' when 'SR' then 'era' when 'UR' then 'gold' else 'full' end`;
const editionOf = (r: string): string => RARITY_SQL.replace('%R', r);

/** The same checks after the writes of the file and of its rollback, on the subjects the run touched (v_done). */
const checks = (label: string, rollback: boolean): string => `
  -- the checks of the subjects this run touched; a failure rolls the whole file back
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and c.in_packs and (p.status not in ('auto', 'approved') or (p.storage_path is null and p.source_path is null))) then
    raise exception '${label}: a card would stay in the packs on a photo that is not live or has no file, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.in_packs and c.photo_id is null) then
    raise exception '${label}: a card would be in the packs with no photo, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c where c.entity_id = any (v_done) and c.photo_id is not null and to_jsonb(c) ->> 'variant' is null
             group by c.entity_id, c.photo_id having count(distinct c.rarity) > 1) then
    raise exception '${label}: a photo row would be on two editions, nothing changed';
  end if;
  if exists (select 1 from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
             where c.entity_id = any (v_done) and p.entity_id <> c.entity_id) then
    raise exception '${label}: a card would show a photo of another subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_panoramas z join public.cards_catalog c on c.card_no = z.first_card
             where z.entity_id = any (v_done) and z.photo_id is distinct from c.photo_id) then
    raise exception '${label}: a panorama would not follow its cards, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.status in ('auto', 'approved')
             group by p.entity_id, p.slot having count(*) > 1) then
    raise exception '${label}: two live photos would hold one slot, nothing changed';
  end if;
  if exists (select 1 from public.cards_photos p where p.entity_id = any (v_done) and p.sha1 is not null and p.status in ('auto', 'approved')
             group by p.entity_id, p.sha1 having count(*) > 2) then
    raise exception '${label}: more than two live rows would hold one photo of a subject, nothing changed';
  end if;
  if exists (select 1 from public.cards_entities e where e.id = any (v_done) and e.age_lock) then
    raise exception '${label}: a subject of an age locked pocket would be touched, nothing changed';
  end if;
  if (select count(*) from public.cards_catalog) > 0
     and (select min(card_no) <> 1 or count(*) <> max(card_no) from public.cards_catalog) then
    raise exception '${label}: the card numbers would not be contiguous, nothing changed';
  end if;
  if (select count(*) from public.cards_panoramas) > 0
     and (select min(pano_no) <> 1 or count(*) <> max(pano_no) from public.cards_panoramas) then
    raise exception '${label}: the panorama numbers would not be contiguous, nothing changed';
  end if;${rollback ? '' : `
  -- never the same framing twice: two cards of one subject on rows of one photo must differ by the 12 percent rule of the script (width, or centre, with
  -- the face point inside both windows); the windows are the ones card-geometry.mjs cuts (a person, the 5.5:8.5 window, its zoom)
  if exists (
    with fr as (
      select c.card_no, c.entity_id, p.sha1, p.id as pid, p.source_width as w, p.source_height as h,
             case when coalesce(p.zoom, 100) > 100 then floor(floor(least(p.source_width::numeric, p.source_height * 5.5 / 8.5)) * 100 / p.zoom) else floor(least(p.source_width::numeric, p.source_height * 5.5 / 8.5)) end as cw,
             p.focal_x, p.focal_y
        from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id
       where c.entity_id = any (v_done) and p.sha1 is not null and to_jsonb(c) ->> 'variant' is null and c.part = 0),
    bx as (
      select fr.*, round(fr.cw / (5.5 / 8.5)) as ch from fr),
    pos as (
      select bx.*, round((w - cw) * focal_x / 100.0) as lx, round((h - ch) * focal_y / 100.0) as ty from bx)
    select 1 from pos a join pos b on a.entity_id = b.entity_id and a.sha1 = b.sha1 and a.pid < b.pid
     where not (
       -- the face point is the one of the wider window (the first one on a tie), inside both windows
       (case when a.cw >= b.cw then a.lx + a.cw * 0.5 else b.lx + b.cw * 0.5 end) between greatest(a.lx, b.lx) and least(a.lx + a.cw, b.lx + b.cw)
       and (case when a.cw >= b.cw then a.ty + a.ch * 0.3 else b.ty + b.ch * 0.3 end) between greatest(a.ty, b.ty) and least(a.ty + a.ch, b.ty + b.ch)
       and (abs(a.cw - b.cw) >= 0.12 * greatest(a.cw, b.cw)
            or abs((a.lx + a.cw / 2) - (b.lx + b.cw / 2)) >= 0.12 * least(a.cw, b.cw)
            or abs((a.ty + a.ch / 2) - (b.ty + b.ch / 2)) >= 0.12 * least(a.ch, b.ch)))) then
    raise exception '${label}: two cards of a subject would show the same framing of one photo, nothing changed';
  end if;`}`;

const header = (e: L6Expect, day: string): string => `-- 143-ladder6.sql (Bunnyverse Cards, lot CARDS-LADDER-6 of run O1, ${day}; every active idol its six editions, every active group its Gold)
--
-- What:   in ONE DO block, per subject (a unit, in the work order of the lot: the biggest groups first), from the plan of docs/o1/reports/CARDS/CARDS-LADDER-6.md:
--           cards_photos      NEW nullable column zoom (percent of the widest window, 101 to 250; null is today's window); the new Commons photos of the lot
--                             (status approved, no file yet: the publish workflow cuts them, the trigger cards_photos_ready of 103 then puts their cards in the
--                             packs); a FALLBACK row is a second row of a photo the subject already has (same Commons file and sha1, another slot, its own focal
--                             point and zoom: a different framing); the pending photos the lot accepts become approved
--           cards_catalog     a card already numbered (out of the packs) KEEPS its number and gets its photo; every other edition is numbered AT APPLY TIME,
--                             card_no = max(card_no) + 1 in the order of the units and then C U R SR UR L, num BV1- and four digits (a group Gold: its parts,
--                             then its panorama P-); small_2x follows the window the script cuts (the zoom included); in_packs is what cards_photos_ready computes
--           cards_panoramas   the panorama of a group Gold, or the photo of an existing one
--           cards_entities    lock_reasons: an edition that comes back loses its reason; an idol with its six editions becomes active
--           new table         cards_ladder6_log (one row per subject applied: the rows before and what was written), RLS on, service_role only
-- Why:    owner request of 2026-12-10 (the ladder): every active idol outside the age lock gets its six editions in the packs, every active group its Gold
--         when a group photo fits, the biggest subjects first. The rules of 119 hold (no minor, no crowd, no cut face, no KPop Demon Hunters image, a free Commons
--         licence with a named author, one occasion per edition).
-- Scope:  owned copies follow the card number (cards_owned is not touched); no XP, level, streak or badge is read or written; a card of another type (141) is
--         never renumbered and keeps its row. Nothing is renumbered: only numbers above the highest one are given.
-- Rows:   ${e.units} subjects (units), ${e.photos} new photos, ${e.approved} pending photos approved, ${e.kept} numbered cards given a photo, ${e.created} new cards, ${e.panoramas} new panoramas, ${e.activated} idols activated.
--         After the file: ${e.maxCard} numbered cards and ${e.maxPano} panoramas on the export of 2026-12-10 (the numbers above them, when 141 is applied first).
-- Needs:  001 to 118, 142 (cards_photodata1_log) applied; 141 before or after (both orders give the same cards). Apply after a backup, never between 23:50 and 00:30 UTC.
--         Then run the publish workflow (Cards publish): it cuts the new photos (a zoomed row has the stem <slug>-s<slot>-<fx>-<fy>-z<zoom>), and their cards enter the packs.
-- Verify: select count(*) from public.cards_ladder6_log;   expect ${e.units} (fewer when a notice says a subject was left alone)
-- Verify: select count(*), min(card_no), max(card_no) from public.cards_catalog;   expect ${e.maxCard} cards, 1, ${e.maxCard} (more when 141 added its cards first: count and max agree)
-- Verify: select count(*) from public.cards_catalog where card_no > ${e.maxCard - e.created} and card_no <= ${e.maxCard};   expect ${e.created} (the cards this file numbered, when 141 is not applied)
-- Verify: select count(*), max(pano_no) from public.cards_panoramas;   expect ${e.maxPano}, ${e.maxPano}
-- Verify: select count(*) from (select entity_id, sha1 from public.cards_photos where status in ('auto', 'approved') and sha1 is not null group by 1, 2 having count(*) > 2) x;   expect 0
-- Verify: select count(*) from public.cards_photos where zoom is not null;   expect the number of fallback zoom rows of the notice
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.storage_path is null and p.source_path is null;   expect 0
-- Verify: select count(*) from public.cards_catalog where in_packs and photo_id is null;   expect 0
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where p.entity_id <> c.entity_id;   expect 0
-- Verify: select count(*) from (select entity_id, photo_id from public.cards_catalog where photo_id is not null and variant is null group by 1, 2 having count(distinct rarity) > 1) x;   expect 0 (before 141: drop the variant test)
-- Verify: select count(*) from public.cards_panoramas z join public.cards_catalog c on c.card_no = z.first_card where z.photo_id is distinct from c.photo_id;   expect 0
-- Verify: select count(*) from public.cards_entities e where e.age_lock and exists (select 1 from public.cards_catalog c where c.entity_id = e.id and c.in_packs);   expect 0
-- Verify: select count(*) from public.cards_owned o left join public.cards_catalog c on c.card_no = o.card_no where c.card_no is null;   expect 0
-- Verify: select to_regclass('public.cards_ladder6_log') is not null, relrowsecurity, has_table_privilege('anon', 'public.cards_ladder6_log', 'select') from pg_class where oid = 'public.cards_ladder6_log'::regclass;   expect t, t, f
-- Refuses: between 23:50 and 00:30 UTC; when 142 is not applied; when a subject is age locked. A subject whose rows changed since the export (a photo, a card, a
--          panorama, its lock reasons, its active flag), or whose new photo is already in cards_photos, is left alone with a notice; a check after the writes that
--          fails (a card in the packs on a photo that is not live or has no file, a photo row on two editions, a card on a photo of another subject, two live
--          photos in one slot, more than two rows on one photo of a subject, two cards on the same framing, card or panorama numbers that are not contiguous,
--          an idol that does not hold the editions the unit promised) rolls the whole file back.
-- Undo:   143-ladder6.rollback.sql (gives every applied subject its rows back from cards_ladder6_log, removes the new cards, panoramas and photos, then drops the
--         table and the zoom column). It leaves a subject alone when a player owns one of its new cards.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run says "already applied" and changes nothing.
`;

export function buildLadder6(data: L6Data, day: string = LADDER6_DAY): L6Sql {
  const literal = dataLiteral(data);
  const L = '143-ladder6';
  const sql = `${header(data.expect, day)}
do $c143$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_data constant jsonb := $l6$${literal}$l6$;
  u jsonb;
  x jsonb;
  e jsonb;
  rp record;
  v_entity text;
  v_kind text;
  v_why text;
  v_id bigint;
  v_ids jsonb;
  v_old jsonb;
  v_status text;
  v_np integer;
  v_cw integer;
  v_small boolean;
  v_in boolean;
  v_no integer;
  v_first integer;
  v_pano integer;
  v_rarity text;
  v_part integer;
  v_old_photo bigint;
  v_created integer[];
  v_createdp integer[];
  v_kept jsonb;
  v_has_variant boolean;
  v_done text[] := '{}';
  v_applied integer := 0;
  v_already integer := 0;
  v_left integer := 0;
  v_added integer := 0;
  v_zoomed integer := 0;
  v_approved integer := 0;
  v_cards integer := 0;
  v_new_cards integer := 0;
  v_panos integer := 0;
  v_locks integer := 0;
  v_active integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '${L}: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_photos') is null or to_regclass('public.cards_catalog') is null or to_regclass('public.cards_entities') is null
     or to_regclass('public.cards_panoramas') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_photos' and column_name = 'parts')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_entities' and column_name = 'age_lock') then
    raise exception '${L}: the cards tables of 001 to 118 are missing (cards_panoramas, cards_photos.parts, cards_entities.age_lock), nothing changed';
  end if;
  if to_regclass('public.cards_photodata1_log') is null then
    raise exception '${L}: 142-photo-data-1.sql is not applied (no cards_photodata1_log): apply 142 first, nothing changed';
  end if;
  v_has_variant := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant');

  -- the zoom of a fallback framing: additive, null is today's widest window
  alter table public.cards_photos add column if not exists zoom smallint;
  if not exists (select 1 from pg_constraint where conrelid = 'public.cards_photos'::regclass and conname = 'cards_photos_zoom_check') then
    alter table public.cards_photos add constraint cards_photos_zoom_check check (zoom is null or zoom between 101 and 250);
  end if;
  create table if not exists public.cards_ladder6_log (
    entity_id text constraint cards_ladder6_log_pkey primary key,
    applied_at timestamptz not null default now(),
    old jsonb not null,
    new jsonb not null
  );
  alter table public.cards_ladder6_log enable row level security;
  revoke all on table public.cards_ladder6_log from public, anon, authenticated;
  grant all on table public.cards_ladder6_log to service_role;
  -- nothing else writes these tables while the file reads and writes them (a publish PATCH, an append, the admin)
  lock table public.cards_photos, public.cards_catalog, public.cards_panoramas, public.cards_entities in share row exclusive mode;

  for u in select t.value from jsonb_array_elements(v_data -> 'units') as t(value) loop
    v_entity := u ->> 'entity';
    if exists (select 1 from public.cards_ladder6_log l where l.entity_id = v_entity) then
      v_already := v_already + 1;
      continue;
    end if;
    v_why := null;
    if not exists (select 1 from public.cards_entities e where e.id = v_entity) then
      v_why := 'the subject (it is not in cards_entities)';
    elsif exists (select 1 from public.cards_entities e where e.id = v_entity and e.age_lock) then
      v_why := 'the age lock (the pocket is locked)';
    end if;
    -- every row of the subject must still be the one the export showed
    if v_why is null and (select count(*) from public.cards_photos ph where ph.entity_id = v_entity) <> jsonb_array_length(u -> 'photos') then
      v_why := 'its photos (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'photos') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.entity_id = v_entity and ph.status = x ->> 'status'
                         and ph.slot = (x ->> 'slot')::integer and ph.focal_x = (x ->> 'fx')::integer and ph.focal_y = (x ->> 'fy')::integer) then
          v_why := 'photo ' || (x ->> 'id');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and (select count(*) from public.cards_catalog k where k.entity_id = v_entity and to_jsonb(k) ->> 'variant' is null) <> jsonb_array_length(u -> 'cards') then
      v_why := 'its cards (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'cards') as t(value) loop
        if not exists (select 1 from public.cards_catalog k where k.card_no = (x ->> 'no')::integer and k.entity_id = v_entity and k.rarity = x ->> 'rarity'
                         and k.part = (x ->> 'part')::integer and k.photo_id is not distinct from (x ->> 'photo')::bigint and k.in_packs = (x ->> 'in_packs')::boolean
                         and to_jsonb(k) ->> 'variant' is null) then
          v_why := 'card BV1-' || lpad(x ->> 'no', 4, '0');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and (select count(*) from public.cards_panoramas z where z.entity_id = v_entity) <> jsonb_array_length(u -> 'panos') then
      v_why := 'its panoramas (one more or one less)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'panos') as t(value) loop
        if not exists (select 1 from public.cards_panoramas z where z.pano_no = (x ->> 'no')::integer and z.entity_id = v_entity
                         and z.photo_id is not distinct from (x ->> 'photo')::bigint) then
          v_why := 'panorama P-' || lpad(x ->> 'no', 4, '0');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and jsonb_typeof(u -> 'lock') = 'object'
       and not exists (select 1 from public.cards_entities e where e.id = v_entity and e.lock_reasons = u #> '{lock,old}') then
      v_why := 'the lock reasons';
    end if;
    if v_why is null and (u ->> 'activate')::boolean and exists (select 1 from public.cards_entities e where e.id = v_entity and e.active) then
      v_why := 'its active flag (it is already active)';
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.entity_id = v_entity and ph.status = 'pending') then
          v_why := 'photo ' || (x ->> 'id') || ' (no longer pending)';
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
        if (x ->> 'twin')::boolean then
          -- a fallback row: its photo must already be the subject's, held by exactly one row
          if (select count(*) from public.cards_photos ph where ph.entity_id = v_entity and ph.sha1 = x ->> 'sha1') <> 1 then
            v_why := 'the photo of the fallback row ' || (x ->> 'key') || ' (not held by exactly one row)';
            exit;
          end if;
        elsif exists (select 1 from public.cards_photos ph where ph.source_page = x ->> 'page' or ph.sha1 = x ->> 'sha1') then
          v_why := 'the new photo ' || (x ->> 'page') || ' is already in cards_photos';
          exit;
        end if;
        if exists (select 1 from public.cards_photos ph where ph.entity_id = v_entity and ph.slot = (x ->> 'slot')::integer and ph.status in ('auto', 'approved')) then
          v_why := 'slot ' || (x ->> 'slot') || ' is held by a live photo';
          exit;
        end if;
      end loop;
    end if;
    if v_why is not null then
      v_left := v_left + 1;
      raise notice '${L}: % left alone: % changed since the export', v_entity, v_why;
      continue;
    end if;

    -- the rows before
    v_old := jsonb_build_object(
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'status', ph.status, 'review_note', ph.review_note, 'storage_path', ph.storage_path,
                   'file_focal_x', ph.file_focal_x, 'file_focal_y', ph.file_focal_y, 'file_parts', ph.file_parts, 'file_pano', ph.file_pano) order by ph.id), '[]'::jsonb)
                 from public.cards_photos ph where ph.id in (select (y.value ->> 'id')::bigint from jsonb_array_elements(u -> 'approve') as y(value))),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object('no', k.card_no, 'photo_id', k.photo_id, 'in_packs', k.in_packs, 'small_2x', k.small_2x) order by k.card_no), '[]'::jsonb)
                from public.cards_catalog k where k.entity_id = v_entity and to_jsonb(k) ->> 'variant' is null),
      'panos', (select coalesce(jsonb_agg(jsonb_build_object('no', z.pano_no, 'photo_id', z.photo_id) order by z.pano_no), '[]'::jsonb)
                from public.cards_panoramas z where z.entity_id = v_entity),
      'lock_reasons', (select e.lock_reasons from public.cards_entities e where e.id = v_entity),
      'active', (select e.active from public.cards_entities e where e.id = v_entity));
    select e2.kind into v_kind from public.cards_entities e2 where e2.id = v_entity;
    v_created := '{}';
    v_createdp := '{}';
    v_kept := '[]'::jsonb;

    -- 1. the new photos (approved, no file yet: the publish workflow cuts them); a fallback row is a second row of a photo of the subject
    v_ids := '{}'::jsonb;
    for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
      v_np := case when v_kind = 'group' then (x ->> 'parts')::integer else 1 end;
      v_cw := floor(least((x ->> 'width')::numeric, (x ->> 'height')::numeric * v_np * 5.5 / 8.5))::integer;
      if v_kind <> 'group' and (x ->> 'zoom') is not null then v_cw := floor(v_cw * 100.0 / (x ->> 'zoom')::integer)::integer; end if;
      insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, author_url, licence, licence_url, share_alike,
                                       checked_at, event_name, event_date, event_date_precision, event_precision, focal_x, focal_y, source_path,
                                       source_width, source_height, small_2x, status, review_note, sha1, quality, stage, news_only, parts, zoom)
      values (v_entity, (x ->> 'slot')::integer, 'commons', x ->> 'page', x ->> 'url', x ->> 'author', x ->> 'author_url', x ->> 'licence',
              x ->> 'licence_url', (x ->> 'share_alike')::boolean, (v_data ->> 'checked_on')::date, x ->> 'event', (x ->> 'date')::date, 'day', 'day',
              (x ->> 'fx')::integer, (x ->> 'fy')::integer, null, (x ->> 'width')::integer, (x ->> 'height')::integer, v_cw / v_np < 640,
              'approved', x ->> 'note', x ->> 'sha1', (x ->> 'quality')::smallint, (x ->> 'stage')::boolean, false,
              case when v_kind = 'group' then (x ->> 'parts')::smallint else null end, (x ->> 'zoom')::smallint)
      returning id into v_id;
      v_ids := v_ids || jsonb_build_object(x ->> 'key', v_id);
      v_added := v_added + 1;
      if (x ->> 'zoom') is not null then v_zoomed := v_zoomed + 1; end if;
    end loop;
    -- 2. the pending photos the lot accepts (the workflow cuts them too)
    for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
      update public.cards_photos set status = 'approved', review_note = x ->> 'note' where id = (x ->> 'id')::bigint;
      v_approved := v_approved + 1;
    end loop;

    -- 3. the editions, C U R SR UR L: a numbered card keeps its number, any other is numbered now (max + 1)
    for e in select t.value from jsonb_array_elements(u -> 'editions') as t(value) loop
      v_rarity := e ->> 'rarity';
      v_id := case when jsonb_typeof(e -> 'photo') = 'string' then (v_ids ->> (e ->> 'photo'))::bigint else (e ->> 'photo')::bigint end;
      select ph.status, ph.parts, ph.source_width, ph.source_height, ph.zoom, ph.storage_path, ph.source_path into rp from public.cards_photos ph where ph.id = v_id;
      v_np := case when v_kind = 'group' then (e ->> 'parts')::integer else 1 end;
      v_cw := floor(least(rp.source_width::numeric, rp.source_height::numeric * (case when v_kind = 'group' then v_np * 5.5 else 5.5 end) / 8.5))::integer;
      if v_kind <> 'group' and rp.zoom is not null then v_cw := floor(v_cw * 100.0 / rp.zoom)::integer; end if;
      v_in := rp.status in ('auto', 'approved') and (rp.storage_path is not null or rp.source_path is not null);
      v_first := null;
      for v_part in select g from generate_series(case when v_kind = 'group' then 1 else 0 end, case when v_kind = 'group' then v_np else 0 end) as g loop
        v_small := case when v_kind = 'group' then (v_cw * v_part / v_np - v_cw * (v_part - 1) / v_np) < 640 else v_cw < 640 end;
        select k.card_no, k.photo_id into v_no, v_old_photo from public.cards_catalog k
         where k.entity_id = v_entity and k.rarity = v_rarity and k.part = v_part and to_jsonb(k) ->> 'variant' is null;
        if found then
          update public.cards_catalog set photo_id = v_id, small_2x = v_small, in_packs = v_in where card_no = v_no;
          v_kept := v_kept || to_jsonb(v_no);
          -- a card of another type that shows the photo of this standard card follows it (141)
          if v_has_variant and v_rarity = 'C' then
            execute 'update public.cards_catalog set photo_id = $1, small_2x = $2 where entity_id = $3 and variant is not null and photo_id is not distinct from $4'
              using v_id, v_small, v_entity, v_old_photo;
          end if;
        else
          v_no := (select coalesce(max(card_no), 0) + 1 from public.cards_catalog);
          insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x)
          values (v_no, 'BV1-' || lpad(v_no::text, 4, '0'), v_entity, v_rarity, ${editionOf('v_rarity')}, v_id, v_in, v_part, v_small);
          v_created := v_created || v_no;
          v_new_cards := v_new_cards + 1;
        end if;
        if v_part <= 1 then v_first := v_no; end if;
        v_cards := v_cards + 1;
      end loop;
      -- the panorama of a group edition follows the photo of its first card
      if v_kind = 'group' then
        if exists (select 1 from public.cards_panoramas z where z.entity_id = v_entity and z.rarity = v_rarity) then
          update public.cards_panoramas set photo_id = v_id where entity_id = v_entity and rarity = v_rarity and photo_id is distinct from v_id;
        else
          v_pano := (select coalesce(max(pano_no), 0) + 1 from public.cards_panoramas);
          insert into public.cards_panoramas (pano_no, num, entity_id, rarity, edition, photo_id, parts, first_card)
          values (v_pano, 'P-' || lpad(v_pano::text, 4, '0'), v_entity, v_rarity, ${editionOf('v_rarity')}, v_id, v_np, v_first);
          v_createdp := v_createdp || v_pano;
          v_panos := v_panos + 1;
        end if;
      end if;
    end loop;
    -- 4. an edition that comes back loses its lock reason
    if jsonb_typeof(u -> 'lock') = 'object' then
      update public.cards_entities set lock_reasons = u #> '{lock,new}' where id = v_entity;
      v_locks := v_locks + 1;
    end if;
    -- 5. an idol with its six editions becomes active
    if (u ->> 'activate')::boolean then
      update public.cards_entities set active = true where id = v_entity;
      v_active := v_active + 1;
    end if;
    -- 6. the subject holds every edition the unit promised, each with a photo
    for v_rarity in select t.value from jsonb_array_elements_text(u -> 'final') as t(value) loop
      if not exists (select 1 from public.cards_catalog k where k.entity_id = v_entity and k.rarity = v_rarity and k.photo_id is not null and to_jsonb(k) ->> 'variant' is null) then
        raise exception '${L}: % would not hold its % edition with a photo, nothing changed', v_entity, v_rarity;
      end if;
    end loop;
    insert into public.cards_ladder6_log (entity_id, old, new)
    values (v_entity, v_old, u || jsonb_build_object('ids', v_ids, 'created', to_jsonb(v_created), 'created_panos', to_jsonb(v_createdp), 'kept', v_kept));
    v_done := v_done || v_entity;
    v_applied := v_applied + 1;
  end loop;
${checks(L, false)}

  if v_applied = 0 and v_already > 0 and v_left = 0 then
    raise notice '${L}: already applied (% subjects), nothing changed', v_already;
  end if;
  raise notice '${L}: % subjects applied, % already applied, % left alone (changed since the export)', v_applied, v_already, v_left;
  raise notice '${L}: new photos %, of them fallback zoom rows %, pending photos approved %', v_added, v_zoomed, v_approved;
  raise notice '${L}: cards with a photo %, of them new numbers %, new panoramas %, lock reasons %, idols activated %', v_cards, v_new_cards, v_panos, v_locks, v_active;
end $c143$;
`;

  const rollback = `-- 143-ladder6.rollback.sql (Bunnyverse Cards, lot CARDS-LADDER-6, ${day}; undoes 143-ladder6.sql)
--
-- What:   in ONE DO block, for every subject of cards_ladder6_log whose rows are still the ones 143 wrote: gives back its cards (photo_id, in_packs, small_2x),
--         deletes the cards and panoramas 143 numbered, gives back its panoramas, its approved pending photos (status pending, review_note, file columns), its lock
--         reasons and its active flag, removes the photos 143 added (their files, if the workflow cut them, stay in the bucket until its cleanup) and deletes its
--         log row. A subject changed since 143, or one whose new card a player owns, is left alone with a notice and keeps its log row. When the log is empty the table
--         and the zoom column are dropped.
-- Scope:  the cards move back first, then the photos (the triggers of 002 and 103 then agree with the cards). No XP, level, streak or badge.
-- Verify: select to_regclass('public.cards_ladder6_log') is null;   expect t (f when a notice says a subject was left alone)
-- Verify: select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved');   expect 0
-- Refuses: between 23:50 and 00:30 UTC. A check after the writes that fails rolls the whole file back.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $r143$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  l record;
  u jsonb;
  o jsonb;
  x jsonb;
  y jsonb;
  v_ids jsonb;
  v_why text;
  v_no integer;
  v_done text[] := '{}';
  v_back integer := 0;
  v_left integer := 0;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception '${L} rollback: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.cards_ladder6_log') is null then
    raise notice '${L} rollback: nothing to undo (no cards_ladder6_log)';
    return;
  end if;
  lock table public.cards_photos, public.cards_catalog, public.cards_panoramas, public.cards_entities in share row exclusive mode;

  for l in select g.entity_id, g.old, g.new from public.cards_ladder6_log g order by g.entity_id loop
    u := l.new;
    o := l.old;
    v_ids := coalesce(u -> 'ids', '{}'::jsonb);
    v_why := null;
    -- a player owns a card or a panorama 143 numbered: the subject is left alone
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created') as t(value) loop
      if exists (select 1 from public.cards_owned w where w.card_no = v_no) then
        v_why := 'a player owns card BV1-' || lpad(v_no::text, 4, '0');
        exit;
      end if;
    end loop;
    if v_why is null and to_regclass('public.cards_panoramas_owned') is not null then
      for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created_panos') as t(value) loop
        if exists (select 1 from public.cards_panoramas_owned w where w.pano_no = v_no) then
          v_why := 'a player owns panorama P-' || lpad(v_no::text, 4, '0');
          exit;
        end if;
      end loop;
    end if;
    -- every row must still be the one 143 wrote
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'editions') as t(value) loop
        if exists (select 1 from public.cards_catalog k where k.entity_id = l.entity_id and k.rarity = x ->> 'rarity' and to_jsonb(k) ->> 'variant' is null
                     and k.photo_id is distinct from (case when jsonb_typeof(x -> 'photo') = 'string' then (v_ids ->> (x ->> 'photo'))::bigint else (x ->> 'photo')::bigint end)) then
          v_why := 'the ' || (x ->> 'rarity') || ' edition';
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'approve') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (x ->> 'id')::bigint and ph.status = 'approved') then
          v_why := 'photo ' || (x ->> 'id');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null then
      for x in select t.value from jsonb_array_elements(u -> 'add') as t(value) loop
        if not exists (select 1 from public.cards_photos ph where ph.id = (v_ids ->> (x ->> 'key'))::bigint and ph.status = 'approved'
                         and ph.focal_x = (x ->> 'fx')::integer and ph.focal_y = (x ->> 'fy')::integer) then
          v_why := 'the new photo ' || (x ->> 'page');
          exit;
        end if;
      end loop;
    end if;
    if v_why is null and jsonb_typeof(u -> 'lock') = 'object'
       and not exists (select 1 from public.cards_entities e where e.id = l.entity_id and e.lock_reasons = u #> '{lock,new}') then
      v_why := 'the lock reasons';
    end if;
    if v_why is not null then
      v_left := v_left + 1;
      raise notice '${L} rollback: % left alone: % changed since 143', l.entity_id, v_why;
      continue;
    end if;
    -- the new panoramas and cards go first (a panorama points at its first card), then the cards 143 only moved are given back
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created_panos') as t(value) loop
      delete from public.cards_panoramas where pano_no = v_no;
    end loop;
    for v_no in select t.value::integer from jsonb_array_elements_text(u -> 'created') as t(value) loop
      delete from public.cards_catalog where card_no = v_no;
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'cards') as t(value) loop
      update public.cards_catalog set photo_id = (y ->> 'photo_id')::bigint, in_packs = (y ->> 'in_packs')::boolean, small_2x = (y ->> 'small_2x')::boolean
       where card_no = (y ->> 'no')::integer
         and (photo_id is distinct from (y ->> 'photo_id')::bigint or in_packs <> (y ->> 'in_packs')::boolean or small_2x <> (y ->> 'small_2x')::boolean);
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'panos') as t(value) loop
      update public.cards_panoramas set photo_id = (y ->> 'photo_id')::bigint where pano_no = (y ->> 'no')::integer and photo_id is distinct from (y ->> 'photo_id')::bigint;
    end loop;
    for y in select t.value from jsonb_array_elements(o -> 'photos') as t(value) loop
      update public.cards_photos set status = y ->> 'status', review_note = y ->> 'review_note', storage_path = y ->> 'storage_path',
             file_focal_x = (y ->> 'file_focal_x')::integer, file_focal_y = (y ->> 'file_focal_y')::integer, file_parts = (y ->> 'file_parts')::smallint,
             file_pano = (y ->> 'file_pano')::boolean
       where id = (y ->> 'id')::bigint;
    end loop;
    delete from public.cards_photos ph where ph.entity_id = l.entity_id
       and ph.id in (select (t.value)::text::bigint from jsonb_each(v_ids) as t(key, value));
    if jsonb_typeof(u -> 'lock') = 'object' then
      update public.cards_entities set lock_reasons = o -> 'lock_reasons' where id = l.entity_id;
    end if;
    update public.cards_entities set active = (o ->> 'active')::boolean where id = l.entity_id;
    delete from public.cards_ladder6_log where entity_id = l.entity_id;
    v_done := v_done || l.entity_id;
    v_back := v_back + 1;
  end loop;
${checks(`${L} rollback`, true)}

  if not exists (select 1 from public.cards_ladder6_log) then
    drop table public.cards_ladder6_log;
    if not exists (select 1 from public.cards_photos where zoom is not null) then
      alter table public.cards_photos drop constraint if exists cards_photos_zoom_check;
      alter table public.cards_photos drop column if exists zoom;
    end if;
  end if;
  raise notice '${L} rollback: % subjects given back, % left alone', v_back, v_left;
end $r143$;
`;
  return { sql, rollback, units: data.units.length };
}
