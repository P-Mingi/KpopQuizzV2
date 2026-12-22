'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { UxCheckbox } from '@/components/ux-v1/form';
import { useIsClient } from '@/components/ux-v1/use-is-client';
import { fanApi } from '@/lib/community/mod-client';

import {
  ANSWER_MAX, applyBodyOf, applyResult, canSubmit, CRITERIA, emptyDraft, hasErrors, HOURS_MAX, HOURS_MIN, LANGUAGES, nextSituation, NEXT_STEPS, situationOf,
  submittedView, timeZoneLabel, validateDraft, withdrawnView, WHY_MAX,
} from './apply-model';
import { MODERATOR_CODE, MODERATOR_CODE_TITLE } from './moderator-code';

import { statusView } from './apply-model';
import type { ApplyDraft, ApplyErrors, ApplyFacts, ApplyNoticeView, ApplySpaceOption } from './apply-model';

const Err = ({ id, text }: { id: string; text: string | undefined }): React.ReactElement | null => (text ? <p id={id} className="ux-err" role="alert">{text}</p> : null);

export interface ApplyFormViewProps {
  draft: ApplyDraft;
  errors: ApplyErrors | null;
  spaces: readonly ApplySpaceOption[];
  sending: boolean;
  /** An error that is not about one field ("You are offline"). */
  error: string | null;
  idPrefix?: string | undefined;
  timeZones?: readonly string[] | undefined;
  onChange: (patch: Partial<ApplyDraft>) => void;
  onSubmit: () => void;
}

/** The form of S24 (state 1), pure: the stateful `ModApplicationForm` below drives it. */
export function ApplyFormView({ draft, errors, spaces, sending, error, idPrefix = 'ma', timeZones = [], onChange, onSubmit }: ApplyFormViewProps): React.ReactElement {
  const ok = canSubmit(draft);
  const toggleLang = (l: string): void => onChange({ languages: draft.languages.includes(l) ? draft.languages.filter((x) => x !== l) : [...draft.languages, l] });
  const setAnswer = (i: number, v: string): void => onChange({ answers: draft.answers.map((a, j) => (j === i ? v.slice(0, ANSWER_MAX) : a)) });
  const swap = (i: number): void => {
    const id = nextSituation(draft.situations, i);
    onChange({ situations: draft.situations.map((s, j) => (j === i ? id : s)) });
  };
  const idOf = (k: string): string => `${idPrefix}-${k}`;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok && !sending) onSubmit(); }} noValidate aria-describedby={idOf('hint')}>
      <div className="ux-field" style={{ marginTop: 0 }}>
        <label htmlFor={idOf('space')}>Space</label>
        <select id={idOf('space')} className="ux-inp" value={draft.target} onChange={(e) => onChange({ target: e.target.value })} aria-invalid={errors?.target ? true : undefined} aria-describedby={errors?.target ? idOf('space-e') : undefined}>
          <option value="">Pick a space</option>
          {spaces.map((s) => <option key={s.target} value={s.target}>{s.label}</option>)}
        </select>
        <Err id={idOf('space-e')} text={errors?.target} />
      </div>

      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={idOf('tz')}>Your time zone</label>
        <input id={idOf('tz')} className="ux-inp" list={idOf('tzs')} value={draft.timezone} onChange={(e) => onChange({ timezone: e.target.value })} autoComplete="off" aria-invalid={errors?.timezone ? true : undefined} aria-describedby={errors?.timezone ? idOf('tz-e') : undefined} />
        <datalist id={idOf('tzs')}>{timeZones.map((z) => <option key={z} value={z} />)}</datalist>
        {draft.timezone ? <p className="ux-help">{timeZoneLabel(draft.timezone)}</p> : null}
        <Err id={idOf('tz-e')} text={errors?.timezone} />
      </div>

      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={idOf('hours')}>{`Hours a week (${HOURS_MIN} or more)`}</label>
        <input id={idOf('hours')} className="ux-inp" type="number" inputMode="numeric" min={HOURS_MIN} max={HOURS_MAX} value={draft.hours} onChange={(e) => onChange({ hours: e.target.value })} aria-invalid={errors?.hours ? true : undefined} aria-describedby={errors?.hours ? idOf('hours-e') : undefined} />
        <Err id={idOf('hours-e')} text={errors?.hours} />
      </div>

      <fieldset className="m-0 mt-5 border-0 p-0" aria-describedby={errors?.languages ? idOf('lang-e') : undefined}>
        <legend className="mb-2 text-[15px] font-semibold">Languages you read well</legend>
        <div className="ux-chips">
          {LANGUAGES.map((l) => {
            const on = draft.languages.includes(l);
            return (
              <button key={l} type="button" aria-pressed={on} onClick={() => toggleLang(l)} className={`ux-chip min-h-[44px] ${on ? 'ux-chip-filter font-semibold' : ''}`}>
                {l}
              </button>
            );
          })}
        </div>
        <Err id={idOf('lang-e')} text={errors?.languages} />
      </fieldset>

      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={idOf('why')}>Why do you want to help?</label>
        <textarea id={idOf('why')} className="ux-inp" style={{ minHeight: 96, padding: '12px 16px', resize: 'vertical' }} maxLength={WHY_MAX} value={draft.why} onChange={(e) => onChange({ why: e.target.value })} aria-invalid={errors?.why ? true : undefined} aria-describedby={`${idOf('why-n')} ${errors?.why ? idOf('why-e') : ''}`.trim()} />
        <p id={idOf('why-n')} className="ux-help" aria-live="polite">{`${draft.why.length} / ${WHY_MAX}`}</p>
        <Err id={idOf('why-e')} text={errors?.why} />
      </div>

      <fieldset className="m-0 mt-6 border-0 p-0">
        <legend className="mb-1 text-[17px] font-semibold">Three situations from the handbook</legend>
        {draft.situations.map((sid, i) => {
          const s = situationOf(sid);
          const aid = idOf(`a${i}`);
          return (
            <div key={i} className="ux-field" style={{ marginTop: 14 }}>
              <label htmlFor={aid}><span className="font-semibold text-[var(--ux-pink-ink)]">{`${i + 1}. `}</span>{s.q}</label>
              <textarea id={aid} className="ux-inp" style={{ minHeight: 72, padding: '12px 16px', resize: 'vertical' }} maxLength={ANSWER_MAX} value={draft.answers[i] ?? ''} onChange={(e) => setAnswer(i, e.target.value)} aria-invalid={errors?.answers[i] ? true : undefined} aria-describedby={errors?.answers[i] ? `${aid}-e` : undefined} />
              <Err id={`${aid}-e`} text={errors?.answers[i]} />
              <button type="button" className="mt-1 min-h-[44px] text-[14px] underline" onClick={() => swap(i)}>Another situation</button>
            </div>
          );
        })}
      </fieldset>

      <UxCheckbox checked={draft.adult} onChange={(v) => onChange({ adult: v })}>I am 18 or older</UxCheckbox>
      <UxCheckbox checked={draft.code} onChange={(v) => onChange({ code: v })}>I accept the Moderator Code</UxCheckbox>

      <details className="mt-3 rounded-xl border border-[var(--ux-line)] px-4 py-2">
        <summary className="min-h-[44px] cursor-pointer text-[15px] font-semibold leading-[44px]">{MODERATOR_CODE_TITLE}</summary>
        <ol className="ml-5 list-decimal pb-2 text-[15px]">
          {MODERATOR_CODE.map((c) => <li key={c} className="py-0.5">{c}</li>)}
        </ol>
      </details>

      {error ? <p className="ux-err" role="alert">{error}</p> : null}
      {errors && hasErrors(errors) ? <p className="ux-err" role="alert">Check the fields marked above.</p> : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" className="ux-btn ux-btn-primary ux-btn-lg" disabled={!ok || sending}>{sending ? 'Sending' : 'Submit'}</button>
        <p id={idOf('hint')} className="text-[14px] text-[var(--ux-muted)]" aria-live="polite">{ok ? 'Ready to send.' : 'Tick both boxes to submit.'}</p>
      </div>
    </form>
  );
}

/** One plain state of S24 (states 2 to 8): a title, one sentence, at most one button. */
export function ApplyNoticeCard({ view, onWithdraw, withdrawing }: { view: ApplyNoticeView; onWithdraw?: (() => void) | undefined; withdrawing?: boolean | undefined }): React.ReactElement {
  return (
    <div className="ux-box" role="status" data-state={view.id}>
      <h2 className="text-[20px] font-semibold leading-snug">{view.title}</h2>
      {view.body ? <p className="mt-2 text-[15px] text-[var(--ux-muted)]">{view.body}</p> : null}
      {view.action ? (
        <p className="mt-4">
          {view.action.withdraw ? (
            <UxButton variant="ghost" onClick={onWithdraw} disabled={withdrawing}>{view.action.label}</UxButton>
          ) : (
            <UxButton variant="ghost" href={view.action.href ?? '/community'}>{view.action.label}</UxButton>
          )}
        </p>
      ) : null}
    </div>
  );
}

/** "What you need" and "What happens next" beside the form. */
export function ApplyAside(): React.ReactElement {
  return (
    <aside className="grid gap-4" aria-label="About moderating">
      <section className="ux-panel">
        <h2 className="ux-panel-h">What you need</h2>
        <ul className="mt-2 grid gap-1 text-[15px]">{CRITERIA.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="mt-3 text-[15px]">{'Moderators act only under the '}<Link href="/community/rules" className="underline">community rules</Link>{'. Read them first.'}</p>
      </section>
      <section className="ux-panel">
        <h2 className="ux-panel-h">What happens next</h2>
        <ol className="mt-2 grid gap-1 text-[15px]">{NEXT_STEPS.map((c, i) => <li key={c}>{`${i + 1}. ${c}`}</li>)}</ol>
      </section>
    </aside>
  );
}

export interface ModApplicationFormProps {
  /** The spaces of this site the fan can apply to (a fandom space or a Lounge), from the page. */
  spaces: readonly ApplySpaceOption[];
  /** `?space=stray-kids` of the link the fan came from. */
  defaultTarget?: string | undefined;
  /** A state drawn by the page when it knows one (an open application, a declined one). */
  initial?: ApplyNoticeView | undefined;
  facts?: ApplyFacts | undefined;
  apply?: typeof fanApi.apply | undefined;
  withdrawApplication?: typeof fanApi.withdrawApplication | undefined;
  /** The status read (`cm_apply_status`), replaced in tests. */
  status?: typeof fanApi.applyStatus | undefined;
}

/** S24: the moderator application. `fanApi.apply`, then the thanks or the one plain reason the fan cannot apply (never the age band). */
export function ModApplicationForm({ spaces, defaultTarget, initial, facts = {}, apply = fanApi.apply, withdrawApplication = fanApi.withdrawApplication, status = fanApi.applyStatus }: ModApplicationFormProps): React.ReactElement {
  const prefix = `ma-${useId().replace(/:/g, '')}`;
  const client = useIsClient();
  const [draft, setDraft] = useState<ApplyDraft>(() => emptyDraft(spaces.some((s) => s.target === defaultTarget) ? (defaultTarget ?? '') : (spaces.length === 1 ? (spaces[0]?.target ?? '') : '')));
  const [errors, setErrors] = useState<ApplyErrors | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<ApplyNoticeView | null>(initial ?? null);
  const [appId, setAppId] = useState<number | undefined>(facts.applicationId);
  const [withdrawing, setWithdrawing] = useState(false);
  const [zones, setZones] = useState<string[]>([]);

  useEffect(() => {
    // U1: an open application, a declined one or a reason the fan cannot apply replaces the form.
    if (initial) return;
    let live = true;
    void status().then((r) => {
      if (!live || !r.ok) return;
      const v = statusView(r.data);
      if (v) {
        setState(v.view);
        if (v.applicationId) setAppId(v.applicationId);
      }
    });
    return () => { live = false; };
  }, [initial, status]);

  useEffect(() => {
    // The zone only the browser knows, and the list for the datalist.
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = ''; }
    let list: string[] = [];
    try { list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []; } catch { list = []; }
    setZones(list);
    if (tz) setDraft((d) => (d.timezone ? d : { ...d, timezone: tz }));
  }, []);

  const spaceLabel = spaces.find((s) => s.target === draft.target)?.label;
  const dayTz = client ? undefined : 'UTC';

  const submit = async (): Promise<void> => {
    const e = validateDraft(draft, spaces.map((s) => s.target));
    setErrors(e);
    setError(null);
    if (hasErrors(e)) return;
    setSending(true);
    const res = applyResult(await apply(applyBodyOf(draft)), { spaceLabel, tz: dayTz });
    setSending(false);
    if (res.kind === 'submitted') {
      setAppId(res.applicationId);
      setState(submittedView({ spaceLabel, appliedAt: new Date().toISOString(), applicationId: res.applicationId, tz: dayTz }));
    } else if (res.kind === 'notice') setState(res.view);
    else setError(res.message);
  };

  const withdraw = async (): Promise<void> => {
    if (!appId) return;
    setWithdrawing(true);
    const res = await withdrawApplication(appId);
    setWithdrawing(false);
    if (res.ok) setState(withdrawnView());
    else setError('We could not withdraw it. Try again.');
  };

  if (state) {
    return (
      <div className="grid gap-4">
        <ApplyNoticeCard view={state.action?.withdraw && !appId ? { ...state, action: null } : state} onWithdraw={() => void withdraw()} withdrawing={withdrawing} />
        {error ? <p className="ux-err" role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <ApplyFormView
      draft={draft}
      errors={errors}
      spaces={spaces}
      sending={sending}
      error={error}
      idPrefix={prefix}
      timeZones={zones}
      onChange={(patch) => { setDraft((d) => ({ ...d, ...patch })); if (errors) setErrors(null); }}
      onSubmit={() => void submit()}
    />
  );
}

/** Link row under the page title: where an applicant goes first. */
export function ApplyCrumb(): React.ReactElement {
  return (
    <nav aria-label="Breadcrumb" className="ux-crumb">
      <Link href="/community">Community</Link><span aria-hidden="true">{'›'}</span><span aria-current="page">Apply to moderate</span>
    </nav>
  );
}
