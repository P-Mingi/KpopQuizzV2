'use client';

// SOCIAL-1 S1b: the week of the social queue, mobile first (docs/social/prototype/dashboard-social.html). Filters by platform and "à faire
// à la main", one card per post with its status, Approuver, Annuler, Retirer, the Reddit kit and the manual Instagram kit. Nothing here
// publishes: the owner posts by hand, and the automatic publishing of SOCIAL-2 is off.
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';

import { approveAction, approveAllAction, markPostedAction, unapproveAction, withdrawAction } from '@/app/(site)/admin/social/actions';
import { ActionForm, Hidden, Submit } from '@/components/admin/insta/ActionForm';
import { CopyButton } from '@/components/admin/insta/CopyButton';
import { BTN, CHIP, H2, HINT, INPUT, LABEL, NOTE_WARN, PANEL } from '@/components/admin/insta/ui';

import { FORMAT_FR, parisDay, parisLabel, PLATFORM_FR, STATUS_FR } from './labels';
import { pasteText, redditSubmitUrl } from './types';

import type { SocialCard } from './types';

type Filter = 'all' | 'instagram' | 'reddit' | 'pinterest' | 'manual';
const FILTERS: ReadonlyArray<{ key: Filter; label: string }> = [
  { key: 'all', label: 'Tout' }, { key: 'instagram', label: 'Instagram' }, { key: 'reddit', label: 'Reddit' }, { key: 'pinterest', label: 'Pinterest' },
  { key: 'manual', label: 'A faire à la main' },
];

const keep = (f: Filter) => (c: SocialCard): boolean => (f === 'all' ? true : f === 'manual' ? c.status === 'manual_pending' : c.platform === f);

export interface SocialBoardProps {
  readonly live: boolean;
  readonly posts: readonly SocialCard[];
  readonly autopublishAsked: boolean;
  readonly title: string;
  readonly prevWeek: string;
  readonly nextWeek: string;
  readonly thisWeek: string;
  readonly importPanel?: React.ReactNode;
}

export function SocialBoard({ live, posts, autopublishAsked, title, prevWeek, nextWeek, thisWeek, importPanel }: SocialBoardProps): React.ReactElement {
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(() => posts.filter(keep(filter)), [posts, filter]);
  const days = useMemo(() => {
    const out = new Map<string, SocialCard[]>();
    for (const c of shown) {
      const d = parisDay(c.at);
      out.set(d, [...(out.get(d) ?? []), c]);
    }
    return [...out.entries()];
  }, [shown]);
  const guardedIds = posts.filter((c) => c.status === 'guarded').map((c) => c.id);
  const manual = posts.filter((c) => c.status === 'manual_pending').length;

  return (
    <div className="flex flex-col gap-4 pb-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-bold text-primary">{title}</h1>
        <nav aria-label="Semaines" className="flex flex-wrap gap-2">
          <Link className={BTN} href={`/admin/social?week=${prevWeek}`}>Semaine précédente</Link>
          <Link className={BTN} href={`/admin/social?week=${thisWeek}`}>Cette semaine</Link>
          <Link className={BTN} href={`/admin/social?week=${nextWeek}`}>Semaine suivante</Link>
        </nav>
        <p className={HINT}>
          {posts.length} post{posts.length > 1 ? 's' : ''} cette semaine, {guardedIds.length} à approuver, {manual} à faire à la main. Heures de Paris.
        </p>
        <p className={NOTE_WARN}>
          Instagram : publication auto coupée dans ce lot (SOCIAL-2 la branchera). Reddit et les posts manuels se font à la main avec le kit. Pinterest : un Pin approuvé entre dans le flux de son tableau à son heure, et Pinterest le publie.
          {autopublishAsked ? ' SOCIAL_AUTOPUBLISH vaut 1 mais est ignoré ici.' : ''}
        </p>
      </header>

      {importPanel}

      {!live ? (
        <p className={PANEL}>Rien à afficher tant que le SQL SOCIAL-1 n&apos;est pas appliqué (tables social_posts et social_templates), ou la base ne répond pas.</p>
      ) : (
        <>
          <div role="group" aria-label="Filtrer" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
                className={`${BTN} ${filter === f.key ? 'border-2 border-[var(--text-primary)]' : ''}`}>
                {f.label}
              </button>
            ))}
          </div>
          {guardedIds.length > 0 && (
            <ActionForm action={approveAllAction} className="flex flex-col gap-2">
              <Hidden name="ids" value={guardedIds.join(',')} />
              <Submit variant="primary">Approuver tout ce qui est PASS ({guardedIds.length})</Submit>
            </ActionForm>
          )}
          {days.length === 0 ? (
            <p className={PANEL}>Rien cette semaine pour ce filtre.</p>
          ) : (
            days.map(([day, cards]) => (
              <section key={day} aria-label={day} className="flex flex-col gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-secondary">{day}</h2>
                {cards.map((c) => <PostCard key={c.id} card={c} />)}
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}

function PostCard({ card: c }: { card: SocialCard }): React.ReactElement {
  const first = c.media[0];
  return (
    <article className={`${PANEL} grid grid-cols-[64px_1fr] gap-3`}>
      {first ? (
        // A thumbnail from the public bucket social-media; the alt is the one the creative wrote.
        <img src={first.url} alt={first.alt} width={64} height={80} loading="lazy" className="h-20 w-16 rounded-md object-cover" />
      ) : (
        <div aria-hidden="true" className="h-20 w-16 rounded-md bg-elevated" />
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          <span className={CHIP}>{PLATFORM_FR[c.platform]}</span>
          <span className={CHIP}>{FORMAT_FR[c.format]}{c.media.length > 1 ? ` ${c.media.length}` : ''}</span>
          <span className={CHIP}>{c.pillar.toUpperCase()}</span>
          <span className={CHIP}>{c.inFeed ? STATUS_FR.published_pending_pinterest : STATUS_FR[c.status]}</span>
          <span className={CHIP}>{parisLabel(c.at)}</span>
          <span className={CHIP}>{c.platform === 'reddit' ? `r/${c.account}` : c.account}</span>
        </div>
        <p className="text-sm font-semibold text-primary break-words">{c.title ?? c.caption.split('\n')[0]}</p>
        {c.error && <p className="text-sm font-medium text-[#9b1c1c]">{c.error}</p>}
        {c.postedUrl && <a className="text-sm text-primary underline break-all" href={c.postedUrl} target="_blank" rel="noopener noreferrer">Voir le post</a>}
        <Actions card={c} />
      </div>
    </article>
  );
}

function Actions({ card: c }: { card: SocialCard }): React.ReactElement | null {
  if (c.status === 'guarded') {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionForm action={approveAction} className="flex flex-col gap-1"><Hidden name="postId" value={c.id} /><Submit variant="primary">Approuver</Submit></ActionForm>
        <ActionForm action={withdrawAction} className="flex flex-col gap-1"><Hidden name="postId" value={c.id} /><Submit variant="danger">Retirer</Submit></ActionForm>
        <Preview card={c} />
      </div>
    );
  }
  if (c.status === 'approved') {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionForm action={unapproveAction} className="flex flex-col gap-1"><Hidden name="postId" value={c.id} /><Submit>Annuler</Submit></ActionForm>
        <Preview card={c} />
      </div>
    );
  }
  if (c.status === 'manual_pending') return <ManualKit card={c} />;
  return <Preview card={c} />;
}

/** The whole text and the pictures of a post, folded (the text is in the HTML, the fold is a native details). */
function Preview({ card: c }: { card: SocialCard }): React.ReactElement {
  return (
    <details className="w-full">
      <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-primary">Voir</summary>
      <div className="flex flex-col gap-2">
        {c.title && <p className="text-sm font-semibold text-primary">{c.title}</p>}
        <pre className="whitespace-pre-wrap rounded-lg border border-default bg-elevated p-2 text-sm text-primary">{pasteText(c)}</pre>
        {c.notes && <p className={HINT}>Gardien : {c.notes}</p>}
        <MediaLinks card={c} />
      </div>
    </details>
  );
}

function MediaLinks({ card: c }: { card: SocialCard }): React.ReactElement | null {
  if (c.media.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {c.media.map((m, i) => (
        <li key={m.url}><a className={BTN} href={m.url} target="_blank" rel="noopener noreferrer" download>Image {i + 1}</a></li>
      ))}
    </ul>
  );
}

/** Reddit kit or manual Instagram kit: the owner copies, posts on the platform, then pastes the post's link. */
function ManualKit({ card: c }: { card: SocialCard }): React.ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const reddit = c.platform === 'reddit';
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BTN} onClick={() => dialog.current?.showModal()}>{reddit ? 'Ouvrir le kit Reddit' : 'Ouvrir le kit'}</button>
        <ActionForm action={unapproveAction} className="flex flex-col gap-1"><Hidden name="postId" value={c.id} /><Submit>Annuler</Submit></ActionForm>
      </div>
      <dialog ref={dialog} aria-label={reddit ? 'Kit Reddit' : 'Kit manuel'} className="w-[92vw] max-w-lg rounded-2xl border border-default bg-surface p-4 text-primary backdrop:bg-black/60">
        <div className="flex flex-col gap-3">
          <h2 className={H2}>{reddit ? `Kit Reddit : tu postes toi-même sur r/${c.account}` : `Kit ${PLATFORM_FR[c.platform]} : tu postes toi-même`}</h2>
          {c.rule && <p className={NOTE_WARN}>Règle : {c.rule}</p>}
          {c.title && (
            <>
              <p className="text-sm font-semibold">Titre</p>
              <pre className="whitespace-pre-wrap rounded-lg border border-default bg-elevated p-2 text-sm">{c.title}</pre>
              <CopyButton text={c.title} label="Copier le titre" />
            </>
          )}
          <p className="text-sm font-semibold">{reddit ? 'Texte' : 'Légende'}</p>
          <pre className="whitespace-pre-wrap rounded-lg border border-default bg-elevated p-2 text-sm">{pasteText(c)}</pre>
          <CopyButton text={pasteText(c)} label={reddit ? 'Copier le texte' : 'Copier la légende'} />
          <MediaLinks card={c} />
          {reddit && <a className={BTN} href={redditSubmitUrl(c.account)} target="_blank" rel="noopener noreferrer">Ouvrir la page de soumission</a>}
          <ActionForm action={markPostedAction}>
            <Hidden name="postId" value={c.id} />
            <label className={LABEL}>
              Lien du post publié
              <input name="url" type="url" inputMode="url" required className={INPUT} placeholder={reddit ? 'https://www.reddit.com/r/...' : 'https://www.instagram.com/p/...'} />
            </label>
            <Submit variant="primary">Marquer comme posté</Submit>
          </ActionForm>
          <button type="button" className={BTN} onClick={() => dialog.current?.close()}>Fermer</button>
        </div>
      </dialog>
    </>
  );
}
