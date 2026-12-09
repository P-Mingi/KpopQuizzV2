// INSTA-1 lane D: the one small wiring module of the publisher. The crons get everything they depend on from here, so ORCH changes ONE line at integration.
//
// RENDERER: lane B's module (lib/insta/render/) is not on this branch. Until ORCH merges B, `slideRenderer()` returns a renderer that throws
// RendererNotWired; the publisher counts that as a failed attempt, raises the alert `renderer_not_wired` and publishes nothing. At integration ORCH
// replaces the body of slideRenderer() with lane B's `renderJpeg`, composing the slides of a post with lane C's payload-to-slides composer, for example
//   return { jpegs: async (post) => Promise.all(composeSlides(post).map((spec) => renderJpeg(spec))) };
//
// RIGHTS GATE: the built-in checks of guard.ts, then the stored-asset check and the birthday re-check below. Lane B's own guard (rights/) is chained
// with allOf(...) at integration: `allOf(builtInRightsGate, laneBGate, storedAssetGate(db), birthdayGate(db))`.
import { builtInRightsGate, allOf } from './guard';
import { RendererNotWired } from './media';

import type { ImageCredit } from '../contract';
import type { InstaPostRow } from '../rows';
import type { Db } from '../store';
import type { MediaHost, RightsGate, SlideRenderer } from './media';

export const MEDIA_BUCKET = 'insta-media';
export const SIGNED_URL_SECONDS = 2 * 3600;

/** The placeholder: throws until lane B is merged. */
export function slideRenderer(): SlideRenderer {
  return {
    async jpegs(): Promise<Buffer[]> {
      throw new RendererNotWired();
    },
  };
}

/** The private bucket of 001-insta-core.sql, with signed URLs (I3 4.4). */
export function mediaHost(db: Db): MediaHost {
  return {
    async put(path, jpeg) {
      const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: true });
      if (error) throw new Error(`insta media put: ${error.message}`);
    },
    async signedUrl(path) {
      const { data, error } = await db.storage.from(MEDIA_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
      if (error || !data?.signedUrl) throw new Error(`insta media url: ${error?.message ?? 'no url'}`);
      return data.signedUrl;
    },
  };
}

function credits(post: InstaPostRow): ImageCredit[] {
  const p = post.payload as unknown as Record<string, unknown>;
  return ['image', 'photo'].map((k) => p[k]).filter((v): v is ImageCredit => !!v && typeof v === 'object');
}

/** Every image of a card must be an asset the owner ticked as verified, adult subject for Commons, with the same author and licence. */
export function storedAssetGate(db: Db): RightsGate {
  return {
    async check(post) {
      for (const c of credits(post)) {
        const { data, error } = await db.from('insta_assets').select('*').eq('id', c.assetId).maybeSingle();
        if (error) return { ok: false, reason: 'asset_read_failed' };
        const a = data as { verified: boolean; kind: string; subject_adult: boolean; author: string | null; licence: string | null } | null;
        if (!a || a.verified !== true) return { ok: false, reason: 'asset_not_verified' };
        if (a.kind === 'commons' && a.subject_adult !== true) return { ok: false, reason: 'asset_subject_not_adult' };
        if (a.author !== c.author || a.licence !== c.licence || a.kind !== c.kind) return { ok: false, reason: 'asset_mismatch' };
      }
      return { ok: true };
    },
  };
}

/** A birthday post goes out only if the idol is still in the usable list (adult, alive, no flag) in the window of its day. Fail closed. */
export function birthdayGate(db: Db, now: () => Date): RightsGate {
  return {
    async check(post) {
      if (post.post_type !== 'birthday') return { ok: true };
      const p = post.payload as unknown as { idolId: number; month: number; day: number };
      const from = new Date(now().getTime() - 86_400_000).toISOString().slice(0, 10);
      const { data, error } = await db.rpc('idol_birthdays_upcoming', { p_from: from, p_days: 3 });
      if (error) return { ok: false, reason: 'birthday_check_failed' };
      const ok = (Array.isArray(data) ? data : []).some((r: { idol_id: number; month: number; day: number }) => r.idol_id === p.idolId && r.month === p.month && r.day === p.day);
      return ok ? { ok: true } : { ok: false, reason: 'birthday_not_usable' };
    },
  };
}

export function rightsGate(db: Db, now: () => Date = () => new Date()): RightsGate {
  return allOf(builtInRightsGate, storedAssetGate(db), birthdayGate(db, now));
}
