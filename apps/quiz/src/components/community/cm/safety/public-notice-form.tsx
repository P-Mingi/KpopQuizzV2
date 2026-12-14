'use client';

import { ANIME_NAME, HUB_DOMAIN, KPOP_DOMAIN } from '@/lib/community/site-names';
import Link from 'next/link';
import { useId, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { UxCheckbox } from '@/components/ux-v1/form';
import { Icon } from '@/components/ux-v1/icon';
import { fanApi } from '@/lib/community/mod-client';

import {
  emptyNotice, errorCount, errorSummary, EXPLANATION_MAX, explanationLabel, KIND_OPTIONS, LAW_OPTIONS, noticeBody, noticeResult, RATE_LIMITED, RATE_LIMITED_SUB,
  RULE_OPTIONS, validateNotice,
} from './public-notice-model';

import type { NoticeDraft, NoticeErrors } from './public-notice-model';

const Err = ({ id, text }: { id: string; text: string | undefined }): React.ReactElement | null => (text ? <p id={id} className="ux-err" role="alert">{text}</p> : null);

const NEXT = ['A moderator or the owner reviews it. Safety cases come first.', 'If it breaks the rules or the law, we act and tell the author why.', 'You get our decision by email, if you gave one.'];
const TIPS: ReadonlyArray<{ icon: 'flag' | 'shield' | 'alert'; text: string }> = [
  { icon: 'flag', text: 'For a message you can see in the app, the Report button on it is faster.' },
  { icon: 'shield', text: 'We never tell the author who sent a notice.' },
  { icon: 'alert', text: 'If someone is in danger right now, call your local emergency number first.' },
];

export interface PublicNoticeFormViewProps {
  draft: NoticeDraft;
  errors: NoticeErrors | null;
  sending: boolean;
  rateLimited: boolean;
  error: string | null;
  idPrefix?: string | undefined;
  onChange: (patch: Partial<NoticeDraft>) => void;
  onSubmit: () => void;
}

/** The form of S37 (states 1, 2, 3, 4 and 6), pure. */
export function PublicNoticeFormView({ draft, errors, sending, rateLimited, error, idPrefix = 'pn', onChange, onSubmit }: PublicNoticeFormViewProps): React.ReactElement {
  const id = (k: string): string => `${idPrefix}-${k}`;
  const n = errors ? errorCount(errors) : 0;
  const illegal = draft.kind === 'illegal';
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!sending) onSubmit(); }} noValidate>
      {n > 0 ? <p className="ux-err mb-4" role="alert" style={{ marginTop: 0 }}>{errorSummary(n)}</p> : null}
      {rateLimited ? (
        <div role="alert" className="mb-4 rounded-xl border border-[var(--ux-line)] bg-[var(--ux-surface)] p-4 text-[15px]">
          <p className="font-semibold">{RATE_LIMITED}</p>
          <p className="mt-1 text-[14px] text-[var(--ux-muted)]">{RATE_LIMITED_SUB}</p>
        </div>
      ) : null}
      {error ? <p className="ux-err mb-4" role="alert" style={{ marginTop: 0 }}>{error}</p> : null}

      <div className="ux-field" style={{ marginTop: 0 }}>
        <label htmlFor={id('url')}>Link to the content</label>
        <input id={id('url')} className="ux-inp" type="url" inputMode="url" autoComplete="off" placeholder={`https://${KPOP_DOMAIN}/community/...`} value={draft.url} onChange={(e) => onChange({ url: e.target.value })} aria-invalid={errors?.url ? true : undefined} aria-describedby={errors?.url ? id('url-e') : id('url-h')} />
        {errors?.url ? <Err id={id('url-e')} text={errors.url} /> : <p id={id('url-h')} className="ux-help">{`A post, comment, message or profile on ${KPOP_DOMAIN}, ${ANIME_NAME} or ${HUB_DOMAIN}.`}</p>}
      </div>

      <fieldset className="m-0 mt-5 border-0 p-0">
        <legend className="mb-2 text-[15px] font-semibold">What is wrong</legend>
        <div role="radiogroup" className="grid gap-2">
          {KIND_OPTIONS.map((k) => {
            const on = draft.kind === k.id;
            return (
              <label key={k.id} className={`flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${on ? 'border-[var(--ux-pink)] bg-[var(--ux-pink-soft)]' : 'border-[var(--ux-line)]'}`}>
                <input type="radio" name={id('kind')} value={k.id} checked={on} onChange={() => onChange({ kind: k.id })} className="mt-1 h-4 w-4 accent-[var(--ux-pink)]" />
                <span><b className="block text-[15px] font-semibold">{k.title}</b><span className="text-[14px] text-[var(--ux-muted)]">{k.sub}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {illegal ? (
        <div className="ux-field" style={{ marginTop: 20 }}>
          <label htmlFor={id('law')}>Which law or right</label>
          <select id={id('law')} className="ux-inp" value={draft.law} onChange={(e) => onChange({ law: e.target.value })}>
            {LAW_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.text}</option>)}
          </select>
        </div>
      ) : (
        <div className="ux-field" style={{ marginTop: 20 }}>
          <label htmlFor={id('rule')}>Which rule (optional)</label>
          <select id={id('rule')} className="ux-inp" value={draft.rule} onChange={(e) => onChange({ rule: e.target.value })}>
            {RULE_OPTIONS.map((r) => <option key={r.code} value={r.code}>{r.text}</option>)}
          </select>
        </div>
      )}

      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={id('ex')}>{explanationLabel(draft.kind)}</label>
        <textarea id={id('ex')} className="ux-inp" style={{ minHeight: 110, padding: '12px 16px', resize: 'vertical' }} maxLength={EXPLANATION_MAX} value={draft.explanation} onChange={(e) => onChange({ explanation: e.target.value })} aria-invalid={errors?.explanation ? true : undefined} aria-describedby={`${id('ex-n')}${errors?.explanation ? ` ${id('ex-e')}` : ''}`} />
        <p id={id('ex-n')} className="ux-help" aria-live="polite">{`${draft.explanation.length.toLocaleString('en-US')} / ${EXPLANATION_MAX.toLocaleString('en-US')}`}</p>
        <Err id={id('ex-e')} text={errors?.explanation} />
        {illegal ? <p className="ux-help">{'Copyright notices can also go through the '}<Link href="/dmca" className="underline">DMCA page</Link>{'. For sexual content involving a minor, name and email are not needed; we act at once.'}</p> : null}
      </div>

      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={id('name')}>Your name</label>
        <input id={id('name')} className="ux-inp" autoComplete="name" maxLength={100} value={draft.name} onChange={(e) => onChange({ name: e.target.value })} />
      </div>
      <div className="ux-field" style={{ marginTop: 20 }}>
        <label htmlFor={id('email')}>Your email</label>
        <input id={id('email')} className="ux-inp" type="email" autoComplete="email" maxLength={200} value={draft.email} onChange={(e) => onChange({ email: e.target.value })} aria-invalid={errors?.email ? true : undefined} aria-describedby={errors?.email ? id('email-e') : id('email-h')} />
        {errors?.email ? <Err id={id('email-e')} text={errors.email} /> : <p id={id('email-h')} className="ux-help">Optional, needed if you want an answer. We never show them to the author.</p>}
      </div>

      <UxCheckbox checked={draft.goodFaith} onChange={(v) => onChange({ goodFaith: v })}>I believe this notice is accurate and complete</UxCheckbox>
      <Err id={id('gf-e')} text={errors?.goodFaith} />

      {/* The honeypot: out of sight and out of the tab order, no label, hidden from assistive tech. A bot fills it, a person never does. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={draft.website} onChange={(e) => onChange({ website: e.target.value })} />
      </div>

      <div className="mt-6">
        <button type="submit" className="ux-btn ux-btn-primary ux-btn-lg" disabled={sending}>{sending ? 'Sending' : 'Send'}</button>
        <p className="ux-help mt-3">We keep notices 12 months after we close them.</p>
      </div>
    </form>
  );
}

/** State 5: the acknowledgement. */
export function NoticeSent({ reference, onAgain }: { reference: string | null; onAgain: () => void }): React.ReactElement {
  return (
    <div className="ux-box" role="status" data-state="sent">
      <h2 className="text-[22px] font-semibold">Thanks. We got your notice.</h2>
      <p className="mt-2 text-[15px] text-[var(--ux-muted)]">
        {reference ? <><span>{'Reference '}</span><b>{reference}</b><span>{'. '}</span></> : null}
        {'A person reviews it. If you gave an email, we send an acknowledgement now and our decision later.'}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <UxButton href="/community">Back to the community</UxButton>
        <UxButton variant="ghost" onClick={onAgain}>Report something else</UxButton>
      </div>
    </div>
  );
}

/** "Before you send" and "What happens next". */
export function NoticeAside(): React.ReactElement {
  return (
    <aside className="grid gap-4" aria-label="Before you send">
      <section className="ux-panel">
        <h2 className="ux-panel-h">Before you send</h2>
        <ul className="mt-3 grid gap-3 text-[14px]">
          {TIPS.map((t) => <li key={t.text} className="flex gap-2"><Icon name={t.icon} className="mt-0.5 shrink-0" /><span>{t.text}</span></li>)}
        </ul>
        <p className="mt-3 text-[14px]"><Link href="/community/rules" className="underline">Read the community rules</Link></p>
      </section>
      <section className="ux-panel">
        <h2 className="ux-panel-h">What happens next</h2>
        <ol className="mt-3 grid gap-2 text-[14px]">{NEXT.map((t, i) => <li key={t}>{`${i + 1}. ${t}`}</li>)}</ol>
      </section>
    </aside>
  );
}

export interface PublicNoticeFormProps {
  /** `?url=` of the Report button, already checked by `prefillUrl`. */
  initialUrl?: string | undefined;
  notice?: typeof fanApi.notice | undefined;
}

/** S37: the open door for anyone. `fanApi.notice`; the answer is the acknowledgement, or the limiter's line with the text kept. */
export function PublicNoticeForm({ initialUrl = '', notice = fanApi.notice }: PublicNoticeFormProps): React.ReactElement {
  const prefix = `pn-${useId().replace(/:/g, '')}`;
  const [draft, setDraft] = useState<NoticeDraft>(() => emptyNotice(initialUrl));
  const [errors, setErrors] = useState<NoticeErrors | null>(null);
  const [sending, setSending] = useState(false);
  const [rate, setRate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ reference: string | null } | null>(null);

  const submit = async (): Promise<void> => {
    const e = validateNotice(draft);
    setErrors(e);
    setError(null);
    setRate(false);
    if (errorCount(e) > 0) return;
    setSending(true);
    const r = noticeResult(await notice(noticeBody(draft)));
    setSending(false);
    if (r.kind === 'sent') setSent({ reference: r.reference });
    else if (r.kind === 'rate_limited') setRate(true);
    else setError(r.message);
  };

  if (sent) return <NoticeSent reference={sent.reference} onAgain={() => { setDraft(emptyNotice()); setErrors(null); setSent(null); }} />;
  return (
    <PublicNoticeFormView
      draft={draft}
      errors={errors}
      sending={sending}
      rateLimited={rate}
      error={error}
      idPrefix={prefix}
      onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
      onSubmit={() => void submit()}
    />
  );
}
