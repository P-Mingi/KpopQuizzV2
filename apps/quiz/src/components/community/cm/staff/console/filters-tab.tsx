'use client';

// Owner console, tab Filters (board S32 states 1, 5, 6, 7, 8): term lists by category with counts, add and remove (remove asks first),
// the near-a-name toggle, hidden terms for abuse and self-harm until "Show terms", the staff proposals strip (empty: no route yet),
// the TERM TESTER (the write route's engine on a sentence, nothing saved) and the link allowlist. Lane D (CMD).

import { useState } from 'react';

import {
  CATEGORIES, LANGS, LANG_LABEL, QUICK_SENTENCES, SITE_CHOICE, TERM_ROWS_SHOWN, TEST_RESULT_TEXT, categoryMeta, groupTerms, linkSiteLabel, proposalLine, maskTerm,
  removeTermBody, termFoot, testHead, testSpaceLabel,
} from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';

import { Btn, Chip, Dialog, DialogFoot, ErrorLine, Field, Heading, Loaded, Panel, Table, TextInput, Toast, inputCls, tdCls, trCls, useToast } from './ui';
import { RulesPanel } from './rules-panel';
import { failText, useLoad } from './use-load';

import type { CmAdminSpace, CmFilterTermRow, CmLinkAllowRow } from '@/lib/community/contract.types';
import type { CmFilterProposalView } from '@/lib/community/contract.types';
import type { ApiResult } from '@/lib/community/mod-client';
import type { FilterTestResult } from '@/lib/community/mod-client';
import type { FilterAction, FilterCategory, SiteId } from '@/lib/community/types';

export interface FiltersData { terms: CmFilterTermRow[]; links: CmLinkAllowRow[]; spaces: CmAdminSpace[]; proposals?: CmFilterProposalView[] }
export interface FiltersTabProps {
  initial?: FiltersData;
  cat?: FilterCategory;
  reveal?: boolean;
  /** The remove confirm open on this term (state 8). */
  ask?: { term: string } | null;
  /** A test already run (state 5). */
  tested?: { sentence: string; space: number; result: FilterTestResult } | null;
  /** A term shown as just saved (state 6). */
  saved?: string | null;
  saving?: string | null;
}

async function loadFilters(): Promise<ApiResult<FiltersData>> {
  const [f, s, p] = await Promise.all([adminApi.filters(), adminApi.spaces(), adminApi.proposals()]);
  if (!f.ok) return f;
  return { ok: true, data: { terms: f.data.terms, links: f.data.links, spaces: s.ok ? s.data.spaces.filter((x) => x.status !== 'closed') : [], proposals: p.ok ? p.data.proposals : [] } };
}

const ACTIONS: readonly FilterAction[] = ['block', 'hold', 'flag', 'care'];

function ResultBox({ sentence, r, nearName }: { sentence: string; r: FilterTestResult; nearName: boolean }): React.ReactElement {
  const pass = r.verdict === 'pass';
  return (
    <div role="status" aria-live="polite" className="mt-3 rounded-lg border border-default p-3">
      <p className="text-xs text-secondary">{TEST_RESULT_TEXT.header(sentence)}</p>
      <p className="mt-1 flex items-center gap-2 font-bold text-primary"><Chip tone={pass ? 'ok' : r.verdict === 'block' ? 'bad' : 'warn'}>{r.verdict}</Chip>{testHead(r, nearName && !pass)}</p>
      <p className="mt-1 text-sm text-primary">
        {pass ? TEST_RESULT_TEXT.pass : `${r.rule ? `Rule ${r.rule}` : 'No rule'}${r.priority ? `, queue ${r.priority}` : ''}. ${r.reason ?? ''}`}
        {r.message ? ` The author sees: "${r.message}"` : ''}
        {r.care ? ' The author also gets the private care card.' : ''}
      </p>
    </div>
  );
}

export function FiltersTab({ initial, cat: catIn = 'private_life', reveal: revealIn = false, ask: askIn = null, tested: testedIn = null, saved: savedIn = null, saving: savingIn = null }: FiltersTabProps): React.ReactElement {
  const load = useLoad(loadFilters, initial);
  const [cat, setCat] = useState<FilterCategory>(catIn);
  const [act, setAct] = useState<FilterAction>(categoryMeta(catIn).action);
  const [near, setNear] = useState(categoryMeta(catIn).near);
  const [lang, setLang] = useState<CmFilterTermRow['lang']>('en');
  const [draft, setDraft] = useState('');
  const [reveal, setReveal] = useState(revealIn);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(savingIn);
  const [saved, setSaved] = useState<string | null>(savedIn);
  const [ask, setAsk] = useState(askIn);
  const [busy, setBusy] = useState(false);
  const [spaceId, setSpaceId] = useState<number | null>(testedIn?.space ?? null);
  const [sentence, setSentence] = useState(testedIn?.sentence ?? 'Is [member] dating someone?');
  const [result, setResult] = useState<{ sentence: string; result: FilterTestResult } | null>(testedIn ? { sentence: testedIn.sentence, result: testedIn.result } : null);
  const [testErr, setTestErr] = useState<string | null>(null);
  const [dom, setDom] = useState('');
  const [domSite, setDomSite] = useState<SiteId | 'all'>('all');
  const [domNote, setDomNote] = useState('');
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const toast = useToast();

  const meta = categoryMeta(cat);
  const grouped = load.data ? groupTerms(load.data.terms) : null;
  const rows = grouped?.[cat] ?? [];
  const shownRows = rows.slice(0, TERM_ROWS_SHOWN);
  const spaces = load.data?.spaces ?? [];
  const space = spaces.find((s) => s.id === (spaceId ?? spaces[0]?.id)) ?? null;
  const askTerm = ask ? (rows.find((t) => t.term === ask.term) ?? null) : null;

  const pickCat = (id: FilterCategory): void => {
    const m = categoryMeta(id);
    setCat(id);
    setAct(m.action);
    setNear(m.near);
    setErr(null);
    setReveal(false);
  };

  const add = async (): Promise<void> => {
    const term = draft.trim();
    if (!term) return setErr('Type a term first.');
    if (rows.some((t) => t.term.toLowerCase() === term.toLowerCase() && t.lang === lang)) return setErr('Already in this list.');
    setSaving(term);
    setSaved(null);
    setErr(null);
    const r = await adminApi.saveTerm({ term, lang, category: cat, action: act, near_name: near });
    setSaving(null);
    if (r.ok) {
      setSaved(term);
      setDraft('');
      load.reload();
    } else setErr(failText(r));
  };

  const remove = async (): Promise<void> => {
    if (!askTerm) return;
    setBusy(true);
    const r = await adminApi.removeTerm({ term: askTerm.term, lang: askTerm.lang, category: askTerm.category, action: askTerm.action });
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      toast.say('Term removed. Logged as filter_update.');
      load.reload();
    } else setErr(failText(r));
  };

  const test = async (s: string = sentence): Promise<void> => {
    if (!space) return setTestErr('Pick a space first.');
    if (!s.trim()) return setTestErr('Type a sentence first.');
    setTestErr(null);
    // `[member]` is replaced by a stage name of the space on the server (U3 #10).
    const r = await adminApi.testSentence(s, space.id);
    if (r.ok) setResult({ sentence: s, result: r.data.result });
    else setTestErr(failText(r));
  };

  const decideProposal = async (id: number, approve: boolean): Promise<void> => {
    setBusy(true);
    const r = await adminApi.decideProposal(id, approve);
    setBusy(false);
    if (r.ok) load.reload();
    else setErr(failText(r));
  };

  const addLink = async (): Promise<void> => {
    const d = dom.trim().toLowerCase();
    if (d.length < 3) return setLinkErr('Type a domain such as namu.wiki.');
    const r = await adminApi.saveLink(d, domSite === 'all' ? null : domSite, domNote.trim() || undefined);
    if (r.ok) {
      setDom('');
      setDomNote('');
      setLinkErr(null);
      toast.say('Domain added.');
      load.reload();
    } else setLinkErr(failText(r));
  };
  const removeLink = async (l: CmLinkAllowRow): Promise<void> => {
    const r = await adminApi.removeLink(l.domain, l.site_id);
    if (r.ok) {
      toast.say('Domain removed.');
      load.reload();
    } else setLinkErr(failText(r));
  };

  return (
    <div>
      <Heading sub="Terms run in the write route after the normaliser (case, accents, leetspeak, repeated letters, zero-width and zalgo characters). Lists cover EN, FR, ES, ID, PT and KO (Hangul and romanised).">Filters</Heading>
      <Loaded loading={load.loading} error={load.error}>
        <div className="flex flex-col gap-6">
          {load.data?.proposals?.length ? (
            <ul className="flex flex-col gap-2" aria-label="Staff proposals">
              {load.data.proposals.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-surface px-3 py-2 text-sm text-primary">
                  <span>{proposalLine(p)}</span>
                  <span className="flex gap-2">
                    <Btn small tone="primary" disabled={busy} onClick={() => void decideProposal(p.id, true)}>Approve</Btn>
                    <Btn small disabled={busy} onClick={() => void decideProposal(p.id, false)}>Decline</Btn>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-secondary">No staff proposals waiting.</p>
          )}

          <div className="grid grid-cols-[220px_1fr] gap-4">
            <nav aria-label="Categories" className="flex flex-col gap-1">
              {CATEGORIES.map((c) => {
                const on = c.id === cat;
                return (
                  <button key={c.id} type="button" aria-current={on ? 'true' : undefined} onClick={() => pickCat(c.id)} className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${on ? 'border border-accent bg-surface font-extrabold text-primary' : 'font-semibold text-secondary hover:text-primary'}`}>
                    <span>{c.label}</span><span>{grouped?.[c.id].length ?? 0}</span>
                  </button>
                );
              })}
            </nav>

            <Panel label={meta.label}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-primary">{meta.label}</h3>
                <Chip>Rule {meta.rule === 'No rule' ? 'none' : meta.rule}</Chip>
                <Chip>Action: {meta.action}</Chip>
                <Chip>{meta.queue}</Chip>
              </div>
              <p className="mt-2 text-sm text-secondary">{meta.desc}</p>
              {meta.hidden ? <div className="mt-2"><Btn small aria-pressed={reveal} onClick={() => setReveal(!reveal)}>{reveal ? 'Hide terms' : 'Show terms'}</Btn></div> : null}

              {cat === 'lyrics' ? null : (
                <form className="mt-4 grid grid-cols-[1fr_auto_auto_auto] items-end gap-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
                  <Field label="Term">{(id, d) => <input id={id} aria-describedby={d} className={inputCls} value={draft} maxLength={100} onChange={(e) => { setDraft(e.target.value); setErr(null); }} />}</Field>
                  <Field label="Language">{(id) => <select id={id} className={inputCls} value={lang} onChange={(e) => setLang(e.target.value as CmFilterTermRow['lang'])}>{LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</select>}</Field>
                  <Field label="Action">{(id) => <select id={id} className={inputCls} value={act} onChange={(e) => setAct(e.target.value as FilterAction)}>{ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}</select>}</Field>
                  <div className="flex items-center gap-2">
                    <button type="button" role="switch" aria-checked={near} onClick={() => setNear(!near)} className="h-9 rounded-full border border-default px-3 text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">Only near a name: {near ? 'on' : 'off'}</button>
                    <Btn type="submit" tone="primary" disabled={saving !== null}>Add term</Btn>
                  </div>
                </form>
              )}
              <ErrorLine text={err} />

              <div className="mt-4">
                {rows.length === 0 ? (
                  <p className="text-sm text-secondary">{meta.empty ?? 'No terms yet. Add the first one above.'}</p>
                ) : (
                  <Table caption={`${meta.label} terms`} head={['Term', 'Language', 'Action', 'Near a name', 'Note', '']}>
                    {shownRows.map((t) => {
                      const shown = maskTerm(t.category, t.term, reveal);
                      return (
                        <tr key={`${t.lang}-${t.term}`} className={trCls}>
                          <td className={`${tdCls} font-semibold`}>{shown}{saving === t.term ? <span className="ml-2"><Chip>Saving...</Chip></span> : saved === t.term ? <span className="ml-2"><Chip tone="ok">Saved</Chip></span> : null}</td>
                          <td className={tdCls}>{LANG_LABEL[t.lang]}</td>
                          <td className={tdCls}>{t.action}</td>
                          <td className={tdCls}>{t.near_name ? 'Yes' : 'No'}</td>
                          <td className={`${tdCls} text-secondary`}>{t.note ?? ''}</td>
                          <td className={tdCls}><Btn small aria-label={`Remove ${shown}`} onClick={() => setAsk({ term: t.term })}>Remove</Btn></td>
                        </tr>
                      );
                    })}
                  </Table>
                )}
                {rows.length ? <p className="mt-2 text-xs text-secondary">{termFoot(shownRows.length, rows.length)}</p> : null}
              </div>
            </Panel>
          </div>

          <Panel label="Term tester">
            <h3 className="text-base font-bold text-primary">Test a sentence</h3>
            <p className="mb-3 text-xs text-secondary">The same engine as the write route: normalise, contact, links, terms, proximity. Nothing is saved.</p>
            <form className="grid grid-cols-[260px_1fr_auto] items-end gap-3" onSubmit={(e) => { e.preventDefault(); void test(); }}>
              <Field label="Names from">{(id) => <select id={id} className={inputCls} value={space?.id ?? ''} onChange={(e) => setSpaceId(Number(e.target.value))}>{spaces.map((s) => <option key={s.id} value={s.id}>{testSpaceLabel(s)}</option>)}</select>}</Field>
              <Field label="Sentence" hint="[member] stands for any stage name of the chosen space. Real names work the same way.">{(id, d) => <input id={id} aria-describedby={d} className={inputCls} maxLength={1000} value={sentence} onChange={(e) => setSentence(e.target.value)} />}</Field>
              <Btn type="submit" tone="primary">Test</Btn>
            </form>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Examples to try">
              {QUICK_SENTENCES.map((q) => (
                <li key={q}><Btn small onClick={() => { setSentence(q); void test(q); }}>{q}</Btn></li>
              ))}
            </ul>
            <ErrorLine text={testErr} />
            {result ? <ResultBox sentence={result.sentence} r={result.result} nearName={result.result.category !== null && !!categoryMeta(result.result.category as FilterCategory).near} /> : null}
          </Panel>

          <Panel label="Link allowlist">
            <div className="flex items-baseline gap-2"><h3 className="text-base font-bold text-primary">Link allowlist</h3><span className="text-xs text-secondary">cm_link_allow</span></div>
            <p className="mb-3 text-xs text-secondary">Any other domain is blocked: "This link is not on our list. Ask a moderator to add it."</p>
            <form className="mb-4 grid grid-cols-[1fr_200px_1fr_auto] items-end gap-3" onSubmit={(e) => { e.preventDefault(); void addLink(); }}>
              <Field label="Domain">{(id) => <TextInput id={id} value={dom} maxLength={100} onChange={(e) => setDom(e.target.value)} />}</Field>
              <Field label="Site">{(id) => <select id={id} className={inputCls} value={domSite} onChange={(e) => setDomSite(e.target.value as SiteId | 'all')}>{SITE_CHOICE.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>}</Field>
              <Field label="Note">{(id) => <TextInput id={id} value={domNote} maxLength={200} onChange={(e) => setDomNote(e.target.value)} />}</Field>
              <Btn type="submit" tone="primary">Add domain</Btn>
            </form>
            <ErrorLine text={linkErr} />
            <Table caption="Allowed link domains" head={['Domain', 'Site', 'Note', '']}>
              {(load.data?.links ?? []).map((l) => (
                <tr key={`${l.domain}-${l.site_id ?? 'all'}`} className={trCls}>
                  <td className={`${tdCls} font-semibold`}>{l.domain}</td>
                  <td className={tdCls}>{linkSiteLabel(l.site_id)}</td>
                  <td className={`${tdCls} text-secondary`}>{l.note ?? ''}</td>
                  <td className={tdCls}><Btn small aria-label={`Remove ${l.domain}`} onClick={() => void removeLink(l)}>Remove</Btn></td>
                </tr>
              ))}
            </Table>
          </Panel>
        </div>
      </Loaded>

      <RulesPanel />

      {ask && askTerm ? (
        <Dialog title={`Remove "${maskTerm(askTerm.category, askTerm.term, reveal)}" from ${categoryMeta(askTerm.category).label}?`} onClose={() => setAsk(null)}>
          <p className="mt-2 text-sm text-primary">{removeTermBody(categoryMeta(askTerm.category))}</p>
          <ErrorLine text={err} />
          <DialogFoot tone="danger" onCancel={() => setAsk(null)} confirm="Remove" busy={busy} onConfirm={() => void remove()} />
        </Dialog>
      ) : null}
      <Toast text={toast.text} />
    </div>
  );
}
