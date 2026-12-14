'use client';

// COMMUNITY-1, lane C (CMC). PostEditor (board S11): Write or Preview, the toolbar (bold, italic, strike, H2, H3, lists, quote,
// divider, spoiler block, link, quiz card by URL, poll for trusted members), flair chips, title with its counter, cover (generated or a
// licensed photo with its credit line, no upload), summary, the anime spoiler line, a local draft every 5 seconds (this device
// only), validation lines under their fields, the filters' message with the draft kept, held and daily-cap notes, success toast.

import { EditorContent, useEditor } from '@tiptap/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';
import { SIZES } from '@/lib/community/limits';
import { CARE_CARD } from '@/lib/community/filters/messages';
import { wordsOf } from '@/lib/community/doc-schema';

import { Banner } from '../ui';
import { useCmViewer } from '../viewer';

import { GifBlockTool } from '../gifs/gif-block-tool';

import { bodyProblem, dailyLimitText } from './post-checks';
import { postExtensions } from './extensions';

import type { CmDoc, CmPostFull } from '@/lib/community/contract.types';
import type { GifProvider } from '@/lib/community/types';

export interface EditorSpace { id: number; slug: string; name: string; flairs: readonly string[]; anime: boolean; /** The anime Lounge with series to pick (R-C-1). */ lounge?: boolean }
export interface LibraryPhoto { id: number; credit: string }
interface Props {
  spaces: readonly EditorSpace[];
  initialSpaceId: number;
  edit?: CmPostFull | null;
  prompt?: string | null;
  arcs: ReadonlyArray<{ ord: number; name: string }>;
  /** The series a Lounge post can be about, with their arcs (R-C-1). */
  seriesChoices?: ReadonlyArray<{ groupId: number; name: string; arcs: ReadonlyArray<{ ord: number; name: string }> }>;
  photos: readonly LibraryPhoto[];
  groupName: string;
  gifsOn: boolean;
  gifProvider?: GifProvider | null;
}

const EMPTY: CmDoc = { type: 'doc', content: [{ type: 'paragraph' }] };
const draftKey = (spaceId: number): string => `cm_draft_${spaceId}`;
const SUMMARY_FEATURE = { min: 40, max: 60 };

type Errs = { title?: string; flair?: string; body?: string; summary?: string; submit?: string };

export function PostEditor({ spaces, initialSpaceId, edit, prompt, arcs, seriesChoices = [], photos, groupName, gifsOn, gifProvider = null }: Props): React.ReactElement {
  const router = useRouter();
  const toast = useUxToast();
  const viewer = useCmViewer();
  const [spaceId, setSpaceId] = useState(initialSpaceId);
  const space = spaces.find((s) => s.id === spaceId) ?? spaces[0]!;
  // The Space select (S11): the space the page is for, and the other spaces of this site the fan belongs to.
  const memberOf = viewer.status === 'in' ? viewer.me.spaces.map((x) => x.space_id) : [];
  const choices = spaces.filter((s) => s.id === initialSpaceId || s.id === spaceId || memberOf.includes(s.id));
  const [flair, setFlair] = useState(edit?.flair ?? '');
  const [title, setTitle] = useState(edit?.title ?? '');
  const [summary, setSummary] = useState(edit?.summary ?? '');
  const [cover, setCover] = useState<CmPostFull['cover']>(edit?.cover ?? { kind: 'generated' });
  const [arc, setArc] = useState<number | null>(edit?.spoiler_arc_ord ?? null);
  const [seriesId, setSeriesId] = useState<number | null>(edit?.series_group_id ?? null);
  const pickedSeries = seriesChoices.find((s) => s.groupId === seriesId) ?? null;
  const [optIn, setOptIn] = useState(edit?.search_opt_in ?? false);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [errs, setErrs] = useState<Errs>({});
  const [busy, setBusy] = useState(false);
  const [filterMsg, setFilterMsg] = useState<string | null>(null);
  const [care, setCare] = useState(false);
  const [saved, setSaved] = useState(false);
  const [poll, setPoll] = useState<{ on: boolean; options: string[]; days: number }>({ on: false, options: ['', ''], days: 3 });
  const [quizUrl, setQuizUrl] = useState('');
  const [quizOpen, setQuizOpen] = useState(false);
  const [offerDraft, setOfferDraft] = useState<CmDoc | null>(null);
  const dirty = useRef(false);

  const me = viewer.status === 'in' ? viewer.me : null;
  const tier = me?.spaces.find((s) => s.space_id === spaceId)?.tier ?? 'member';
  const trusted = tier === 'trusted' || tier === 'staff';
  const newMember = tier === 'new' || (me ? !me.spaces.some((s) => s.space_id === spaceId && s.tier !== 'new') : false);

  const editor = useEditor({
    extensions: postExtensions({ gifs: gifsOn && gifProvider !== null }),
    content: (edit?.body as object | null) ?? EMPTY,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Post body', 'data-testid': 'post-editor-body' } },
    onUpdate: () => { dirty.current = true; },
  });

  // The local draft: this device only, every 5 seconds while typing; reopening offers it (never auto-applied).
  useEffect(() => {
    if (edit) return;
    try { const raw = localStorage.getItem(draftKey(spaceId)); if (raw) { const d = JSON.parse(raw) as { title?: string; doc?: CmDoc }; if (d.doc) setOfferDraft(d.doc); if (d.title && !title) setTitle(d.title); } } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId]);
  useEffect(() => {
    if (edit) return;
    const t = window.setInterval(() => {
      if (!dirty.current || !editor) return;
      try { localStorage.setItem(draftKey(spaceId), JSON.stringify({ title, doc: editor.getJSON() })); setSaved(true); } catch { /* storage blocked */ }
      dirty.current = false;
    }, 5000);
    return () => window.clearInterval(t);
  }, [editor, spaceId, title, edit]);

  const gifCount = editor ? (editor.getJSON().content ?? []).filter((n) => n.type === 'gif').length : 0;
  const wordCount = editor ? wordsOf(editor.getText()) : 0;
  const summaryWords = wordsOf(summary);
  const toggle = (name: string, attrs?: Record<string, unknown>): void => { editor?.chain().focus().toggleMark(name, attrs).run(); };
  const chain = useCallback(() => editor?.chain().focus(), [editor]);

  function validate(): Errs {
    const e: Errs = {};
    // Read from the editor itself: a render may not have run since the last key.
    const wordCount = editor ? wordsOf(editor.getText()) : 0;
    const t = title.trim();
    if (t.length < SIZES.postTitleMin || t.length > SIZES.postTitleMax) e.title = `Titles need ${SIZES.postTitleMin} to ${SIZES.postTitleMax} characters.`;
    if (!edit && !flair) e.flair = 'Pick a flair.';
    const problem = bodyProblem(flair, wordCount, (editor?.getJSON().content ?? []).some((n) => n.type !== 'paragraph'));
    if (problem) e.body = problem;
    return e;
  }

  async function addLink(): Promise<void> {
    const url = window.prompt('Link address (http or https)');
    if (!url) return;
    chain()?.extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  async function addQuiz(): Promise<void> {
    const r = await call<{ site: string; quiz_id: string; title: string }>('GET', `/api/community/cards/quiz?url=${encodeURIComponent(quizUrl)}`);
    if (!r.ok) { setErrs((x) => ({ ...x, body: 'This quiz link does not work here.' })); return; }
    chain()?.insertContent({ type: 'quiz', attrs: { site: r.data.site, quiz_id: r.data.quiz_id } }).run();
    setQuizUrl(''); setQuizOpen(false);
  }

  async function publish(): Promise<void> {
    const e = validate();
    setErrs(e); setFilterMsg(null);
    if (Object.keys(e).length > 0 || !editor) return;
    setBusy(true);
    const doc = editor.getJSON() as CmDoc;
    const body = {
      title: title.trim(), body: doc, ...(summary.trim() ? { summary: summary.trim() } : {}), cover, ...(space.anime ? { spoiler_arc_ord: arc } : {}), ...(space.lounge ? { spoiler_arc_ord: seriesId !== null ? arc : null } : {}), ...(!edit && space.lounge && seriesId !== null && arc !== null ? { series_group_id: seriesId } : {}), search_opt_in: optIn,
      ...(edit ? {} : { flair }),
      ...(!edit && poll.on ? { poll: { options: poll.options.map((o) => o.trim()).filter(Boolean), closes_at: new Date(Date.now() + poll.days * 86400_000).toISOString() } } : {}),
    };
    const r = edit ? await call<{ post: CmPostFull; held: boolean; care: boolean }>('PATCH', `/api/community/posts/${edit.id}`, body) : await call<{ post: CmPostFull; held: boolean; care: boolean; href: string | null }>('POST', `/api/community/spaces/${spaceId}/posts`, body);
    setBusy(false);
    if (!r.ok) {
      if (r.error.error === 'blocked_term' || r.error.error === 'link_blocked' || r.error.error === 'contact_blocked') { setFilterMsg(r.error.message ?? errorText(r.error)); if (r.error.care) setCare(true); return; }
      const code = r.error.error;
      const text = code === 'rate_limited' ? dailyLimitText(tier === 'staff' ? 'staff' : tier) : errorText(r.error);
      setErrs({ submit: text });
      return;
    }
    try { localStorage.removeItem(draftKey(spaceId)); } catch { /* storage blocked */ }
    if (r.data.care) setCare(true);
    toast(r.data.held ? 'Waiting for a moderator' : `Posted in ${space.name}`);
    const href: string = ('href' in r.data && typeof r.data.href === 'string' ? r.data.href : null) ?? `/community/${space.slug}/posts`;
    router.push(href);
    router.refresh();
  }

  if (viewer.status === 'guest') return <Banner icon="user"><p><b>Sign in to write in {space.name}.</b></p><p className="cm-small cm-muted">Reading stays open to everyone.</p></Banner>;

  return (
    <div className="cm-editor" data-testid="post-editor">
      <div className="cm-row-wrap">
        <h1 className="cm-h1" style={{ fontSize: 24 }}>{edit ? 'Edit your post' : `Write a post in ${space.name}`}</h1>
        <span className="cm-spacer" />
        {saved ? <span className="cm-pill cm-pill-ok" role="status">Draft saved</span> : null}
        <UxButton variant="primary" disabled={busy} onClick={() => void publish()}>{edit ? 'Save' : 'Publish'}</UxButton>
      </div>
      {newMember ? <Banner icon="clock"><p><b>Your first post may wait for a moderator.</b></p><p className="cm-small cm-muted">New accounts and accounts with no quiz played yet. Usually under 12 hours.</p></Banner> : null}
      {offerDraft ? <Banner icon="pen"><p>You have a draft on this device.</p><div className="cm-row-wrap"><UxButton size="sm" variant="ghost" onClick={() => { editor?.commands.setContent(offerDraft as object); setOfferDraft(null); }}>Continue your draft</UxButton><UxButton size="sm" variant="quiet" onClick={() => { try { localStorage.removeItem(draftKey(spaceId)); } catch { /* blocked */ } setOfferDraft(null); }}>Discard it</UxButton></div></Banner> : null}
      {filterMsg ? <Banner icon="alert" tone="no" role="alert"><p>{filterMsg}</p></Banner> : null}
      {care ? <Banner icon="heart" tone="ok"><p><b>{CARE_CARD.text}</b></p><p className="cm-small cm-muted">{CARE_CARD.note} {CARE_CARD.visibility}.</p></Banner> : null}
      {errs.submit ? <Banner icon="alert" tone="no" role="alert"><p>{errs.submit}</p></Banner> : null}

      {!edit && choices.length > 1 ? (
        <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">Space</span>
          <select className="cm-select" value={spaceId} onChange={(e) => { setSpaceId(Number(e.target.value)); setFlair(''); }}>{choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
      ) : null}

      <div className="cm-cols cm-editor-cols">
      <div className="cm-editor cm-editor-main">
      <fieldset className="cm-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
        <legend className="cm-h3">Flair (pick one)</legend>
        <div className="cm-choice" role="radiogroup" aria-label="Flair">
          {space.flairs.map((f) => <button key={f} type="button" role="radio" aria-checked={flair === f} className="ux-chip" disabled={Boolean(edit)} onClick={() => setFlair(f)}>{f}</button>)}
        </div>
        {errs.flair ? <p className="cm-field-error" role="alert">{errs.flair}</p> : null}
      </fieldset>

      <label className="cm-stack" style={{ gap: 6 }}>
        <span className="cm-h3">Title</span>
        <input className="cm-input" value={title} maxLength={SIZES.postTitleMax + 20} placeholder={prompt ?? ''} onChange={(e) => setTitle(e.target.value)} aria-invalid={Boolean(errs.title)} />
        <span className="cm-hint">{title.trim().length} / {SIZES.postTitleMax} {'·'} at least {SIZES.postTitleMin}</span>
        {errs.title ? <span className="cm-field-error" role="alert">{errs.title}</span> : null}
      </label>

      <div className="cm-row-wrap" role="group" aria-label="Write or preview">
        {(['write', 'preview'] as const).map((m) => <button key={m} type="button" className="ux-chip" aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'write' ? 'Write' : 'Preview'}</button>)}
      </div>

      {mode === 'write' ? (
        <>
          <div className="cm-toolbar" role="toolbar" aria-label="Formatting">
            <button type="button" className="cm-tool" aria-label="Bold" aria-pressed={editor?.isActive('bold') ?? false} onClick={() => toggle('bold')}>B</button>
            <button type="button" className="cm-tool" aria-label="Italic" aria-pressed={editor?.isActive('italic') ?? false} onClick={() => toggle('italic')}><i>I</i></button>
            <button type="button" className="cm-tool" aria-label="Strike" aria-pressed={editor?.isActive('strike') ?? false} onClick={() => toggle('strike')}><s>S</s></button>
            <button type="button" className="cm-tool" aria-label="Heading 2" aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false} onClick={() => chain()?.toggleHeading({ level: 2 }).run()}>H2</button>
            <button type="button" className="cm-tool" aria-label="Heading 3" aria-pressed={editor?.isActive('heading', { level: 3 }) ?? false} onClick={() => chain()?.toggleHeading({ level: 3 }).run()}>H3</button>
            <button type="button" className="cm-tool" aria-label="Bullet list" aria-pressed={editor?.isActive('bulletList') ?? false} onClick={() => chain()?.toggleBulletList().run()}>&bull;</button>
            <button type="button" className="cm-tool" aria-label="Numbered list" aria-pressed={editor?.isActive('orderedList') ?? false} onClick={() => chain()?.toggleOrderedList().run()}>1.</button>
            <button type="button" className="cm-tool" aria-label="Quote" aria-pressed={editor?.isActive('blockquote') ?? false} onClick={() => chain()?.toggleBlockquote().run()}>&ldquo;</button>
            <button type="button" className="cm-tool" aria-label="Divider" onClick={() => chain()?.setHorizontalRule().run()}>{'─'}</button>
            <button type="button" className="cm-tool" aria-label="Spoiler block" aria-pressed={editor?.isActive('spoiler') ?? false} onClick={() => { if (editor?.isActive('spoiler')) chain()?.lift('spoiler').run(); else chain()?.wrapIn('spoiler').run(); }}><Icon name="eye" /></button>
            <button type="button" className="cm-tool" aria-label="Link" aria-pressed={editor?.isActive('link') ?? false} onClick={() => void addLink()}><Icon name="link" /></button>
            <button type="button" className="cm-tool" aria-label="Quiz card" onClick={() => setQuizOpen((o) => !o)}><Icon name="target" /></button>
            {gifsOn && gifProvider ? <GifBlockTool space={spaceId} provider={gifProvider} count={gifCount} locked={tier === 'new'} onInsert={(a) => chain()?.insertContent({ type: 'gif', attrs: a }).run()} /> : null}
            <button type="button" className="cm-tool" aria-label={trusted ? 'Poll' : 'Poll, locked'} aria-disabled={!trusted} title={trusted ? 'Add a poll' : 'Polls unlock for trusted members.'} onClick={() => { if (trusted && !edit) setPoll((p) => ({ ...p, on: !p.on })); }}><Icon name="debate" /></button>
          </div>
          {!trusted ? <p className="cm-hint">Polls unlock for trusted members. Trusted members and staff get the Poll tool: 2 to 6 options, 1 to 7 days, results from 5 votes.</p> : null}
          {quizOpen ? (
            <div className="cm-row-wrap"><input className="cm-input" style={{ flex: 1 }} placeholder="Paste a quiz link" aria-label="Quiz link" value={quizUrl} onChange={(e) => setQuizUrl(e.target.value)} /><UxButton size="sm" variant="primary" onClick={() => void addQuiz()}>Add</UxButton></div>
          ) : null}
          {poll.on ? (
            <div className="cm-poll" aria-label="Poll options">
              {poll.options.map((o, i) => <input key={i} className="cm-input" style={{ marginTop: 8 }} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} maxLength={80} value={o} onChange={(e) => setPoll((p) => ({ ...p, options: p.options.map((x, j) => (j === i ? e.target.value : x)) }))} />)}
              <div className="cm-row-wrap" style={{ marginTop: 8 }}>
                {poll.options.length < 6 ? <UxButton size="sm" variant="ghost" onClick={() => setPoll((p) => ({ ...p, options: [...p.options, ''] }))}>Add an option</UxButton> : null}
                <label className="cm-small">Open for <select className="cm-select" value={poll.days} onChange={(e) => setPoll((p) => ({ ...p, days: Number(e.target.value) }))}>{[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d} {d === 1 ? 'day' : 'days'}</option>)}</select></label>
              </div>
            </div>
          ) : null}
          <div className="cm-tiptap"><EditorContent editor={editor} /></div>
          <p className="cm-hint" role="status">{wordCount} words{flair === 'Blog' ? ` · Blog needs ${SIZES.blogMinWords}` : ''}</p>
          {errs.body ? <p className="cm-field-error" role="alert">{errs.body}</p> : null}
        </>
      ) : (
        <div className="cm-post" aria-label="Preview">
          <p className="cm-muted">Preview {'·'} as fans will see it</p>
          <h2 className="cm-h2">{title || 'Your title'}</h2>
          <div className="cm-tiptap"><EditorContent editor={editor} /></div>
        </div>
      )}

      </div>
      <aside className="cm-editor cm-editor-side" aria-label="Post details">
      <section className="cm-stack" style={{ gap: 8 }}>
        <h2 className="cm-h3">Cover <span className="cm-muted">optional</span></h2>
        <div className="cm-cover-pick">
          <button type="button" aria-pressed={cover?.kind === 'generated'} onClick={() => setCover({ kind: 'generated' })}>Generated cover</button>
          {photos.map((p) => <button key={p.id} type="button" aria-pressed={cover?.kind === 'library' && cover.photo_id === p.id} onClick={() => setCover({ kind: 'library', photo_id: p.id })}>Licensed photo of {groupName} {'·'} {p.credit}</button>)}
        </div>
        <p className="cm-hint">From the admin photo library only. No upload.</p>
      </section>

      {space.anime && arcs.length > 0 ? (
        <section className="cm-stack" style={{ gap: 8 }}>
          <h2 className="cm-h3">Spoiler line</h2>
          <div className="cm-choice" role="radiogroup" aria-label="Spoiler line">
            <button type="button" role="radio" aria-checked={arc === null} className="ux-chip" onClick={() => setArc(null)}>No spoilers</button>
            {arcs.map((a) => <button key={a.ord} type="button" role="radio" aria-checked={arc === a.ord} className="ux-chip" onClick={() => setArc(a.ord)}>Spoilers up to: {a.name}</button>)}
          </div>
          <p className="cm-hint">Arcs from the series. Readers behind it see a cover.</p>
        </section>
      ) : null}

      {space.lounge ? (
        <section className="cm-stack" style={{ gap: 8 }}>
          <h2 className="cm-h3">Spoiler line <span className="cm-muted">optional</span></h2>
          <label className="cm-stack" style={{ gap: 6 }}>
            <span className="cm-small">Which series does this post talk about?</span>
            <select className="cm-input" value={seriesId ?? ''} disabled={Boolean(edit)} onChange={(e) => { setSeriesId(e.target.value ? Number(e.target.value) : null); setArc(null); }}>
              <option value="">No spoilers</option>
              {seriesChoices.map((s) => <option key={s.groupId} value={s.groupId}>{s.name}</option>)}
            </select>
          </label>
          {pickedSeries ? (
            <div className="cm-choice" role="radiogroup" aria-label="Spoiler line">
              <button type="button" role="radio" aria-checked={arc === null} className="ux-chip" onClick={() => setArc(null)}>No spoilers</button>
              {pickedSeries.arcs.map((a) => <button key={a.ord} type="button" role="radio" aria-checked={arc === a.ord} className="ux-chip" onClick={() => setArc(a.ord)}>Spoilers up to: {a.name}</button>)}
            </div>
          ) : null}
          <p className="cm-hint">Readers who are behind this arc of the series see a cover.</p>
        </section>
      ) : null}

      <label className="cm-stack" style={{ gap: 6 }}>
        <span className="cm-h3">Summary</span>
        <textarea className="cm-textarea" value={summary} maxLength={SIZES.postTitleMax * 5} onChange={(e) => setSummary(e.target.value)} />
        <span className="cm-hint">Needed if you want the post featured. {summaryWords} words {'·'} {SUMMARY_FEATURE.min} to {SUMMARY_FEATURE.max} to be featured</span>
      </label>
      <label className="cm-check"><input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} /> Let search engines show this post if it is featured (adults only)</label>
      <p className="cm-hint">Before you publish: talk about the work, not the private life. No lyrics. Links only from the allowed list. <Link href="/community/rules">Rules</Link></p>
      </aside>
      </div>
    </div>
  );
}
