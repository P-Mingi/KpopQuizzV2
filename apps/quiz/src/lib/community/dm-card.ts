// CM-6: the closed shape of a direct message card (the SQL check cm_dm_card_ok of CM-DM01, word for word): a game or a share, known keys only,
// each of a strict type, never a free text or a link. The route checks it before the RPC, the fake store with the same function.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** cm_dm_card_ok: known keys only, each of a strict type. */
export function dmCardOk(c: unknown): boolean {
  const spec: Record<string, Record<string, string>> = {
    duel: { battle: 'u', quiz: 'u?', n: 'i' },
    duel_result: { battle: 'u', a: 'u', a_score: 'i', b: 'u', b_score: 'i', n: 'i' },
    beat: { game: 'k', ref: 'k', score: 'i', n: 'i', time_ms: 'i?' },
    dle: { game: 'k', date: 'd', guesses: 'i', won: 'b', rows: 'a?' },
    quiz: { quiz: 'u' },
    post: { post: 'i' },
  };
  if (c === null || typeof c !== 'object' || Array.isArray(c) || JSON.stringify(c).length > 1000) return false;
  const o = c as Record<string, unknown>;
  const s = typeof o.t === 'string' ? spec[o.t] : undefined;
  if (!s) return false;
  for (const k of Object.keys(o)) if (k !== 't' && !(k in s)) return false;
  for (const [k, ty0] of Object.entries(s)) {
    const v = o[k];
    if (v === undefined) { if (ty0.endsWith('?')) continue; return false; }
    const ty = ty0.replace('?', '');
    if (ty === 'i') { if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 10_000_000) return false; }
    else if (ty === 'b') { if (typeof v !== 'boolean') return false; }
    else if (ty === 'a') { if (!Array.isArray(v) || v.length > 12 || !v.every((e) => typeof e === 'number' && Number.isInteger(e) && e >= 0 && e <= 99)) return false; }
    else if (typeof v !== 'string') return false;
    else if (ty === 'u') { if (!UUID_RE.test(v)) return false; }
    else if (ty === 'd') { if (!/^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(v)) return false; }
    else if (ty === 'k') { if (!/^[A-Za-z0-9_-]{1,40}$/.test(v)) return false; }
    else return false;
  }
  if (o.t === 'beat' && o.game !== 'quiz' && o.game !== 'blindtest') return false;
  return true;
}
