'use client';

// Owner console, tab GIFs (plan 17.8), shown only when the GIFs flag is on: "Blocked GIFs" with the still, "Blocked search words" and
// "Test a GIF search". The still comes from the owner-only still route (no-store). Lane D (CMD).

import { useState } from 'react';

import { formatDay, formatWhen } from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Panel, Table, TextInput, Toast, tdCls, trCls, useToast } from './ui';
import { failText, useLoad } from './use-load';

import type { GifBlockedView, GifTermView } from '@/lib/community/mod-client';
import type { ApiResult } from '@/lib/community/mod-client';

export interface GifsData { gifs: GifBlockedView[]; terms: GifTermView[] }
export interface GifSearchResult { verdict: string; category: string | null; rule: string | null; care: boolean; message: string | null }
export interface GifsTabProps { initial?: GifsData; unblock?: number | null; tested?: { q: string; result: GifSearchResult } | null }

async function loadGifs(): Promise<ApiResult<GifsData>> {
  const r = await adminApi.gifs();
  return r.ok ? { ok: true, data: { gifs: r.data.gifs, terms: r.data.terms } } : r;
}

export function GifsTab({ initial, unblock: unblockIn = null, tested: testedIn = null }: GifsTabProps): React.ReactElement {
  const load = useLoad(loadGifs, initial);
  const [ask, setAsk] = useState<number | null>(unblockIn);
  const [word, setWord] = useState('');
  const [q, setQ] = useState(testedIn?.q ?? '');
  const [result, setResult] = useState<GifSearchResult | null>(testedIn?.result ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const gifs = load.data?.gifs ?? [];
  const terms = load.data?.terms ?? [];
  const target = ask === null ? null : (gifs.find((g) => g.id === ask) ?? null);

  const unblock = async (): Promise<void> => {
    if (!target) return;
    setBusy(true);
    const r = await adminApi.unblockGif(target.id);
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      toast.say('GIF unblocked. The tombstones stay.');
      load.reload();
    } else setError(failText(r));
  };
  const addWord = async (): Promise<void> => {
    if (!word.trim()) return setError('Type a word first.');
    const r = await adminApi.addGifWord(word.trim());
    if (r.ok) {
      setWord('');
      setError(null);
      toast.say('Search word blocked.');
      load.reload();
    } else setError(failText(r));
  };
  const removeWord = async (t: GifTermView): Promise<void> => {
    if (!t.term) return;
    const r = await adminApi.removeGifWord(t.term);
    if (r.ok) {
      toast.say('Search word lifted.');
      load.reload();
    } else setError(failText(r));
  };
  const test = async (): Promise<void> => {
    if (!q.trim()) return setError('Type a search first.');
    const r = await adminApi.testGifSearch(q.trim());
    if (r.ok) {
      setResult(r.data.result);
      setError(null);
    } else setError(failText(r));
  };

  return (
    <div>
      <Heading sub="Blocked GIFs and search words. Space admins and moderators propose; you and global admins decide.">GIFs</Heading>
      <ErrorLine text={error} />
      <Loaded loading={load.loading} error={load.error}>
        <div className="flex flex-col gap-6">
          <section aria-labelledby="gif-blocked">
            <h3 id="gif-blocked" className="mb-2 text-base font-bold text-primary">Blocked GIFs</h3>
            {gifs.length === 0 ? (
              <p className="text-sm text-secondary">No blocked GIF.</p>
            ) : (
              <Table caption="Blocked GIFs" head={['Still', 'Alt', 'Id', 'Blocked by', 'Rule', 'When', 'Places removed', '']}>
                {gifs.map((g) => (
                  <tr key={g.id} className={trCls}>
                    <td className={tdCls}>
                      {g.has_still ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={adminApi.gifStillUrl(g.id)} alt={g.alt ?? 'Blocked GIF still'} width={64} height={64} className="h-16 w-16 rounded-lg border border-default object-cover" loading="lazy" />
                      ) : (
                        <span className="text-xs text-secondary">No still</span>
                      )}
                    </td>
                    <td className={tdCls}>{g.alt ?? ''}</td>
                    <td className={`${tdCls} font-mono text-xs`}>{g.provider ? `${g.provider} ` : ''}{g.gif_id ?? ''}</td>
                    <td className={tdCls}>{g.blocked_by ? `@${g.blocked_by}` : 'System'}</td>
                    <td className={tdCls}>{g.rule ? <Chip>{g.rule}</Chip> : ''}</td>
                    <td className={tdCls}>{formatWhen(g.at)}</td>
                    <td className={tdCls}>{g.places_removed}</td>
                    <td className={tdCls}><Btn small aria-label={`Unblock GIF ${g.gif_id ?? g.id}`} onClick={() => { setAsk(g.id); setError(null); }}>Unblock</Btn></td>
                  </tr>
                ))}
              </Table>
            )}
          </section>

          <section aria-labelledby="gif-words">
            <h3 id="gif-words" className="mb-2 text-base font-bold text-primary">Blocked search words</h3>
            <form className="mb-3 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void addWord(); }}>
              <Field label="Block a search word">{(id) => <TextInput id={id} value={word} maxLength={50} onChange={(e) => setWord(e.target.value)} />}</Field>
              <Btn type="submit" tone="primary">Add</Btn>
            </form>
            {terms.length === 0 ? (
              <p className="text-sm text-secondary">No blocked search word.</p>
            ) : (
              <Table caption="Blocked search words" head={['Word', 'Added by', 'When', '']}>
                {terms.map((t) => (
                  <tr key={t.id} className={trCls}>
                    <td className={`${tdCls} font-semibold`}>{t.term ?? ''}</td>
                    <td className={tdCls}>{t.added_by ? `@${t.added_by}` : 'System'}</td>
                    <td className={tdCls}>{formatDay(t.at)}</td>
                    <td className={tdCls}><Btn small aria-label={`Remove the word ${t.term ?? ''}`} onClick={() => void removeWord(t)}>Remove</Btn></td>
                  </tr>
                ))}
              </Table>
            )}
          </section>

          <Panel label="Test a GIF search">
            <h3 className="text-base font-bold text-primary">Test a GIF search</h3>
            <p className="mb-3 text-xs text-secondary">Runs the same check as the search route. Nothing is saved and nothing is sent to the provider.</p>
            <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void test(); }}>
              <Field label="Search words">{(id) => <TextInput id={id} value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />}</Field>
              <Btn type="submit" tone="primary">Test</Btn>
            </form>
            {result ? (
              <div role="status" aria-live="polite" className="mt-3 rounded-lg border border-default p-3">
                <p className="flex items-center gap-2 font-bold text-primary"><Chip tone={result.verdict === 'pass' ? 'ok' : 'warn'}>{result.verdict}</Chip>{result.category ?? 'no category'}{result.rule ? ` · ${result.rule}` : ''}</p>
                <p className="mt-1 text-sm text-primary">{result.message ?? (result.verdict === 'pass' ? 'Nothing matched. The search goes through.' : '')}{result.care ? ' The searcher gets the private care card.' : ''}</p>
              </div>
            ) : null}
          </Panel>
        </div>
      </Loaded>

      {target ? (
        <Dialog title="Unblock this GIF?" onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">The GIF can be sent again. Tombstones of removed messages stay as they are. Logged as gif_unblock.</p>
          <ErrorLine text={error} />
          <DialogFoot onCancel={() => setAsk(null)} confirm="Unblock" busy={busy} onConfirm={() => void unblock()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
