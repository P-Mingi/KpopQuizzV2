// COMMUNITY-1 lane B: the drawn icons of the chat (plan D-17): Love, Haha, Shook, Crying, Fire, Cheer in one family, tinted by the
// site accent (currentColor), never an emoji. Cheer is a generic glow stick of our own drawing. Plus the small interface glyphs.
// 24 px grid, 1.75 stroke, round caps, no fill but the details.

import type { Reaction } from '@/lib/community/types';

const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false } as const;
type P = { size?: number | undefined; className?: string | undefined };
const mk = (children: React.ReactNode) => function Glyph({ size = 18, className }: P): React.ReactElement { return <svg {...base} width={size} height={size} className={className}>{children}</svg>; };

export const REACTION_LABEL: Record<Reaction, string> = { love: 'Love', haha: 'Haha', shook: 'Shook', crying: 'Crying', fire: 'Fire', cheer: 'Cheer' };

const Love = /* @__PURE__ */ mk(<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />);
const Haha = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M8 10.2l2 .9M16 10.2l-2 .9" /><path d="M7.5 13.5h9a4.5 4.5 0 0 1-9 0z" /></>);
const Shook = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" /><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" /><ellipse cx="12" cy="15.5" rx="2" ry="2.6" /></>);
const Crying = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M8 10l2 .6M16 10l-2 .6" /><path d="M9 16.2c1.8-1.4 4.2-1.4 6 0" /><path d="M8.5 12.5v4M15.5 12.5v4" /></>);
const Fire = /* @__PURE__ */ mk(<path d="M12 3c.6 3 4.5 4.8 4.5 9.2A4.5 4.5 0 0 1 12 17a4.5 4.5 0 0 1-4.5-4.8c0-1.8.9-3 1.9-3.9.2 1.4.8 2.2 1.6 2.6C10.6 8.4 11 5.6 12 3z" />);
const Cheer = /* @__PURE__ */ mk(<><path d="M9 4.5l10.5 10.5" strokeWidth={2.6} /><path d="M7.5 8.5l8 8" opacity=".5" /><path d="M5.5 18.5L9 15" /><path d="M4 20l1.5-1.5" /></>);

const MAP: Record<Reaction, (p: P) => React.ReactElement> = { love: Love, haha: Haha, shook: Shook, crying: Crying, fire: Fire, cheer: Cheer };
export function ReactionIcon({ name, size, className }: { name: Reaction } & P): React.ReactElement { const G = MAP[name]; return <G size={size} className={className} />; }

export const IcReply = /* @__PURE__ */ mk(<><path d="M9 7L4 12l5 5" /><path d="M4 12h9a7 7 0 0 1 7 7" /></>);
export const IcSmile = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M8.5 14.2a4.5 4.5 0 0 0 7 0" /><path d="M9 9.8h.01M15 9.8h.01" strokeWidth={2.4} /></>);
export const IcMore = /* @__PURE__ */ mk(<><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} /></>);
export const IcCopy = /* @__PURE__ */ mk(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></>);
export const IcEdit = /* @__PURE__ */ mk(<><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></>);
export const IcTrash = /* @__PURE__ */ mk(<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>);
export const IcFlag = /* @__PURE__ */ mk(<><path d="M5 21V4" /><path d="M5 5h12l-2 4 2 4H5" /></>);
export const IcMute = /* @__PURE__ */ mk(<><path d="M11 5L6 9H3v6h3l5 4V5z" /><path d="M16 9l5 6M21 9l-5 6" /></>);
export const IcShield = /* @__PURE__ */ mk(<><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" /></>);
export const IcHide = /* @__PURE__ */ mk(<><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /><path d="M4 4l16 16" /></>);
export const IcWarn = /* @__PURE__ */ mk(<><path d="M12 4l9 16H3L12 4z" /><path d="M12 10v4M12 17h.01" /></>);
export const IcBan = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M6 6l12 12" /></>);
export const IcPin = /* @__PURE__ */ mk(<><path d="M9 4h6l-1 6 3 3H7l3-3-1-6z" /><path d="M12 13v7" /></>);
export const IcSend = /* @__PURE__ */ mk(<><path d="M4 12l16-8-6 16-3-7-7-1z" /></>);
export const IcLink = /* @__PURE__ */ mk(<><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></>);
export const IcClock = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const IcSprout = /* @__PURE__ */ mk(<><path d="M12 21v-8" /><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z" /><path d="M12 15c0-3-2-5-6-5 0 3 2 5 6 5z" /></>);
export const IcOffline = /* @__PURE__ */ mk(<><path d="M3 9a14 14 0 0 1 18 0M6 12.5a9 9 0 0 1 12 0M9.5 16a4 4 0 0 1 5 0" /><path d="M12 19.5h.01" strokeWidth={3} /><path d="M4 4l16 16" /></>);
export const IcMsg = /* @__PURE__ */ mk(<><path d="M4 5h16v11H9l-5 4V5z" /></>);
export const IcUser = /* @__PURE__ */ mk(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>);
export const IcClose = /* @__PURE__ */ mk(<><path d="M6 6l12 12M18 6L6 18" /></>);
export const IcDown = /* @__PURE__ */ mk(<><path d="M6 9l6 6 6-6" /></>);
export const IcLock = /* @__PURE__ */ mk(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const IcGif = /* @__PURE__ */ mk(<><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M9 10.5H7.5a1.5 1.5 0 0 0 0 3H9v-1.2H8M12 10v4M15.5 10H14v4M14 12h1.5" /></>);
export const IcPlay = /* @__PURE__ */ mk(<><path d="M8 5l11 7-11 7V5z" fill="currentColor" /></>);
export const IcPause = /* @__PURE__ */ mk(<><path d="M8 5v14M16 5v14" strokeWidth={3} /></>);
export const IcAlert = /* @__PURE__ */ mk(<><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5h.01" /></>);
export const IcFilm = /* @__PURE__ */ mk(<><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 5v14M16 5v14M4 10h4M4 14h4M16 10h4M16 14h4" /></>);
export const IcSearch = /* @__PURE__ */ mk(<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>);
export const IcCheck = /* @__PURE__ */ mk(<><path d="M5 12.5l4.5 4.5L19 7.5" /></>);
