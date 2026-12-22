// A local fake PostgREST that counts the requests it gets and answers with empty data (no database, no secret).
// Used by measure-quiz-page.test.ts (vitest) to count what the prerender of a page reads. One quiz row is synthesised for
// `quizzes?slug=eq.<slug>` (object accept), every other read answers an empty list, every single-object read a 406 (PGRST116).
import http from 'node:http';

export async function startFakePostgrest() {
  const hits = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const table = url.pathname.replace('/rest/v1/', '');
    hits.push({ method: req.method, table, query: url.searchParams.toString() });
    const object = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
    const slug = url.searchParams.get('slug');
    res.setHeader('content-type', 'application/json');
    if (table === 'quizzes' && !object && url.searchParams.get('select') === 'slug' && url.searchParams.get('order')?.startsWith('play_count')) {
      const limit = Number(url.searchParams.get('limit') ?? 1000);
      const total = Number(process.env.MEASURE_SLUGS ?? 40);
      res.setHeader('content-range', '0-0/*');
      res.end(JSON.stringify(Array.from({ length: Math.min(limit, total) }, (_, i) => ({ slug: `measure-quiz-${i}` }))));
      return;
    }
    // The scope of the site: only kpop rows exist in this fake, so a read for another site finds no row.
    const siteId = url.searchParams.get('site_id');
    if (table === 'quizzes' && object && slug?.startsWith('eq.') && (siteId === null || siteId === 'eq.kpop')) {
      const s = slug.slice(3);
      const questions = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, text: `Question ${i}?`, options: ['a', 'b', 'c', 'd'], answer: 0, type: 'multiple_choice' }));
      res.end(JSON.stringify({
        id: `id-${s}`, title: `Quiz ${s}`, slug: s, quiz_type: 'quiz', difficulty: 'easy', language: 'en', play_count: 100, total_score_sum: 500,
        total_completions: 50, like_count: 3, question_count: 10, created_at: '2026-01-01T00:00:00Z', cover_image_url: null, questions,
        status: 'published', group_id: 'g1', creator_id: 'c1', description: 'd',
        groups: { name: 'BTS', slug: 'bts', display_color: '#000', text_color: '#fff', fandom_name: 'ARMY', logo_url: null },
        profiles: { username: 'u', avatar_url: null, avatar_bg: '#000', avatar_text: '#fff', xp: 1 },
      }));
      return;
    }
    if (object) { res.statusCode = 406; res.end(JSON.stringify({ code: 'PGRST116', message: 'no rows', details: null, hint: null })); return; }
    res.setHeader('content-range', '*/0');
    res.end('[]');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, hits, close: () => new Promise((r) => server.close(r)) };
}
