// AM06 (anti-brigade, rule a): the hide of a message is held back for a pile-on on one author ONLY when that author is an established, clean member
// (active member for author_member_days, nothing hidden by a human and no sanction in author_clean_days). PGlite, on top of C01 to C06, AM01, AM01v and the
// private AM04 and AM06 files. The private files live in docs/community/sql of the main checkout and are NEVER copied into the repo: when they are absent
// (CI, a fresh clone) the whole suite is skipped.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { nonce, seedWorld, uniqueText } from '../contract-cases';
import { SqlDriver } from '../sql/driver';
import { catalogue, freshDb, one, rows } from '../sql/harness';
import { evalVerify, verifyLines } from '../sql/verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => existsSync(path.join(d, 'AM06-brigade.sql')) && existsSync(path.join(d, 'AM04-raid.sql')));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'AM01-automod.sql', 'AM01v-validate.sql'] as const;
const T_DAY = '2026-12-14T11:00:00Z'; // 11:00 UTC: outside the 23:50 to 00:30 refusal of AM06
const DAY = 86_400_000;
const SETTINGS = `insert into public.cm_automod_settings (key, value) values ('night', '{"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}'::jsonb), ('report_tenure_days', '7'::jsonb), ('minor_risk_reports_per_day', '3'::jsonb)
  on conflict (key) do update set value = excluded.value`;
// five reporters, joined far apart (rule b needs three that joined within 48 hours) and long enough ago to count
const REPORTERS = [['noor', 120], ['sol', 100], ['mira', 80], ['pablo', 60], ['hanbyul', 40]] as const;

describe.skipIf(!DIR)('AM06 rule a: the author must be an established, clean member to be protected', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U = (k: string): string => d.world.user[k]!;
  type Rep = { report_id: number; hidden: boolean; effects: { alerts?: Array<{ kind: string }> } };
  const report = (k: string, id: number): Promise<Rep> =>
    d.call('service', 'cm_report', { p_actor: U(k), p_site: 'kpop', p_target_type: 'message', p_target_id: String(id), p_reason: 'insult' }) as Promise<Rep>;
  const send = async (k: string): Promise<number> => {
    await d.advance(20_000);
    return ((await d.call('service', 'cm_send', { p_actor: U(k), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
  };
  const status = (id: number): Promise<string> => one<string>(db, `select status from public.cm_messages where id = $1`, [id]);
  const joinedDaysAgo = (k: string, days: number): Promise<unknown> => db.exec(`update public.cm_members set joined_at = now() - interval '${days} days' where user_id = '${U(k)}'`);
  /** An old row of the audit log about the author (the log is append-only: inserted, never changed). */
  const logAction = (author: string, action: string, role: string, automated: boolean, daysAgo: number): Promise<unknown> => {
    const onMember = action === 'mute' || action === 'warn' || action === 'ban';
    return db.query(
      `insert into public.cm_mod_actions (at, site_id, space_id, actor_id, actor_role, action, target_type, target_id, target_user, automated, bundle_id)
       values (now() - make_interval(days => $1::int), 'kpop', $2, $3, $4, $5, $6, $7, $8, $9, nextval('public.cm_bundle_seq'))`,
      [daysAgo, d.world.space.stay, role === 'system' ? null : U('lucie'), role, action, onMember ? 'member' : 'message', onMember ? U(author) : '1', U(author), automated],
    );
  };

  /**
   * One pile-on: five reports on three messages of `author` within the hour (one reporter on the first, one on the second, three on the third, which reaches weight 3).
   * The clock of the rows moves 8 days first, so no report of an earlier scenario is in the 7 days of rule c or the hour of rule a.
   */
  async function pileOn(author: string, memberDays: number, before: () => Promise<unknown> = async () => undefined): Promise<{ last: Rep; ids: number[]; all: Rep[] }> {
    await d.advance(8 * DAY);
    for (const [k, days] of REPORTERS) await joinedDaysAgo(k, days);
    await joinedDaysAgo(author, memberDays);
    const ids = [await send(author), await send(author), await send(author)];
    await before(); // after the sends: a member who left cannot write
    const all: Rep[] = [await report('noor', ids[0]!), await report('sol', ids[1]!), await report('mira', ids[2]!), await report('pablo', ids[2]!), await report('hanbyul', ids[2]!)];
    return { last: all[4]!, ids, all };
  }
  const brigadeAlerts = (r: Rep[]): number => r.reduce((n, x) => n + (x.effects?.alerts ?? []).filter((a) => a.kind === 'brigade').length, 0);

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    d = await SqlDriver.create(db); // empties every cm_ table, so the private files go in after it
    await seedWorld(d);
    await db.exec(priv('AM04-raid.sql'));
    await db.exec(priv('AM06-brigade.sql'));
    await db.exec(SETTINGS);
    await db.exec(`update public.cm_spaces set opened_at = now() - interval '200 days' where id = ${d.world.space.stay}`);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  it('the file: its Verify lines hold (the two new keys too), ONE DO block, no dash or ellipsis character', async () => {
    const sql = priv('AM06-brigade.sql');
    const lines = verifyLines(sql);
    expect(lines.length).toBeGreaterThanOrEqual(5);
    for (const v of lines) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(lines.some((v) => v.sql.includes('author_member_days') && v.expect === '7, 30')).toBe(true);
    expect(sql.match(/^do \$am06\$$/gm)?.length).toBe(1);
    expect(sql.match(/^end \$am06\$;$/gm)?.length).toBe(1);
    expect(sql).not.toMatch(/[\u2013\u2014\u2026]/);
    expect(priv('AM06-brigade.rollback.sql')).not.toMatch(/[\u2013\u2014\u2026]/);
  });

  it('1. a new account (member for 3 days): five reports on three messages in an hour hide the message normally, no brigade hold, no brigade alert', async () => {
    const { last, ids, all } = await pileOn('yuna', 3);
    expect(last.hidden).toBe(true);
    expect(await status(ids[2]!)).toBe('hidden');
    expect(brigadeAlerts(all)).toBe(0);
  });

  it('2. an old clean account (8 days, nothing in 30 days): the hide is held back and ONE brigade alert goes out, as before', async () => {
    const { last, ids, all } = await pileOn('yuna', 8);
    expect(last.hidden).toBe(false);
    expect(await status(ids[2]!)).toBe('visible');
    expect(brigadeAlerts(all)).toBe(1);
    expect(await one(db, `select count(*) from public.cm_reports where target_type = 'message' and target_id = $1 and status = 'open'`, [String(ids[2])])).toBe(3);
  });

  it('the bot and a human hide older than 30 days do not count against the author; a member who left is not an active member', async () => {
    const a = await pileOn('yuna', 20, async () => { await logAction('yuna', 'hide', 'system', true, 5); await logAction('yuna', 'hide', 'moderator', false, 31); });
    expect(a.last.hidden).toBe(false);
    expect(brigadeAlerts(a.all)).toBe(1);
    const b = await pileOn('yuna', 20, async () => { await db.exec(`update public.cm_members set status = 'left', left_at = now() where user_id = '${U('yuna')}'`); });
    await db.exec(`update public.cm_members set status = 'active', left_at = null where user_id = '${U('yuna')}'`);
    expect(b.last.hidden).toBe(true);
    expect(brigadeAlerts(b.all)).toBe(0);
  });

  it('3. an old account hidden by a human, or sanctioned, in the last 30 days: hidden normally, no brigade hold', async () => {
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['human hide 10 days ago', () => logAction('yuna', 'hide', 'moderator', false, 10)],
      ['human delete 29 days ago', () => logAction('yuna', 'delete', 'space_admin', false, 29)],
      ['mute 5 days ago', () => logAction('yuna', 'mute', 'moderator', false, 5)],
      ['warn 20 days ago', () => logAction('yuna', 'warn', 'moderator', false, 20)],
      ['community ban 2 days ago', () => logAction('yuna', 'ban', 'owner', false, 2)],
    ];
    for (const [name, before] of cases) {
      const { last, ids, all } = await pileOn('yuna', 60, before);
      expect(last.hidden, name).toBe(true);
      expect(await status(ids[2]!), name).toBe('hidden');
      expect(brigadeAlerts(all), name).toBe(0);
    }
  });

  /** Like logAction, but returns the id and the bundle of the row, and takes a detail (undo_of) and a target. */
  const logRow = async (author: string, action: string, role: string, automated: boolean, daysAgo: number, opts: { target?: string; detail?: Record<string, unknown>; bundle?: number } = {}): Promise<{ id: number; bundle: number }> => {
    const onMember = ['mute', 'warn', 'ban', 'unmute', 'unban'].includes(action);
    const r = await db.query<{ id: number; bundle_id: number }>(
      `insert into public.cm_mod_actions (at, site_id, space_id, actor_id, actor_role, action, target_type, target_id, target_user, automated, bundle_id, detail)
       values (now() - make_interval(days => $1::int), 'kpop', $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10::bigint, nextval('public.cm_bundle_seq')), $11::jsonb) returning id, bundle_id`,
      [daysAgo, d.world.space.stay, role === 'system' ? null : U('lucie'), role, action, onMember ? 'member' : 'message', onMember ? U(author) : (opts.target ?? '1'), U(author), automated, opts.bundle ?? null, JSON.stringify(opts.detail ?? {})],
    );
    return { id: Number(r.rows[0]!.id), bundle: Number(r.rows[0]!.bundle_id) };
  };
  const liftedSanction = (author: string, kind: 'mute' | 'ban', actionId: number): Promise<unknown> =>
    db.query(`insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, action_id, lifted_at) values ('kpop', 'space', $1, $2, $3, $4, now())`, [d.world.space.stay, U(author), kind, actionId]);

  it('4. a human hide or sanction that was REVERSED does not count against the author: the hold and ONE alert stay (restore, undo, appeal won, sanction lifted, unmute)', async () => {
    await d.advance(40 * DAY); // the rows of the cases above are out of the 30 days
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['human hide then restore of the same message', async () => { await logRow('yuna', 'hide', 'moderator', false, 10); await logRow('yuna', 'restore', 'moderator', false, 9); }],
      ['human hide undone within its bundle', async () => { const h = await logRow('yuna', 'hide', 'moderator', false, 10); await logRow('yuna', 'restore', 'moderator', false, 10, { detail: { undo_of: h.bundle } }); }],
      ['human delete, appeal reversed', async () => {
        const h = await logRow('yuna', 'delete', 'space_admin', false, 12);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'it was fine', 'reversed', now())`, [h.bundle, h.id, U('yuna')]);
      }],
      ['warn, appeal reversed', async () => {
        const w = await logRow('yuna', 'warn', 'moderator', false, 6);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'not fair', 'reversed', now())`, [w.bundle, w.id, U('yuna')]);
      }],
      ['mute lifted by a won appeal', async () => {
        const m = await logRow('yuna', 'mute', 'moderator', false, 4);
        await liftedSanction('yuna', 'mute', m.id);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'unfair', 'reversed', now())`, [m.bundle, m.id, U('yuna')]);
      }],
      ['automatic mute, lifted on appeal', async () => {
        const m = await logRow('yuna', 'mute', 'system', true, 3);
        await liftedSanction('yuna', 'mute', m.id);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'bot error', 'reversed', now())`, [m.bundle, m.id, U('yuna')]);
      }],
    ];
    for (const [name, before] of cases) {
      const { last, ids, all } = await pileOn('yuna', 60, before);
      expect(last.hidden, name).toBe(false);
      expect(await status(ids[2]!), name).toBe('visible');
      expect(brigadeAlerts(all), name).toBe(1);
    }
  });

  it('5. controls: an appeal that was upheld, a restore of ANOTHER message, an unlifted sanction (human or automatic) and a human hide still count: hidden normally, no brigade hold', async () => {
    await d.advance(40 * DAY);
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['human hide, appeal upheld (decision stands)', async () => {
        const h = await logRow('yuna', 'hide', 'moderator', false, 10);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'please', 'upheld', now())`, [h.bundle, h.id, U('yuna')]);
      }],
      ['human hide of message 1, restore of message 2', async () => { await logRow('yuna', 'hide', 'moderator', false, 10); await logRow('yuna', 'restore', 'moderator', false, 9, { target: '2' }); }],
      ['human hide, an open appeal only', async () => {
        const h = await logRow('yuna', 'hide', 'moderator', false, 10);
        await db.query(`insert into public.cm_appeals (bundle_id, action_id, user_id, body, status, due_at) values ($1, $2, $3, 'please', 'open', now() + interval '3 days')`, [h.bundle, h.id, U('yuna')]);
      }],
      ['automatic mute, never lifted (no lifted_at, no appeal)', () => logRow('yuna', 'mute', 'system', true, 3)],
      ['human ban, never lifted', () => logRow('yuna', 'ban', 'moderator', false, 3)],
      ['mute lifted early by a moderator, no appeal', async () => { const m = await logRow('yuna', 'mute', 'moderator', false, 4); await liftedSanction('yuna', 'mute', m.id); await logRow('yuna', 'unmute', 'moderator', false, 3); }],
      ['ban lifted early (unban), no appeal', async () => { const m = await logRow('yuna', 'ban', 'moderator', false, 4); await liftedSanction('yuna', 'ban', m.id); await logRow('yuna', 'unban', 'moderator', false, 3); }],
      ['mute undone within its bundle, no appeal', async () => { const m = await logRow('yuna', 'mute', 'moderator', false, 4); await logRow('yuna', 'unmute', 'moderator', false, 4, { detail: { undo_of: m.bundle } }); }],
      ['automatic warn, no appeal', () => logRow('yuna', 'warn', 'system', true, 2)],
    ];
    for (const [name, before] of cases) {
      await d.advance(40 * DAY); // each case alone: the rows of the one before are out of the 30 days
      const { last, ids, all } = await pileOn('yuna', 90, before);
      expect(last.hidden, name).toBe(true);
      expect(await status(ids[2]!), name).toBe('hidden');
      expect(brigadeAlerts(all), name).toBe(0);
    }
  });

  it('6. a reversed row next to a live one: the live one still counts', async () => {
    await d.advance(40 * DAY);
    const { last, all } = await pileOn('yuna', 90, async () => {
      await logRow('yuna', 'hide', 'moderator', false, 10);
      await logRow('yuna', 'restore', 'moderator', false, 9);
      await logRow('yuna', 'mute', 'moderator', false, 4, {});
    });
    expect(last.hidden).toBe(true);
    expect(brigadeAlerts(all)).toBe(0);
  });

  it('a value of 0 turns a condition off', async () => {
    await d.advance(40 * DAY); // the sanctions of the cases above are out of the 30 days
    const keep = await one<unknown>(db, `select value from public.cm_automod_settings where key = 'brigade'`);
    await db.exec(`update public.cm_automod_settings set value = value || '{"author_member_days": 0}'::jsonb where key = 'brigade'`);
    const young = await pileOn('yuna', 1);
    expect(young.last.hidden).toBe(false); // the age condition is off: a member of 1 day is protected
    await db.exec(`update public.cm_automod_settings set value = value || '{"author_clean_days": 0}'::jsonb where key = 'brigade'`);
    const dirty = await pileOn('yuna', 1, () => logAction('yuna', 'mute', 'moderator', false, 3));
    expect(dirty.last.hidden).toBe(false); // both off: the old rule a
    await db.query(`update public.cm_automod_settings set value = $1::jsonb where key = 'brigade'`, [JSON.stringify(keep)]);
  });

  it('a second run changes nothing and keeps the owner\'s values; a row without the two keys gets them; rollback then the file again works', async () => {
    await d.advance(40 * DAY);
    const sql = priv('AM06-brigade.sql');
    const rb = priv('AM06-brigade.rollback.sql');
    const before = await catalogue(db);
    await db.exec(`update public.cm_automod_settings set value = value || '{"author_member_days": 14}'::jsonb where key = 'brigade'`);
    await db.exec(sql);
    expect(await catalogue(db)).toBe(before);
    expect(await one(db, `select value ->> 'author_member_days' from public.cm_automod_settings where key = 'brigade'`)).toBe('14');
    await db.exec(`update public.cm_automod_settings set value = value || '{"author_member_days": 7}'::jsonb where key = 'brigade'`);

    await db.exec(`update public.cm_automod_settings set value = (value - 'author_member_days' - 'author_clean_days') || '{"author_reports": 6}'::jsonb where key = 'brigade'`);
    await db.exec(sql);
    expect(await rows(db, `select value ->> 'author_reports' a, value ->> 'author_member_days' m, value ->> 'author_clean_days' c from public.cm_automod_settings where key = 'brigade'`)).toEqual([{ a: '6', m: '7', c: '30' }]);
    await db.exec(`update public.cm_automod_settings set value = value || '{"author_reports": 5}'::jsonb where key = 'brigade'`);

    await db.exec(rb);
    for (const v of verifyLines(rb)) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'brigade'`)).toBe(0);
    expect(await one(db, `select public.cm_raid_patched()`)).toBe(true);
    await db.exec(rb); // a second rollback changes nothing and does not fail

    await db.exec(sql);
    expect(await catalogue(db)).toBe(before);
    for (const v of verifyLines(sql)) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    const again = await pileOn('yuna', 3);
    expect(again.last.hidden).toBe(true);
    const old = await pileOn('yuna', 30);
    expect(old.last.hidden).toBe(false);
  });

  it('the two reads of the new condition use an index', async () => {
    await db.exec('set enable_seqscan = off');
    const plan = async (sql: string): Promise<string> => (await rows<Record<string, string>>(db, `explain ${sql}`)).map((r) => r['QUERY PLAN']).join('\n');
    expect(await plan(`select 1 from public.cm_members m where m.space_id = 1 and m.user_id = '${U('yuna')}' and m.status = 'active' and m.joined_at <= now()`)).toMatch(/cm_members_(space_user_key|user_status_idx)/);
    expect(await plan(`select 1 from public.cm_mod_actions x where x.target_user = '${U('yuna')}' and x.at > now() - interval '30 days'`)).toMatch(/cm_mod_actions_target_idx/);
    await db.exec('reset enable_seqscan');
  });
});
