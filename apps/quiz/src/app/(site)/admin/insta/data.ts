// INSTA-1 lane C: what the pages read, in one place. Server only. Everything goes through lane A's store; the closed birthday table is read here and only here.
import { aiDraftsOn, aiMonthlyCap, dryRun, instaHandle, instaMode } from '@/lib/insta/flags';
import { composeMessage, ComposeRefused } from '@/lib/insta/compose';
import { photoFromAsset } from '@/lib/insta/compose/photo';
import { aiSpendThisMonth, getSettings, instaLive, listAssets } from '@/lib/insta/store';
import { tokenStatus } from '@/components/admin/insta/week';

import type { PhotoInput } from '@/lib/insta/render/types';
import type { InstaAssetRow, InstaPostRow, InstaSettingsRow } from '@/lib/insta/rows';
import type { Db } from '@/lib/insta/store';
import type { TokenStatus } from '@/components/admin/insta/week';

export const BUCKET = 'insta-media';

export interface Shell {
  readonly live: boolean;
  readonly problem: string | null;
  readonly settings: InstaSettingsRow | null;
  readonly mode: 'kit' | 'api';
  readonly dry: boolean;
  readonly paused: boolean;
  readonly token: TokenStatus;
  readonly aiOn: boolean;
  readonly aiSpend: number;
  readonly aiCap: number;
  readonly handle: string | null;
  readonly quota: { used: number; total: number } | null;
  readonly followers: number | null;
  readonly now: Date;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export async function loadShell(db: Db, now = new Date()): Promise<Shell> {
  const base = { mode: instaMode(), aiOn: aiDraftsOn(), aiCap: aiMonthlyCap(), handle: instaHandle(), now };
  try {
    if (!(await instaLive(db))) {
      return { ...base, live: false, problem: 'Les tables Instagram ne sont pas encore créées (SQL 001 non appliqué) ou la base ne répond pas.', settings: null, dry: true, paused: true, token: tokenStatus(null, null, now), aiSpend: 0, quota: null, followers: null };
    }
    const settings = await getSettings(db);
    const aiSpend = await aiSpendThisMonth(db, now);
    const used = num(settings.quota.used) ?? num(settings.quota.quota_usage);
    const total = num(settings.quota.total) ?? num(settings.quota.config_quota_total);
    return {
      ...base, live: true, problem: null, settings, dry: dryRun(settings.dry_run), paused: settings.paused, token: tokenStatus(settings.token_set_on, settings.token_ok, now), aiSpend,
      quota: used !== null && total !== null ? { used, total } : null, followers: num(settings.account.followers_count),
    };
  } catch {
    return { ...base, live: false, problem: 'La base Instagram ne répond pas.', settings: null, dry: true, paused: true, token: tokenStatus(null, null, now), aiSpend: 0, quota: null, followers: null };
  }
}

/** The asset an article, explainer or birthday post points at (payload.image or payload.photo), or null. */
export function assetIdOf(post: Pick<InstaPostRow, 'payload'>): number | null {
  const p = post.payload as { image?: { assetId?: number } | null; photo?: { assetId?: number } | null };
  return p.image?.assetId ?? p.photo?.assetId ?? null;
}

export async function downloadAsset(db: Db, asset: InstaAssetRow): Promise<Uint8Array | null> {
  const { data, error } = await db.storage.from(BUCKET).download(asset.file_path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export interface PhotoResult { readonly photo: PhotoInput | null; readonly problem: string | null; readonly asset: InstaAssetRow | null }

/** The photo of the image slot of a post, through lane B's rights guard. A refusal comes back as a sentence, never as a thrown error. */
export async function loadPhoto(db: Db, post: Pick<InstaPostRow, 'payload'>): Promise<PhotoResult> {
  const id = assetIdOf(post);
  if (id === null) return { photo: null, problem: null, asset: null };
  const asset = (await listAssets(db)).find((a) => a.id === id) ?? null;
  if (!asset) return { photo: null, problem: 'L\'image choisie n\'existe plus.', asset: null };
  const bytes = await downloadAsset(db, asset);
  if (!bytes) return { photo: null, problem: 'Le fichier de l\'image est introuvable dans le stockage.', asset };
  try {
    return { photo: await photoFromAsset(asset, bytes), problem: null, asset };
  } catch (e) {
    return { photo: null, problem: e instanceof ComposeRefused ? composeMessage(e) : 'Image refusée.', asset };
  }
}
