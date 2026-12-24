// CM-5: the browser side of a cover photo answers with a sentence, never a raw code.
import { describe, expect, it } from 'vitest';

import { retractCover, uploadCover } from './cover-client';

const reply = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });

describe('uploadCover', () => {
  it('returns the upload id', async () => { expect(await uploadCover(blob, reply(200, { upload_id: 9 }))).toEqual({ ok: true, uploadId: 9 }); });
  it('shows the server sentence when there is one', async () => { expect(await uploadCover(blob, reply(422, { error: 'cover_invalid', message: 'This photo cannot be used.' }))).toEqual({ ok: false, message: 'This photo cannot be used.' }); });
  it('a new account and a busy day each get their own sentence', async () => {
    expect(await uploadCover(blob, reply(403, { error: 'account_too_new' }))).toMatchObject({ ok: false, message: expect.stringContaining('7 days') });
    expect(await uploadCover(blob, reply(429, { error: 'rate_limited' }))).toMatchObject({ ok: false, message: expect.stringContaining('Try again later') });
  });
  it('a network failure is a plain sentence', async () => {
    const down = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await uploadCover(blob, down)).toMatchObject({ ok: false });
  });
});

describe('retractCover', () => {
  it('posts the post id; success and "nothing waiting" both count as taken back, a network failure does not', async () => {
    let sent: { url: string; body: string } | null = null;
    const spy = (async (url: string, init: RequestInit) => { sent = { url: String(url), body: String(init.body) }; return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;
    expect(await retractCover(7, spy)).toBe(true);
    expect(sent!.body).toBe('{"post_id":7}');
    expect(sent!.url).toContain('/api/community/covers/retract');
    expect(await retractCover(7, reply(404, { error: 'cover_invalid' }))).toBe(true);
    expect(await retractCover(7, reply(500, {}))).toBe(false);
    expect(await retractCover(7, (async () => { throw new Error('net'); }) as unknown as typeof fetch)).toBe(false);
  });
});
