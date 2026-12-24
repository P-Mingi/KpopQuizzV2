// CM-7: the private Discord alerts. Two webhooks from the environment, a closed set of fields (a text or a handle slipped in is never written), after the answer, a failure is
// swallowed and counted, 15 minutes of merging except a P0, a dead webhook stops, a 429 waits once. The URLs never appear in a message, a log or the stats.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanName, deliverAlert, discordStats, modAlert, render, useDiscord } from './discord';

import type { AlertFields } from './discord';

const URGENT_URL = 'https://discord.com/api/webhooks/123456789012345678/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const QUEUE_URL = 'https://discord.com/api/webhooks/987654321098765432/BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const ENV = { DISCORD_MOD_URGENT_WEBHOOK_URL: URGENT_URL, DISCORD_MOD_QUEUE_WEBHOOK_URL: QUEUE_URL, DISCORD_MOD_OWNER_ID: '555555555555555555' };
const ORIGIN = 'https://kpopquiz.org';

type Call = { url: string; body: { content: string; allowed_mentions: { parse: string[]; users: string[] } } };
function net(status: number | number[] = 204, retryAfter?: string) {
  const calls: Call[] = [];
  const queue = Array.isArray(status) ? [...status] : null;
  const fn = vi.fn(async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const s = queue ? (queue.shift() ?? 204) : status;
    return { status: s, headers: { get: (n: string) => (n.toLowerCase() === 'retry-after' ? (retryAfter ?? null) : null) } };
  });
  return { fn: fn as never, calls };
}

let t = 1_000_000;
beforeEach(() => { t = 1_000_000; });
afterEach(() => { useDiscord(null); vi.restoreAllMocks(); });
const setup = (n: ReturnType<typeof net>, env: Record<string, string | undefined> = ENV, sleeps: number[] = []): void =>
  useDiscord({ fetch: n.fn, env, now: () => t, sleep: async (ms) => { sleeps.push(ms); } });

describe('render: only the closed fields, never a text or a handle', () => {
  const smuggled = { ref: 1042, space: 'K-pop Lounge', room: 'chat', text: 'SECRET words', body: 'SECRET', message: 'SECRET', handle: 'noor_once', username: 'noor_once', user_id: '11111111-1111-4111-8111-111111111111', reporter: 'mira_reads', age: 15 } as unknown as AlertFields;
  it('a P0 with extra properties never writes them', () => {
    const out = render('p0', smuggled, ORIGIN, null);
    expect(out).toBe('[P0] Report 1042 | K-pop Lounge, chat\nOpen: https://kpopquiz.org/admin/community?tab=escalations');
    for (const bad of ['SECRET', 'noor_once', 'mira_reads', '11111111', '15']) expect(out).not.toContain(bad);
  });
  it('every kind, with every field and extra ones, never carries the smuggled values', () => {
    for (const kind of ['p0', 'raid', 'lockdown', 'escalation', 'brigade', 'space_request'] as const) {
      const out = render(kind, { ...smuggled, level: 3, counts: { refusals: 8, authors: 5, minutes: 5, votes: 5 }, at: '2026-12-24T03:12:00Z', site: 'kpop' }, ORIGIN, null);
      expect(out, kind).not.toMatch(/SECRET|noor_once|mira_reads|11111111/);
      expect(out.length, kind).toBeLessThan(1500);
    }
  });
  it('a ref with unsafe characters is dropped, a space name loses mentions, links, line breaks and backticks', () => {
    expect(render('p0', { ref: '12 @everyone', space: 'x' }, ORIGIN, null)).not.toContain('everyone');
    const n = cleanName('Fan @everyone <@123> https://evil.example/x\n`rm`');
    expect(n).not.toMatch(/[@<>`\n/:]/);
    expect(cleanName('a'.repeat(100))!.length).toBe(40);
    expect(cleanName('@@@')).toBeNull();
    expect(cleanName(null)).toBeNull();
  });
  it('a space request shows the name of our group or "custom name", the site, the votes, and points at the console', () => {
    expect(render('space_request', { space: 'Stray Kids', site: 'kpop', counts: { votes: 5 } }, ORIGIN, null)).toBe('[SPACE] New request: Stray Kids | kpop | 5 votes | the reason is in the console\nOpen: https://kpopquiz.org/admin/community?tab=unlock#space-requests');
    expect(render('space_request', {}, `${ORIGIN}/`, null)).toContain('New request: custom name');
  });
  it('a raid reads like the spec: level, room, counts, time', () => {
    expect(render('raid', { level: 3, space: 'K-pop Lounge', room: 'chat', counts: { refusals: 8, authors: 5, minutes: 5 }, at: '2026-12-24T03:12:00Z' }, ORIGIN, null))
      .toBe('[RAID 3] K-pop Lounge, chat | 8 refusals, 5 authors in 5 min\nAt 03:12 UTC\nOpen: https://kpopquiz.org/admin/community?tab=escalations');
  });
  it('the owner mention is on an urgent alert only', () => {
    expect(render('p0', {}, ORIGIN, '<@555555555555555555>')).toMatch(/^<@555555555555555555> \[P0\]/);
    expect(render('brigade', {}, ORIGIN, '<@555555555555555555>')).not.toContain('<@');
  });
});

describe('deliverAlert', () => {
  it('no webhook set, or a malformed one: skipped, nothing sent, counted, no throw', async () => {
    const n = net(); setup(n, {});
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    setup(n, { DISCORD_MOD_URGENT_WEBHOOK_URL: 'https://evil.example/api/webhooks/123456789012/AAAAAAAAAAAAAAAAAAAAAAAA', DISCORD_MOD_QUEUE_WEBHOOK_URL: 'http://discord.com/api/webhooks/123456789012/AAAAAAAAAAAAAAAAAAAAAAAA' });
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    expect(await deliverAlert('brigade', {}, ORIGIN)).toBe(false);
    expect(n.calls.length).toBe(0);
    expect(discordStats().skipped).toBe(2);
  });

  it('an urgent kind goes to the urgent webhook, a queue kind to the queue one', async () => {
    const n = net(); setup(n);
    expect(await deliverAlert('p0', { ref: 7 }, ORIGIN)).toBe(true);
    expect(await deliverAlert('space_request', { space: 'custom name' }, ORIGIN)).toBe(true);
    expect(await deliverAlert('brigade', { space: 'A' }, ORIGIN)).toBe(true);
    expect(n.calls.map((c) => c.url)).toEqual([URGENT_URL, QUEUE_URL, QUEUE_URL]);
    expect(discordStats().sent).toBe(3);
  });

  it('the mention list is empty for everyone but the owner of an urgent alert, and @everyone can never fire', async () => {
    const n = net(); setup(n);
    await deliverAlert('p0', { space: '@everyone @here' }, ORIGIN);
    await deliverAlert('brigade', { space: 'A' }, ORIGIN);
    expect(n.calls[0]!.body.allowed_mentions).toEqual({ parse: [], users: ['555555555555555555'] });
    expect(n.calls[1]!.body.allowed_mentions).toEqual({ parse: [], users: [] });
    expect(n.calls[0]!.body.content).not.toContain('@everyone');
    const n2 = net(); setup(n2, { ...ENV, DISCORD_MOD_OWNER_ID: 'not-a-number' });
    await deliverAlert('p0', {}, ORIGIN);
    expect(n2.calls[0]!.body.allowed_mentions).toEqual({ parse: [], users: [] });
  });

  it('the payload has the content and the mention rule only, and the URL is never in it', async () => {
    const n = net(); setup(n);
    await deliverAlert('p0', { ref: 1 }, ORIGIN);
    expect(Object.keys(n.calls[0]!.body).sort()).toEqual(['allowed_mentions', 'content']);
    expect(JSON.stringify(n.calls[0]!.body)).not.toContain('webhooks');
    expect(JSON.stringify(discordStats())).not.toContain('webhooks');
  });

  it('200 raid alerts in a row make 1 message in 15 minutes; a different room or the 16th minute sends again; a P0 is never merged', async () => {
    const n = net(); setup(n);
    for (let i = 0; i < 200; i++) await deliverAlert('raid', { space: 'K-pop Lounge', room: 'chat', level: 3 }, ORIGIN);
    expect(n.calls.length).toBe(1);
    expect(discordStats().merged).toBe(199);
    await deliverAlert('raid', { space: 'K-pop Lounge', room: 'board' }, ORIGIN);
    expect(n.calls.length).toBe(2);
    t += 16 * 60_000;
    await deliverAlert('raid', { space: 'K-pop Lounge', room: 'chat' }, ORIGIN);
    expect(n.calls.length).toBe(3);
    for (let i = 0; i < 5; i++) await deliverAlert('p0', { ref: 9 }, ORIGIN);
    expect(n.calls.length).toBe(8);
  });

  it('a network error, a 500 and a thrown fetch are swallowed and counted', async () => {
    const n = net(500); setup(n);
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    useDiscord({ fetch: (async () => { throw new Error('down'); }) as never, env: ENV });
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    expect(discordStats().failed).toBe(1);
  });

  it('a 429 waits for Retry-After (3 seconds at most) once, then sends again; a second 429 gives up', async () => {
    const sleeps: number[] = [];
    const n = net([429, 204], '1.5'); setup(n, ENV, sleeps);
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(true);
    expect(sleeps).toEqual([1500]);
    const s2: number[] = []; const n2 = net([429, 429], '30'); setup(n2, ENV, s2);
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    expect(s2).toEqual([3000]);
    expect(n2.calls.length).toBe(2);
  });

  it('a 404 stops that webhook for this process (no retry on every alert), the other one still works', async () => {
    const n = net([404]); setup(n);
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    expect(await deliverAlert('p0', {}, ORIGIN)).toBe(false);
    expect(n.calls.length).toBe(1);
    expect(discordStats().stopped).toEqual(['urgent']);
    expect(await deliverAlert('brigade', {}, ORIGIN)).toBe(true);
  });

  it('nothing is logged: no URL in console output', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const n = net(404); setup(n);
    await deliverAlert('p0', {}, ORIGIN);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});

describe('modAlert runs after the answer and never throws', () => {
  it('returns at once and sends on its own', async () => {
    const n = net(); setup(n);
    expect(modAlert('space_request', { space: 'custom name', site: 'kpop' }, ORIGIN)).toBeUndefined();
    await vi.waitFor(() => expect(n.calls.length).toBe(1));
    expect(n.calls[0]!.body.content).toContain('custom name');
  });
  it('with no webhook set nothing happens and nothing throws', async () => {
    const n = net(); setup(n, {});
    expect(() => modAlert('p0', {}, ORIGIN)).not.toThrow();
    await vi.waitFor(() => expect(discordStats().skipped).toBe(1));
    expect(n.calls.length).toBe(0);
  });
});
