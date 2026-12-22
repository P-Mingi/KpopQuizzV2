'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Sheet } from '@/components/ux-v1/sheet';
import { UxButton } from '@/components/ux-v1/button';
import { fanApi } from '@/lib/community/mod-client';
import { errorText } from '@/lib/community/mod-errors';

import { AppealForm } from './appeal-form';
import { LocalTime, StatementLine } from './local-time';
import { APPEAL_HEADING, noticeView, ONLY_YOU_TEXT } from './notice-model';

import type { NoticePartView, NoticeView as NoticeViewModel } from './notice-model';
import type { CmNotice } from '@/lib/community/contract.types';
import type { Statement } from '@/lib/community/server/notices';

function Part({ part, view, timeZone, extra }: { part: NoticePartView; view: NoticeViewModel; timeZone?: string | undefined; extra?: React.ReactNode }): React.ReactElement {
  const isAppealResult = part.key === 'options' && (view.state === 'upheld' || view.state === 'reversed');
  return (
    <section aria-labelledby={`np-${part.key}`} className="border-t border-[var(--ux-line)] py-4 first:border-t-0 first:pt-0" data-part={part.key}>
      <h2 id={`np-${part.key}`} className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">{part.label}</h2>
      {part.key === 'content' ? (
        <div className="rounded-xl bg-[var(--ux-surface)] p-4 text-[15px]">
          {part.lines.map((l, i) => <p key={i} className={i > 0 ? 'mt-1' : ''}>{l}</p>)}
        </div>
      ) : (
        part.lines.map((l, i) => (
          <p key={i} className={`text-[15px] ${i > 0 ? 'mt-1' : ''} ${isAppealResult && i === 0 ? 'text-[17px] font-semibold' : ''}`}>
            {part.key === 'why' && part.ruleHref ? <Link href={part.ruleHref} className="underline">{l}</Link> : <StatementLine line={l} timeZone={timeZone} />}
          </p>
        ))
      )}
      {part.retention ? <p className="mt-2 text-[13px] text-[var(--ux-muted)]">{part.retention}</p> : null}
      {extra}
    </section>
  );
}

export interface NoticeViewProps {
  view: NoticeViewModel;
  /** The appeal card beside the notice (desktop). */
  aside?: React.ReactNode;
  /** The "Appeal this decision" button of the phone (opens the sheet). */
  appealAction?: React.ReactNode;
  timeZone?: string | undefined;
}

/** The notice page itself: six parts, the state of the appeal, never a moderator's name. Pure: `NoticePage` owns the data and the form. */
export function NoticeView({ view, aside, appealAction, timeZone }: NoticeViewProps): React.ReactElement {
  return (
    <div className={aside ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]' : ''} data-state={view.state} data-how={view.how}>
      <article className="ux-box" aria-labelledby="notice-title">
        <p className="text-[13px] text-[var(--ux-muted)]">
          {`${view.eyebrow} · `}<LocalTime iso={view.atIso} format="day" timeZone={timeZone} />{` · ${ONLY_YOU_TEXT}`}
        </p>
        <h1 id="notice-title" className="mb-4 mt-1 text-[24px] font-semibold leading-tight">{view.title}</h1>
        {view.parts.map((p) => (
          <Part
            key={p.key}
            part={p}
            view={view}
            timeZone={timeZone}
            extra={p.key === 'options' ? (
              <>
                {view.decided ? <p className="mt-2 text-[13px] text-[var(--ux-muted)]">{'Decided '}<LocalTime iso={view.decided.iso} format="daymonth" timeZone={timeZone} /></p> : null}
                {view.restore ? <p className="mt-3"><UxButton variant="ghost" href={view.restore.href}>{view.restore.label}</UxButton></p> : null}
                {appealAction}
                {view.questions ? (
                  <p className="mt-3 text-[14px] text-[var(--ux-muted)]">{'Questions? '}<Link href="/community/rules" className="underline">Read the rules</Link>{' or '}<Link href="/contact" className="underline">contact us</Link>{'.'}</p>
                ) : null}
              </>
            ) : undefined}
          />
        ))}
      </article>
      {aside}
    </div>
  );
}

type Load = { phase: 'loading' } | { phase: 'ready'; notice: CmNotice; statement: Statement; chatOn: boolean } | { phase: 'error'; code: string; status: number };

export interface NoticePageProps {
  id: number;
  getNotice?: typeof fanApi.getNotice | undefined;
  appeal?: typeof fanApi.appeal | undefined;
}

/** S21: loads the notice of the signed-in fan (`fanApi.getNotice`) and shows it with the appeal form (card on the desktop, sheet on the phone). */
export function NoticePage({ id, getNotice = fanApi.getNotice, appeal = fanApi.appeal }: NoticePageProps): React.ReactElement {
  const [load, setLoad] = useState<Load>({ phase: 'loading' });
  const [sheet, setSheet] = useState(false);
  const [justSent, setJustSent] = useState(false);

  const fetchIt = useCallback(async (): Promise<void> => {
    const res = await getNotice(id);
    if (res.ok) setLoad({ phase: 'ready', notice: res.data.notice, statement: res.data.statement, chatOn: res.data.chat_on === true });
    else setLoad({ phase: 'error', code: res.error.error, status: res.status });
  }, [getNotice, id]);

  useEffect(() => {
    // The first read after mount (an effect, so the page is static HTML until the browser asks for the viewer's own notice).
    void fetchIt();
  }, [fetchIt]);

  const ready = load.phase === 'ready' ? load : null;
  useEffect(() => {
    // "Appeal" of a sanction banner lands on #appeal: the phone opens the sheet, the desktop already shows the card.
    if (!ready || typeof window === 'undefined' || window.location.hash !== '#appeal') return;
    if (window.matchMedia('(max-width: 1023px)').matches && ready.notice.appeal.can_appeal) setSheet(true);
  }, [ready]);

  if (load.phase === 'loading') return <p role="status" className="text-[15px] text-[var(--ux-muted)]">Loading your notice.</p>;
  if (load.phase === 'error') {
    const signedOut = load.code === 'unauthenticated' || load.code === 'unauthorized';
    const offline = load.status === 0;
    return (
      <div className="ux-box" role="alert">
        <h1 className="text-[20px] font-semibold">{signedOut ? 'Sign in to see this notice.' : offline ? 'You are offline.' : 'We could not find that notice.'}</h1>
        <p className="mt-1 text-[15px] text-[var(--ux-muted)]">{signedOut ? 'A notice is visible only to the fan it is about.' : offline ? 'Try again when you are back.' : errorText({ error: load.code })}</p>
        <div className="mt-4">
          {signedOut ? <UxButton href={`/login?next=${encodeURIComponent(`/community/notices/${id}`)}`}>Sign in</UxButton> : offline ? <UxButton onClick={() => void fetchIt()}>Try again</UxButton> : <UxButton variant="ghost" href="/community">Back to the community</UxButton>}
        </div>
      </div>
    );
  }

  const view = noticeView(load.notice, load.statement, undefined, load.chatOn);
  const showAside = view.canAppeal || justSent;
  const onSent = (): void => {
    setJustSent(true);
    setSheet(false);
    void fetchIt();
  };

  return (
    <>
      <NoticeView
        view={view}
        aside={showAside ? (
          <aside id="appeal" aria-label={APPEAL_HEADING} className="ux-box hidden lg:block">
            <AppealForm noticeId={id} variant="card" onSent={onSent} sent={justSent} appeal={appeal} ownerDecision={view.ownerDecision} />
          </aside>
        ) : undefined}
        appealAction={view.canAppeal ? (
          <p className="mt-3 lg:hidden"><UxButton variant="ghost" onClick={() => setSheet(true)} aria-haspopup="dialog">{APPEAL_HEADING}</UxButton></p>
        ) : undefined}
      />
      <Sheet open={sheet} onClose={() => setSheet(false)} title={APPEAL_HEADING} width={480}>
        <AppealForm noticeId={id} variant="sheet" onSent={onSent} onCancel={() => setSheet(false)} appeal={appeal} ownerDecision={view.ownerDecision} />
      </Sheet>
    </>
  );
}
