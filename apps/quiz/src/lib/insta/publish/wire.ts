// INSTA-1: the one wiring module of the publisher. The crons and the panel get everything they depend on from here.
//
// ONE MEDIA PATH (see media.ts): slideRenderer(db) is lane C's compose chained to lane B's renderer (real templates, the fonts of render/fonts.ts).
// It runs at APPROVAL only (app/(site)/admin/insta/logic.ts storeMedia), and its JPEGs are stored with their hash. The publisher never renders:
// it signs URLs of the stored files after checking their hash (store-media.ts).
//
// RIGHTS GATE: allOf(built-in checks of guard.ts, lane B's rights guard over the stored asset, the stored-asset check, the birthday re-check).
import { assertCleanPayload, RenderRefused } from '../render/guards';
import { assertRenderable, renderJpeg } from '../render/render';
import { compose, ComposeRefused } from '../compose';
import { judge, photoFromAsset } from '../compose/photo';
import { frameToStory } from '../compose/story-frame';

import { builtInRightsGate, allOf } from './guard';

import type { ImageCredit } from '../contract';
import type { InstaAssetRow, InstaPostRow } from '../rows';
import type { PhotoInput } from '../render/types';
import { TEMPLATE_SIZE } from '../render/types';
import type { Db } from '../store';
import type { MediaHost, RightsGate, SlideRenderer } from './media';

export const MEDIA_BUCKET = 'insta-media';
export const SIGNED_URL_SECONDS = 2 * 3600;

function credits(post: Pick<InstaPostRow, 'payload'>): ImageCredit[] {
  const p = post.payload as unknown as Record<string, unknown>;
  return ['image', 'photo'].map((k) => p[k]).filter((v): v is ImageCredit => !!v && typeof v === 'object');
}

async function assetOf(db: Db, id: number): Promise<InstaAssetRow | null> {
  const { data, error } = await db.from('insta_assets').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error('insta asset read failed');
  return (data as InstaAssetRow | null) ?? null;
}

/** The photo of the image slot, through lane B's guard (photoFromAsset judges the asset), or null when the card has none. */
async function photoOf(db: Db, post: Pick<InstaPostRow, 'payload'>): Promise<PhotoInput | null> {
  const c = credits(post)[0];
  if (!c) return null;
  const asset = await assetOf(db, c.assetId);
  if (!asset) throw new ComposeRefused('rights', 'the image of the card does not exist any more');
  const { data, error } = await db.storage.from(MEDIA_BUCKET).download(asset.file_path);
  if (error || !data) throw new ComposeRefused('rights', 'the image file is not in the bucket');
  return photoFromAsset(asset, new Uint8Array(await data.arrayBuffer()));
}

/** The real renderer: a post row to one JPEG per slide (kit mode, the photo through the rights guard). Throws ComposeRefused or RenderRefused. */
export function slideRenderer(db: Db): SlideRenderer {
  return {
    async jpegs(post): Promise<Buffer[]> {
      const photo = await photoOf(db, post);
      const { slides } = compose(post, { mode: 'kit', photo });
      for (const s of slides) assertRenderable(s.spec);
      const out: Buffer[] = [];
      for (const s of slides) {
        const jpeg = await renderJpeg(s.spec);
        // A feed-size card posted as a Story (the daily birthday) is framed on a 1080x1920 canvas, never redrawn.
        out.push(post.format === 'story' && TEMPLATE_SIZE[s.spec.template].height < 1920 ? await frameToStory(jpeg) : jpeg);
      }
      return out;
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
    async get(path) {
      const { data, error } = await db.storage.from(MEDIA_BUCKET).download(path);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
    async signedUrl(path) {
      const { data, error } = await db.storage.from(MEDIA_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
      if (error || !data?.signedUrl) throw new Error(`insta media url: ${error?.message ?? 'no url'}`);
      return data.signedUrl;
    },
  };
}

/**
 * Lane B's guards over the stored row: no birth field and no answer of the day anywhere in the payload (render/guards.ts), and every image
 * judged again by rights/rights.ts through its stored asset (a Commons licence on the list with an author, an owner attestation, never a
 * creator cover, a group mark or a roster file, and never text of ours on a CC BY-SA photo). Fail closed.
 */
export function laneBGate(db: Db): RightsGate {
  return {
    async check(post) {
      try {
        assertCleanPayload(post.payload);
      } catch (e) {
        if (e instanceof RenderRefused) return { ok: false, reason: e.code };
        throw e;
      }
      for (const c of credits(post)) {
        let asset: InstaAssetRow | null;
        try {
          asset = await assetOf(db, c.assetId);
        } catch {
          return { ok: false, reason: 'asset_read_failed' };
        }
        if (!asset) return { ok: false, reason: 'asset_not_verified' };
        try {
          judge(asset);
        } catch (e) {
          if (e instanceof ComposeRefused) return { ok: false, reason: `lane_b_${e.code}` };
          throw e;
        }
      }
      return { ok: true };
    },
  };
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
  return allOf(builtInRightsGate, storedAssetGate(db), laneBGate(db), birthdayGate(db, now));
}
