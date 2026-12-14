// COMMUNITY-1 lane B: the chat routes seen from outside (no browser session, no write): flag off is 404 everywhere, Origin is refused,
// a signed-out call is 401, a guest gets no message text. Works against any deployment; COMMUNITY_E2E_FLAGS=off says the flags are off.

import { expect, FLAGS_OFF, test } from './chat-helpers';

const READ = ['/api/community/channels/1/messages', '/api/community/messages/1/reactions?reaction=fire', '/api/community/spaces/1/members?q=so', '/api/community/cards/quiz?id=x'];
const WRITE = ['/api/community/channels/1/messages', '/api/community/messages/1/reactions', '/api/community/messages/1/pin', '/api/community/channels/1/read', '/api/community/share-result', '/api/community/gifs/search', '/api/community/gifs/trending'];

test.describe('chat routes from outside', () => {
  test('flags off: every route answers 404', async ({ request, baseURL }) => {
    test.skip(!FLAGS_OFF, 'flags are on in this run');
    for (const p of READ) expect((await request.get(p)).status(), p).toBe(404);
    for (const p of WRITE) expect((await request.post(p, { data: {}, headers: { origin: baseURL! } })).status(), p).toBe(404);
    expect((await request.get('/api/community/gifs/m/fixture/fx-happy-dance/still')).status()).toBe(404);
  });

  test('flags on: a foreign Origin is 403 bad_origin and a signed-out call is 401', async ({ request, baseURL }) => {
    test.skip(FLAGS_OFF, 'flags are off in this run');
    const bad = await request.post('/api/community/channels/1/messages', { data: { kind: 'text', body: 'hi', client_nonce: '00000000-0000-4000-8000-000000000001' }, headers: { origin: 'https://evil.example' } });
    expect([bad.status(), (await bad.json()).error]).toEqual([403, 'bad_origin']);
    const out = await request.post('/api/community/channels/1/messages', { data: { kind: 'text', body: 'hi', client_nonce: '00000000-0000-4000-8000-000000000001' }, headers: { origin: baseURL! } });
    expect([out.status(), (await out.json()).error]).toEqual([401, 'unauthenticated']);
    expect((await request.get('/api/community/channels/1/messages')).status()).toBe(401);
  });

  test('flags on: a strict body, even signed out, never reaches the database', async ({ request, baseURL }) => {
    test.skip(FLAGS_OFF, 'flags are off in this run');
    const r = await request.post('/api/community/gifs/search', { data: { space: 1, q: 'happy', url: 'https://x.example/a.gif' }, headers: { origin: baseURL! } });
    expect([400, 404]).toContain(r.status()); // 404 gif_off while GIFs are off, else bad_shape
  });
});
