// COMMUNITY-1 flags (plan 11.11 and 17.15; docs/o1/contracts/flags-env.md, rows NET_COMMUNITY to NET_COMMUNITY_GIF_PROVIDER).
// Lane A (CMA) owns this file. Every flag is off by default on every site and is set per Vercel project (kpopquiz, otakuquiz,
// fandomverse): the "per site" switch is the project, the build reads its own environment. Both UX flags
// (NEXT_PUBLIC_UX_V1, NEXT_PUBLIC_UX_V12) stay required on a non-kpop build and are checked elsewhere (next.config.ts).
//
//   NET_COMMUNITY               server  pages, /api/community/* routes and crons act. Off: kpop and anime /community render today's
//                                       page, the hub /community is a 404, every new route answers 404 (/api/community/fans unchanged),
//                                       crons answer `disabled`.
//   NEXT_PUBLIC_NET_COMMUNITY   public  the twin: nav mention dot, entry points, client islands (inlined at build).
//   NET_COMMUNITY_CHAT          server  chat rooms, Realtime topics, chat routes (needs NET_COMMUNITY).
//   NET_COMMUNITY_EMAIL         server  the weekly digest only (needs NET_COMMUNITY). The safety mails (staff alerts, DSA art. 16 and 17)
//                                       go out with NET_COMMUNITY alone (CM-1b MOD1, safetyMailOn).
//   NET_COMMUNITY_INDEXING      server  eligible featured posts are index, follow, in the sitemap (needs NET_COMMUNITY).
//   NET_COMMUNITY_GIFS          server  the GIF button, picker, three GIF routes and GIF writes (needs NET_COMMUNITY and a provider).
//   NET_COMMUNITY_GIF_PROVIDER  server  `klipy` or `fixture`; unset or anything else: GIFs act as off.
//   NET_COMMUNITY_LEGAL         server  the community legal drafts (terms, privacy, hub legal pages) replace today's texts (needs NET_COMMUNITY). The
//                                       owner sets it only after counsel has validated the drafts (CM-1b CMB5). NET_COMMUNITY alone keeps today's texts.
//
// Public flags are read with the full `process.env.NAME` so Next inlines them in client code.

import { flagOn } from '@/lib/site/registry';

import type { GifProvider } from './types';

interface Env {
  readonly NET_COMMUNITY?: string | undefined;
  readonly NET_COMMUNITY_LEGAL?: string | undefined;
  readonly NEXT_PUBLIC_NET_COMMUNITY?: string | undefined;
  readonly NET_COMMUNITY_CHAT?: string | undefined;
  readonly NET_COMMUNITY_EMAIL?: string | undefined;
  readonly NET_COMMUNITY_INDEXING?: string | undefined;
  readonly NET_COMMUNITY_GIFS?: string | undefined;
  readonly NET_COMMUNITY_GIF_PROVIDER?: string | undefined;
  /** Not a feature flag: the guards of the `fixture` provider (security review F8). */
  readonly VERCEL_ENV?: string | undefined;
  readonly NODE_ENV?: string | undefined;
  readonly NET_COMMUNITY_ALLOW_FIXTURE?: string | undefined;
}

/** The pieces a test replaces. Defaults read the build's site and `process.env` (written out in full so Next inlines the public flag). */
export interface CommunityFlagCtx {
  readonly env?: Env;
}

function envOf(ctx: CommunityFlagCtx | undefined): Env {
  return (
    ctx?.env ?? {
      NET_COMMUNITY: process.env.NET_COMMUNITY,
      NEXT_PUBLIC_NET_COMMUNITY: process.env.NEXT_PUBLIC_NET_COMMUNITY,
      NET_COMMUNITY_CHAT: process.env.NET_COMMUNITY_CHAT,
      NET_COMMUNITY_EMAIL: process.env.NET_COMMUNITY_EMAIL,
      NET_COMMUNITY_INDEXING: process.env.NET_COMMUNITY_INDEXING,
      NET_COMMUNITY_GIFS: process.env.NET_COMMUNITY_GIFS,
      NET_COMMUNITY_GIF_PROVIDER: process.env.NET_COMMUNITY_GIF_PROVIDER,
      NET_COMMUNITY_LEGAL: process.env.NET_COMMUNITY_LEGAL,
      VERCEL_ENV: process.env.VERCEL_ENV,
      NODE_ENV: process.env.NODE_ENV,
      NET_COMMUNITY_ALLOW_FIXTURE: process.env.NET_COMMUNITY_ALLOW_FIXTURE,
    }
  );
}

/** The guard of every new community page, `/api/community/*` route and cron: NET_COMMUNITY on. */
export function communityOn(ctx?: CommunityFlagCtx): boolean {
  return flagOn(envOf(ctx).NET_COMMUNITY);
}

/**
 * The community legal drafts (terms, privacy, hub legal pages, lib/community/legal) replace today's texts only when this is on: NET_COMMUNITY and the
 * dedicated NET_COMMUNITY_LEGAL, set by the owner after counsel (CM-1b CMB5). NET_COMMUNITY alone keeps the texts of today.
 */
// kq-security L3 (24/12): the drafts promise non personalised ads to a known minor, which the side rail keeps only with the public twin on
// (lib/ads/quiz-side-minor.ts). So the drafts also need NEXT_PUBLIC_NET_COMMUNITY: a server flag alone never publishes a promise the page cannot keep.
export function legalDraftsOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx) && communityPublicOn(ctx) && flagOn(envOf(ctx).NET_COMMUNITY_LEGAL);
}

/** The public twin: client islands, the nav mention dot, the entry points. Inlined at build, so it needs a redeploy. */
export function communityPublicOn(ctx?: CommunityFlagCtx): boolean {
  return flagOn(envOf(ctx).NEXT_PUBLIC_NET_COMMUNITY);
}

/** Live chat: rooms, Realtime topics, the send routes. Needs NET_COMMUNITY. */
export function chatOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx) && flagOn(envOf(ctx).NET_COMMUNITY_CHAT);
}

/** The weekly digest, and only it (CM-1b MOD1). Needs NET_COMMUNITY. */
export function emailOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx) && flagOn(envOf(ctx).NET_COMMUNITY_EMAIL);
}

/**
 * The safety mails (CM-1b MOD1, audit of 2026-12-13): the staff alerts (P0, escalation, raid guard, lockdown), the statement of reasons
 * of a heavy case (DSA art. 17) and the acknowledgement and decision of a public notice (DSA art. 16). On as soon as NET_COMMUNITY is
 * on, apart from the digest: a P0 never waits for NET_COMMUNITY_EMAIL.
 */
export function safetyMailOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx);
}

/** Eligible featured posts are index, follow and in the sitemap. Needs NET_COMMUNITY. */
export function indexingOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx) && flagOn(envOf(ctx).NET_COMMUNITY_INDEXING);
}

/** The configured GIF adapter: `klipy`, `fixture` (refused on VERCEL_ENV production, and in a NODE_ENV production build without NET_COMMUNITY_ALLOW_FIXTURE), or null (unset or any other value: GIFs act as off). */
export function gifProvider(ctx?: CommunityFlagCtx): GifProvider | null {
  const e = envOf(ctx);
  const v = e.NET_COMMUNITY_GIF_PROVIDER?.trim();
  if (v === 'klipy') return v;
  // The fixture provider serves made-up media: never on a production deployment, and never in a production build unless a test switch says so.
  if (v === 'fixture' && e.VERCEL_ENV !== 'production' && (e.NODE_ENV !== 'production' || flagOn(e.NET_COMMUNITY_ALLOW_FIXTURE))) return v;
  return null;
}

/** GIFs: the button, the picker, the three routes and GIF writes. Needs NET_COMMUNITY, NET_COMMUNITY_GIFS and a valid provider. */
export function gifsOn(ctx?: CommunityFlagCtx): boolean {
  return communityOn(ctx) && flagOn(envOf(ctx).NET_COMMUNITY_GIFS) && gifProvider(ctx) !== null;
}
