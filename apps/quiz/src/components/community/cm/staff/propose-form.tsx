'use client';

// "Propose a term or link" on the space settings screen (Rules tab): a moderator or a space admin proposes, global staff decide in the owner console.
// Four states after a send: sent, already proposed, refused, rate limited. Lane D (CMD).

import { useId, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { CATEGORIES, LANG_LABEL, LANGS } from '@/lib/community/console-view';

import { CARD, cx, defaultApi, FIELD, Live, MUTED, TOUCH } from '../mod/mod-ui';

import { emptyProposal, hasProposalErrors, NOTE_MAX, normaliseDomain, PROPOSABLE, proposalBody, proposalKey, proposalResult, TERM_MAX, validateProposal } from './propose-model';

import type { ModApi } from '../mod/mod-ui';
import type { ProposalDraft, ProposalErrors, ProposalState } from './propose-model';

export interface ProposeFormProps {
  api?: Pick<ModApi, 'proposeTerm' | 'proposeLink'>;
  /** Board states and tests. */
  initialDraft?: ProposalDraft;
  initialState?: ProposalState | null;
  initialErrors?: ProposalErrors | null;
}

const ACTIONS = ['block', 'hold', 'flag'] as const;

export function ProposeForm({ api = defaultApi, initialDraft, initialState = null, initialErrors = null }: ProposeFormProps): React.ReactElement {
  const id = useId().replace(/:/g, '');
  const [d, setD] = useState<ProposalDraft>(initialDraft ?? emptyProposal());
  const [state, setState] = useState<ProposalState | null>(initialState);
  const [errors, setErrors] = useState<ProposalErrors | null>(initialErrors);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const set = (p: Partial<ProposalDraft>): void => { setD((x) => ({ ...x, ...p })); setState(null); };

  const send = async (): Promise<void> => {
    const e = validateProposal(d);
    setErrors(hasProposalErrors(e) ? e : null);
    if (hasProposalErrors(e) || busy) return;
    const key = proposalKey(d);
    if (seen.has(key)) return setState(proposalResult({ ok: true, data: null }, key, seen));
    setBusy(true);
    const b = proposalBody(d);
    const res = b.kind === 'term'
      ? await api.proposeTerm({ term: b.term, lang: b.lang, category: b.category, action: b.action, near_name: b.near_name, ...(b.note ? { note: b.note } : {}) })
      : await api.proposeLink({ domain: b.domain, site: b.site, ...(b.note ? { note: b.note } : {}) });
    setBusy(false);
    const out = proposalResult(res, key, seen);
    if (out.kind === 'sent') setSeen((s) => new Set(s).add(key));
    setState(out);
  };

  const tone = state?.kind === 'sent' ? 'text-[var(--ux-ok)]' : state ? 'text-[var(--ux-no)]' : '';
  return (
    <section aria-labelledby={`${id}-h`} className={cx(CARD, 'grid max-w-xl gap-3 p-4')} data-testid="propose-form">
      <h3 id={`${id}-h`} className="text-[16px] font-semibold">Propose a term or link</h3>
      <p className={cx('text-[14px]', MUTED)}>A global admin decides. Nothing changes until then.</p>
      <div role="group" aria-label="What to propose" className="flex gap-2">
        {(['term', 'link'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={d.kind === k} onClick={() => { set({ kind: k }); setErrors(null); }}
            className={cx('rounded-full border px-4 text-[15px]', TOUCH, d.kind === k ? 'border-[var(--ux-pink-fill)] bg-[var(--ux-pink-soft)] font-bold' : 'border-[var(--ux-edge)] font-medium')}>
            {k === 'term' ? 'A term' : 'A link'}
          </button>
        ))}
      </div>

      {d.kind === 'term' ? (
        <>
          <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-term`}>Term
            <input id={`${id}-term`} className={FIELD} maxLength={TERM_MAX + 20} value={d.term} aria-invalid={errors?.term ? true : undefined} aria-describedby={errors?.term ? `${id}-term-e` : undefined} onChange={(e) => set({ term: e.target.value })} />
          </label>
          {errors?.term ? <p id={`${id}-term-e`} role="alert" className="text-[13px] text-[var(--ux-no)]">{errors.term}</p> : null}
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-lang`}>Language
              <select id={`${id}-lang`} className={FIELD} value={d.lang} onChange={(e) => set({ lang: e.target.value as ProposalDraft['lang'] })}>{LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</select>
            </label>
            <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-cat`}>Category
              <select id={`${id}-cat`} className={FIELD} value={d.category} onChange={(e) => set({ category: e.target.value as ProposalDraft['category'] })}>{CATEGORIES.filter((c) => PROPOSABLE.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
            </label>
            <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-act`}>Action
              <select id={`${id}-act`} className={FIELD} value={d.action} onChange={(e) => set({ action: e.target.value as ProposalDraft['action'] })}>{ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-[15px]" htmlFor={`${id}-near`}>
            <input id={`${id}-near`} type="checkbox" checked={d.nearName} onChange={(e) => set({ nearName: e.target.checked })} />
            Only near a name of the space
          </label>
        </>
      ) : (
        <>
          <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-dom`}>Domain
            <input id={`${id}-dom`} className={FIELD} placeholder="namu.wiki" value={d.domain} aria-invalid={errors?.domain ? true : undefined} aria-describedby={errors?.domain ? `${id}-dom-e` : undefined} onChange={(e) => set({ domain: e.target.value })} onBlur={() => set({ domain: normaliseDomain(d.domain) })} />
          </label>
          {errors?.domain ? <p id={`${id}-dom-e`} role="alert" className="text-[13px] text-[var(--ux-no)]">{errors.domain}</p> : null}
        </>
      )}

      <label className="grid gap-1 text-[14px] font-semibold" htmlFor={`${id}-note`}>Note, for the global admin (optional)
        <input id={`${id}-note`} className={FIELD} maxLength={NOTE_MAX + 20} value={d.note} aria-invalid={errors?.note ? true : undefined} onChange={(e) => set({ note: e.target.value })} />
      </label>
      {errors?.note ? <p role="alert" className="text-[13px] text-[var(--ux-no)]">{errors.note}</p> : null}

      <div className="flex items-center gap-3">
        <UxButton variant="primary" disabled={busy} onClick={() => void send()}>{busy ? 'Sending' : 'Send proposal'}</UxButton>
      </div>
      <Live>{state?.text ?? ''}</Live>
      {state ? <p data-state={state.kind} className={cx('text-[14px]', tone)}>{state.text}</p> : null}
    </section>
  );
}
