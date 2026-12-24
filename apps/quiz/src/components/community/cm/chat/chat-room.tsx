'use client';

// COMMUNITY-1 lane B (plan 8.1 and 11.5, boards S06, S07, S03b): the chat island. Desktop: three panes (rooms, the chat, details with
// pins and moderators; no online list). Phone: the chat full screen, the room name opens the switcher sheet. One store per room
// (lib/community/chat-store.ts) bound with useSyncExternalStore; one socket per tab (lib/community/realtime-client.ts), opened only
// here and freed when the tab has been hidden for 2 minutes. Writes are calls to /api/community: the browser never writes to Supabase.
// A page gives it a room, a space, the viewer and, for a member, the first history (or lets the island fetch it).

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import '@/styles/community/chat.css';
import '@/styles/community/gifs.css';

import { withBasePath } from '@/lib/site/base-path';
import { ChatStore } from '@/lib/community/chat-store';
import { openRoomSocket } from '@/lib/community/realtime-client';
import { EDIT_WINDOW_MINUTES } from '@/lib/community/limits';
import { ConfirmSheet } from '@/components/ux-v1/confirm-sheet';
import { Sheet } from '@/components/ux-v1/sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { GifListProvider } from '../gifs/gif-tile';
import { RoomStickerSlot } from '../stickers/room-sticker-slot';
import { deleteMessage, fetchTransport, muteFan, pinMessage, reactors as loadReactors } from './chat-api';
import { CHAT } from './copy';
import { Composer } from './composer';
import { useMediaQuery } from './hooks';
import { IcLock } from './icons';
import { MessageList } from './message-list';
import { MessageMenu } from './message-menu';
import { ChannelList, DetailsPane, RoomSwitcher } from './panes';
import { useChatModHooks } from '../mod/chat-mod-sheets';
import { KickNote, LiftedNote, MuteBanner, SanctionBanner } from '../safety/sanction-banners';
import { REACTION_LABEL, ReactionIcon } from './icons';
import { ConnectionState, JumpToLatest, LiveBadge, PinnedBar, RulesBanner } from './small';

import type { MessageListHandle } from './message-list';
import type { RowCtx } from './message-row';
import type { CmHistory, CmMessageOut, CmMessageView, Id } from '@/lib/community/contract.types';
import type { CmSanctionView } from '@/lib/community/contract.types';
import type { Reaction, SanctionKind } from '@/lib/community/types';
import type { ChatHooks, ChatMod, ChatRoomLink, ChatSpace, ChatViewer } from './types';

export interface ChatRoomProps extends ChatHooks {
  room: ChatRoomLink;
  rooms: ChatRoomLink[];
  space: ChatSpace;
  viewer: ChatViewer;
  mods: ChatMod[];
  /** The first page the page already holds (a member's last 50). Absent: the island fetches it. */
  initialHistory?: CmHistory | null;
  lastReadSeq?: number | null;
  /** `starts_at`, `ends_at` of an event room. */
  window?: { startsAt: string | null; endsAt: string | null } | null;
  /** A sanction in force when the page loaded (the composer is replaced, reading still works). */
  sanction?: { kind: SanctionKind; until: string | null; noticeId: number | null; rule?: CmSanctionView['rule'] } | null;
  /** `cm_members.notif` label ("Mentions and replies" or "Nothing"). */
  notifLabel?: string;
  onNotification?: (type: string) => void;
  /** CM-3a: the sticker picker button, mounted in the composer by lane CM-3b. */
  stickerSlot?: React.ReactNode;
  /** CM-3a: display names of the fans typing now. No realtime event carries this yet, so a page passes none and no line shows. */
  typingNames?: readonly string[];
}

/** What the message menu's Report hands to lane D's report sheet (R-D-30): the message, its room and the author's display name, null on a tombstone. */
export const reportArgs = (m: Pick<CmMessageView, 'id' | 'author'>, channelId: Id): Parameters<NonNullable<ChatHooks['onReport']>>[0] => ({ messageId: m.id, channelId, authorName: m.author?.name ?? null });

const localDate = (iso: string): string => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

export function ChatRoom(props: ChatRoomProps): React.ReactElement {
  const { room, rooms, space, viewer, mods } = props;
  const toast = useUxToast();
  // Lane D's sheets (report, mod action, block GIF) are mounted here; a page may still pass its own hooks, which win.
  // R-D-30: the sheets name the real room (rooms of the space) and the reported fan (the message author's display name).
  const modRooms = useMemo(() => rooms.map(({ id, slug, name }) => ({ id, slug, name })), [rooms]);
  const mod = useChatModHooks(
    { id: space.id, site: space.siteId, name: space.displayName, slug: space.slug, rules: space.rules, rooms: modRooms },
    { signedIn: viewer.signedIn ?? true, role: viewer.staffRole },
  );
  const hk = { ...mod.hooks, ...(props.onReport ? { onReport: props.onReport } : {}), ...(props.onStaffAction ? { onStaffAction: props.onStaffAction } : {}), ...(props.onBlockGif ? { onBlockGif: props.onBlockGif } : {}) };
  const phone = useMediaQuery('(max-width: 768px)');
  const store = useMemo(() => new ChatStore({ channelId: room.id, me: viewer.id, transport: fetchTransport(room.id), ...(props.onNotification ? { onNotification: props.onNotification } : {}) }), [room.id, viewer.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const list = useRef<MessageListHandle>(null);
  const [switcher, setSwitcher] = useState(false);
  const [replyTo, setReplyTo] = useState<CmMessageView | null>(null);
  const [editing, setEditing] = useState<CmMessageView | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [menu, setMenu] = useState<{ m: CmMessageView; mode: 'popover' | 'sheet'; x: number; y: number } | null>(null);
  const [del, setDel] = useState<CmMessageView | null>(null);
  const [rx, setRx] = useState<{ m: CmMessageView; reaction: Reaction; users: Array<{ id: string; handle: string }>; total: number } | null>(null);
  const [muted, setMuted] = useState(() => new Set(viewer.muted));
  const [pinsOpen, setPinsOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const markTimer = useRef<number | null>(null);
  const [prefill] = useState<{ text: string; key: number }>({ text: '', key: 0 });
  const [hint, setHint] = useState<{ text: string; key: number }>({ text: '', key: 0 });

  // History, the socket and the tab's visibility.
  useEffect(() => {
    let sock: { close(): void } | null = null;
    void store.load(props.initialHistory ?? undefined, props.lastReadSeq ?? null);
    const rt = (want: 'open' | 'close'): void => {
      if (want === 'close') { sock?.close(); sock = null; return; }
      sock?.close();
      sock = openRoomSocket({
        channelId: room.id, userId: viewer.id,
        onEvent: (e, p) => store.onEvent(e, p),
        onStatus: (s) => { if (s === 'subscribed') void store.onSubscribed(); else store.onSocketDown(s === 'refused'); },
      });
    };
    store.setSocketHandler(rt);
    // A tab opened in the background starts hidden: no polling until it is shown (CM-1b OPS2).
    const vis = (): void => store.setVisible(document.visibilityState === 'visible');
    vis();
    store.start();
    const online = (): void => { const w = store.getSnapshot().rows.find((r) => r.kind === 'pending' && r.state === 'waiting'); if (w && w.kind === 'pending') void store.retry(w.nonce); void store.fillGap(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', online); sock?.close(); store.dispose(); };
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  const messages = useMemo(() => new Map([...snap.pinnedRows, ...snap.rows.flatMap((r) => (r.kind === 'message' ? [[r.m.id, r.m] as const] : []))]), [snap.rows, snap.pinnedRows]);
  const waiting = useMemo(() => snap.rows.flatMap((r) => (r.kind === 'pending' && r.state === 'waiting' ? [r] : [])), [snap.rows]);
  const empty = snap.status === 'ready' && snap.rows.every((r) => r.kind !== 'message');

  // "Jump to latest" marks the room read; reading at the bottom does too (after a moment).
  useEffect(() => {
    if (snap.status !== 'ready' || snap.newBelow > 0 || !snap.lastSeq) return;
    if (markTimer.current) window.clearTimeout(markTimer.current);
    markTimer.current = window.setTimeout(() => { if (document.visibilityState === 'visible') void store.markRead(); }, 1500);
    return () => { if (markTimer.current) window.clearTimeout(markTimer.current); };
  }, [snap.lastSeq, snap.status, snap.newBelow, store]);

  const jumpTo = useCallback(async (id: number): Promise<void> => {
    if (list.current?.scrollToId(id)) return;
    for (let i = 0; i < 6; i++) { await store.loadOlder(); await new Promise((r) => window.setTimeout(r, 30)); if (list.current?.scrollToId(id)) return; }
    toast('That message is too far back.');
  }, [store, toast]);

  const ctx: RowCtx = useMemo(() => ({
    me: viewer.id, meHandle: viewer.handle, autoplay: viewer.gifAutoplay, canReact: space.status === 'open' && snap.channel?.status === 'open', muted,
    noticeHref: (id: number) => withBasePath(`/community/notices/${id}`),
    onReply: (m) => { setEditing(null); setReplyTo(m); setFocusKey((k) => k + 1); },
    onReact: (m, r, on) => { void store.react(m.id, r, on); },
    onReactors: (m, r) => { void loadReactors(m.id, r).then((res) => { if (res) setRx({ m, reaction: r, users: res.users, total: res.total }); }); },
    onMenu: (m, mode, anchor) => {
      const box = wrap.current?.getBoundingClientRect(); const a = anchor?.getBoundingClientRect();
      setMenu({ m, mode, x: a && box ? Math.max(8, a.right - box.left - 220) : 8, y: a && box ? a.bottom - box.top + 4 : 8 });
    },
    onJump: (id) => { void jumpTo(id); },
    onUnmute: (uid) => { void muteFan(uid, false); setMuted((s) => { const n = new Set(s); n.delete(uid); return n; }); },
    onAuthorClick: props.onAuthorClick,
    renderAuthor: props.renderAuthor,
  }), [viewer.id, viewer.handle, viewer.gifAutoplay, space.status, snap.channel?.status, muted, store, jumpTo, props.onAuthorClick, props.renderAuthor]);

  // What closes the composer (reading always works): a lock, the end of an event, a resting space, a sanction.
  const now = Date.now();
  const endsAt = props.window?.endsAt ? Date.parse(props.window.endsAt) : null;
  const startsAt = props.window?.startsAt ? Date.parse(props.window.startsAt) : null;
  const kick = snap.kicked && (snap.kicked.space_id === null || snap.kicked.space_id === space.id) ? snap.kicked : null;
  const sanction = kick && kick.kind !== 'lift' ? { kind: kick.kind, until: null as string | null, noticeId: null as number | null } : kick?.kind === 'lift' ? null : props.sanction ?? null;
  let closed: { icon: React.ReactNode; title: string; note?: string; href?: string; hrefLabel?: string } | null = null;
  if (sanction) closed = null; // the banner below replaces the composer
  else if (space.status === 'resting') closed = { icon: <IcLock size={18} />, title: CHAT.resting };
  else if (snap.channel?.status === 'archived') closed = { icon: <IcLock size={18} />, title: CHAT.archived };
  else if (snap.channel?.status === 'locked' && viewer.tier !== 'staff') closed = { icon: <IcLock size={18} />, title: CHAT.locked, note: CHAT.lockedNote };
  else if (endsAt !== null && now > endsAt) closed = { icon: <IcLock size={18} />, title: CHAT.eventEnded(localDate(props.window!.endsAt!)) };
  else if (startsAt !== null && now < startsAt && viewer.tier !== 'staff') closed = { icon: <IcLock size={18} />, title: CHAT.eventNotOpen(localDate(props.window!.startsAt!)) };

  const sanctionView: CmSanctionView | null = sanction ? { scope: kick && kick.space_id === null ? 'community' : 'space', space_id: space.id, kind: sanction.kind, ends_at: sanction.until, notice_id: sanction.noticeId, rule: ('rule' in sanction ? sanction.rule : null) ?? null } : null;
  const bannerProps = { view: sanctionView!, spaceLabel: space.displayName };
  const onEdited = (m: CmMessageOut): void => { store.applyEdit(m); setEditing(null); };

  const roomHeader = (
    <header className="cmc-hd">
      {/* One H1; both variants are in the HTML and the CSS shows one (no switch after hydration: no layout shift) */}
      <div className="cmc-hd-l">
        <h1>
          <button type="button" className="cmc-hd-t is-btn cmc-only-phone" aria-haspopup="dialog" aria-label={`#${room.name}. ${CHAT.switchRoom}`} onClick={() => setSwitcher(true)}><span><span aria-hidden="true">#</span>{room.name}</span><small>{space.displayName} ·</small></button>
          <span className="cmc-hd-t cmc-only-desk"><span aria-hidden="true">#</span>{room.name}</span>
        </h1>
        {room.topic ? <small className="cmc-only-desk">{room.topic}</small> : null}
      </div>
      {snap.status === 'error' ? null : <LiveBadge live={snap.live} lastAt={snap.lastMessageAt} />}
    </header>
  );

  return (
    <div className="cmc-root" data-testid="chat-room" data-room={room.id} data-connection={snap.connection} ref={wrap}>
      <ChannelList space={space} rooms={rooms} currentId={room.id} />
      <section className="cmc-chat" aria-label={`#${room.name}`}>
        {roomHeader}
        <ConnectionState connection={snap.connection} />
        <GifListProvider>
          <div className="cmc-stage">
          <PinnedBar pins={snap.pins} messages={messages} onOpen={() => (phone ? setPinsOpen(true) : list.current?.scrollToId(snap.pins[snap.pins.length - 1] ?? 0))} />
            {snap.status === 'loading' ? <div className="cmc-skel" role="status" aria-label="Loading messages">{['70%', '45%', '85%', '55%'].map((w, i) => <div key={i}><i /><span style={{ width: w }} /></div>)}</div> : null}
            {snap.status === 'error' ? <div className="cmc-err" role="alert"><p>{CHAT.historyError}</p><button type="button" className="ux-btn ux-btn-ghost" onClick={() => void store.load()}>{CHAT.tryAgain}</button></div> : null}
            {snap.status === 'ready' ? (
              <>
                {empty && snap.rows.length === 0 ? (
                  <div className="cmc-empty"><p><b>{CHAT.emptyTitle(space.word ?? space.displayName)}</b> {CHAT.startSomething}</p><div className="cmc-chips">{CHAT.prompts.map((t) => <button key={t} type="button" className="ux-btn ux-btn-ghost ux-btn-sm" onClick={() => setHint((h) => ({ text: t, key: h.key + 1 }))}>{t}</button>)}</div></div>
                ) : null}
                <MessageList
                  ref={list} rows={snap.rows} ctx={ctx} me={{ name: viewer.name, avatar: viewer.avatar, handle: viewer.handle }} unreadFromSeq={snap.unreadFromSeq} hasMoreBefore={snap.hasMoreBefore}
                  typing={props.typingNames} onLoadOlder={() => void store.loadOlder()} onAtBottom={(b) => store.setAtBottom(b)} onRetry={(n) => void store.retry(n)} onDiscard={(n) => store.discard(n)} label={`Messages in #${room.name}`}
                  intro={<RulesBanner space={space.displayName} href={space.rulesHref} />}
                />
                <JumpToLatest show={!snap.atBottom} count={snap.newBelow} onJump={() => { list.current?.toBottom(true); store.setAtBottom(true); void store.markRead(); }} />
              </>
            ) : null}
          </div>
        </GifListProvider>
        {menu ? (
          <div className="cmc-menu-pos" style={menu.mode === 'popover' ? { left: menu.x, top: menu.y } : undefined}>
            <MessageMenu
              m={menu.m} mode={menu.mode} open onClose={() => setMenu(null)}
              viewer={{ me: viewer.id, role: viewer.staffRole, canReact: ctx.canReact, editWindowMs: EDIT_WINDOW_MINUTES.chat * 60_000, now: Date.now(), pinned: snap.pins.includes(menu.m.id), pinCount: snap.pins.length }}
              handlers={{
                onReply: () => ctx.onReply(menu.m),
                onReact: (r, on) => ctx.onReact(menu.m, r, on),
                onCopy: () => { void navigator.clipboard?.writeText(menu.m.body ?? '').then(() => toast(CHAT.copied)).catch(() => {}); },
                onEdit: () => { setReplyTo(null); setEditing(menu.m); },
                onDelete: () => setDel(menu.m),
                onReport: hk.onReport ? () => hk.onReport!(reportArgs(menu.m, room.id)) : undefined,
                onMute: () => { const a = menu.m.author; if (a) { void muteFan(a.id, true); setMuted((s) => new Set(s).add(a.id)); } },
                onStaff: hk.onStaffAction ? (action, picks) => hk.onStaffAction!({ action, picks, messageId: menu.m.id, channelId: room.id, authorId: menu.m.author?.id ?? null, authorHandle: menu.m.author?.handle ?? null }) : undefined,
                onPin: (on) => { void pinMessage(menu.m.id, on).then((r) => { if (!r.ok) toast(r.code === 'limit_reached' ? 'Five messages are pinned already.' : r.code === 'aal2_required' ? 'Confirm your second factor to pin.' : CHAT.errors.generic); }); },
                onBlockGif: hk.onBlockGif && menu.m.gif && !('removed' in menu.m.gif) ? () => { const g = menu.m.gif as Exclude<CmMessageView['gif'], null | { removed: true }>; hk.onBlockGif!({ messageId: menu.m.id, channelId: room.id, gif: { p: g.p, id: g.id, alt: g.alt ?? null } }); } : undefined,
              }}
            />
          </div>
        ) : null}
        {kick && kick.kind !== 'lift' && sanctionView ? <KickNote kind={sanctionView} /> : null}
        {kick?.kind === 'lift' ? <LiftedNote kind="mute" /> : null}
        {sanctionView ? (
          <div className="cmc-closed" data-testid="composer-closed">{sanctionView.kind === 'mute' ? <MuteBanner {...bannerProps} /> : <SanctionBanner {...bannerProps} />}</div>
        ) : closed ? (
          <div className="cmc-closed" role="status" data-testid="composer-closed">{closed.icon}<div><b>{closed.title}</b>{closed.note ? <small>{closed.note}</small> : null}</div>{closed.href ? <a href={closed.href}>{closed.hrefLabel}</a> : null}</div>
        ) : (
          <Composer
            store={store} roomName={room.name} spaceId={space.id} spaceName={space.word ?? space.displayName} roomKind={room.kind} channel={snap.channel} tier={viewer.tier} empty={empty}
            waiting={waiting} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} editing={editing} onCancelEdit={() => setEditing(null)} onEdited={onEdited}
            gifs={viewer.gifs ? { on: true, provider: viewer.gifs.provider, locked: viewer.tier === 'new' } : null} onJump={(id) => void jumpTo(id)} focusKey={focusKey}
            prefill={prefill} hint={hint}
            stickerSlot={props.stickerSlot ?? <RoomStickerSlot store={store} replyTo={replyTo?.id ?? null} onSent={() => setReplyTo(null)} phone={phone} />}
          />
        )}
      </section>
      <DetailsPane room={room} space={space} slow={snap.channel?.slow_mode_s ?? 0} pins={snap.pins} messages={messages} mods={mods} notifLabel={props.notifLabel ?? CHAT.mentionsAndReplies} />

      {mod.sheets}
      <RoomSwitcher open={switcher} onClose={() => setSwitcher(false)} space={space} rooms={rooms} currentId={room.id} />
      <Sheet open={pinsOpen} onClose={() => setPinsOpen(false)} title={CHAT.pinnedHeading} width={420}>
        <ul className="cmc-pins">{snap.pins.map((id) => <li key={id}><button type="button" onClick={() => { setPinsOpen(false); void jumpTo(id); }}>{messages.get(id)?.body ?? (messages.get(id)?.kind === 'sticker' ? CHAT.stickerLabel : 'GIF')}</button></li>)}</ul>
      </Sheet>
      <ConfirmSheet
        open={del !== null} title={CHAT.deleteTitle} body={CHAT.deleteBody} confirmLabel={CHAT.deleteConfirm} cancelLabel={CHAT.cancel}
        onCancel={() => setDel(null)} onConfirm={() => { const m = del; setDel(null); if (m) void deleteMessage(m.id).then((ok) => { if (ok) store.applyDelete(m.id); else toast(CHAT.errors.generic); }); }}
      />
      <Sheet open={rx !== null} onClose={() => setRx(null)} title={rx ? `${REACTION_LABEL[rx.reaction]} · ${rx.total}` : ''} width={400}>
        {rx ? (
          <>
            <ReactionTabs m={rx.m} current={rx.reaction} onPick={(r) => { void loadReactors(rx.m.id, r).then((res) => { if (res) setRx({ m: rx.m, reaction: r, users: res.users, total: res.total }); }); }} />
            <ul className="cmc-reactors">{rx.users.map((u) => <li key={u.id}>@{u.handle}</li>)}</ul>
            <p className="cmc-muted-t">{CHAT.reactorsMore}</p>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

function ReactionTabs({ m, current, onPick }: { m: CmMessageView; current: Reaction; onPick: (r: Reaction) => void }): React.ReactElement {
  const rs = (Object.keys(m.reaction_counts) as Reaction[]).filter((r) => (m.reaction_counts[r] ?? 0) > 0);
  return (
    <div role="tablist" className="cmc-rtabs">
      {rs.map((r) => <button key={r} type="button" role="tab" aria-selected={r === current} onClick={() => onPick(r)}><ReactionIcon name={r} size={16} />{REACTION_LABEL[r]} {m.reaction_counts[r]}</button>)}
    </div>
  );
}

export type { Id };
