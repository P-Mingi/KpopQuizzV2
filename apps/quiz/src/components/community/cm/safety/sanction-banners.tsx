'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { useIsClient } from '@/components/ux-v1/use-is-client';

import { LocalTime } from './local-time';
import { APPEAL, bannerKind, kickText, liftedText, PLAY_A_QUIZ, SEE_NOTICE, sanctionBanner } from './sanction-model';

import type { BannerKind, SanctionBannerModel, SanctionCtx } from './sanction-model';
import type { CmSanctionView } from '@/lib/community/contract.types';

const MAX_TIMER = 2_147_000_000;

function Row({ icon, children, actions, tone }: { icon: 'mute' | 'flag' | 'alert' | 'check'; children: React.ReactNode; actions?: React.ReactNode; tone: 'mute' | 'ban' | 'info' }): React.ReactElement {
  return (
    <div
      role="status"
      aria-live="polite"
      data-tone={tone}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-[var(--ux-line)] bg-[var(--ux-surface)] px-4 py-3 text-[15px]"
    >
      <Icon name={icon} className="shrink-0" />
      <p className="min-w-0 flex-1 basis-60">{children}</p>
      {actions ? <div className="flex items-center gap-4 text-[14px] font-semibold">{actions}</div> : null}
    </div>
  );
}

const LINK = 'inline-flex min-h-[44px] items-center underline';

/** The banner of a model: the sentence with its `<time>`, then the links. Pure; `SanctionBanner` adds the clock. */
export function SanctionBannerView({ model, timeZone }: { model: SanctionBannerModel; timeZone?: string | undefined }): React.ReactElement {
  const banned = model.kind === 'space_ban' || model.kind === 'community_ban';
  return (
    <Row
      icon={banned ? 'flag' : model.kind === 'age_hold' ? 'alert' : 'mute'}
      tone={banned ? 'ban' : 'mute'}
      actions={
        <>
          {model.noticeHref ? <Link href={model.noticeHref} className={LINK}>{SEE_NOTICE}</Link> : null}
          {model.appealHref ? <Link href={model.appealHref} className={LINK}>{APPEAL}</Link> : null}
          {model.playQuiz ? <Link href="/quizzes" className={LINK}>{PLAY_A_QUIZ}</Link> : null}
        </>
      }
    >
      {model.lead}
      {model.time ? <LocalTime iso={model.time.iso} format={model.time.format} timeZone={timeZone} /> : null}
      {model.tail}
      {model.rule ? ` ${model.rule}` : ''}
      {model.extra ? ` ${model.extra}` : ''}
    </Row>
  );
}

export interface BannerProps extends SanctionCtx {
  view: CmSanctionView;
  /** Called once when a timed sanction runs out while the page is open. */
  onEnded?: (() => void) | undefined;
}

/**
 * Any sanction banner. A timed one turns into the "ended" line by itself when its time comes (no reload). Until the browser knows its time
 * zone the times are written in UTC, so the server HTML and the first client render agree.
 */
export function SanctionBanner({ view, spaceLabel, now, timeZone, onEnded }: BannerProps): React.ReactElement {
  const client = useIsClient();
  const [ended, setEnded] = useState(false);
  const [start] = useState(() => now ?? Date.now());
  const tz = timeZone ?? (client ? undefined : 'UTC');
  const model = sanctionBanner(view, { spaceLabel, now: start, timeZone: tz });
  const endsAt = model.endsAtMs;

  useEffect(() => {
    if (endsAt === null) return;
    const wait = endsAt - Date.now();
    if (wait <= 0) { setEnded(true); onEnded?.(); return; }
    const t = window.setTimeout(() => { setEnded(true); onEnded?.(); }, Math.min(wait, MAX_TIMER));
    return () => window.clearTimeout(t);
  }, [endsAt, onEnded]);

  if (ended) return <LiftedNote kind={model.kind} />;
  return <SanctionBannerView model={model} timeZone={timeZone} />;
}

/** Replaces the composer while the fan is muted in a space (state 1 and 3). */
export function MuteBanner(props: BannerProps): React.ReactElement {
  return <SanctionBanner {...props} />;
}

/** Top of a space the fan is banned from (state 2 and 6): the board stays readable, no Join, no Write. */
export function SpaceBanNotice(props: BannerProps): React.ReactElement {
  return <SanctionBanner {...props} />;
}

/** Top of /community while the community access is suspended (state 7 and 8). */
export function CommunityBanNotice(props: BannerProps): React.ReactElement {
  return <SanctionBanner {...props} />;
}

/** "Your mute was lifted." (state 5). */
export function LiftedNote({ kind }: { kind: BannerKind | CmSanctionView }): React.ReactElement {
  const k = typeof kind === 'string' ? kind : bannerKind(kind);
  return <Row icon="check" tone="info">{liftedText(k)}</Row>;
}

/** The kick moment (state 4): the mute lands while the fan is typing. */
export function KickNote({ kind }: { kind: BannerKind | CmSanctionView }): React.ReactElement {
  const k = typeof kind === 'string' ? kind : bannerKind(kind);
  const t = kickText(k);
  return (
    <div role="alert" data-tone="kick" className="rounded-2xl border border-[var(--ux-line)] bg-[var(--ux-surface)] px-4 py-3 text-[15px]">
      <p className="font-semibold">{t.title}</p>
      {t.body ? <p className="mt-1 text-[14px] text-[var(--ux-muted)]">{t.body}</p> : null}
    </div>
  );
}
