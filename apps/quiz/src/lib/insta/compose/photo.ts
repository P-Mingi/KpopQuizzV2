// INSTA-1 lane C: an insta_assets row and its file become the photo of an image slot, only through lane B's rights guard.
// Nothing here reads a file or the network: the caller passes the bytes it downloaded from the private bucket.
import sharp from 'sharp';

import { checkImageRights, RightsRefused } from '../rights/rights';

import { ComposeRefused } from './errors';

import type { ImageCredit } from '../contract';
import type { InstaAssetRow } from '../rows';
import type { PhotoInput } from '../render/types';

const COMMONS_LICENCE = { cc0: 'CC0', public_domain: 'PD', cc_by: 'CC BY 4.0', cc_by_sa: 'CC BY-SA 4.0' } as const;
const SHORT = { cc0: 'CC0', public_domain: 'public domain', cc_by: 'CC BY', cc_by_sa: 'CC BY-SA', owner: '' } as const;

/** The credit line printed on the card and in the caption. Version-free on purpose: the asset row has no licence version. */
export function creditLineOf(asset: Pick<InstaAssetRow, 'kind' | 'author' | 'licence'>): string {
  const author = (asset.author ?? '').trim();
  if (asset.kind === 'owner_upload' || asset.licence === 'owner') return `Photo: ${author}`;
  const lic = SHORT[asset.licence ?? 'cc_by'];
  return author ? `Photo: ${author}, ${lic}, via Wikimedia Commons` : `Photo: Wikimedia Commons (${lic})`;
}

/** The ImageCredit stored in a payload for this asset. Throws when the asset is not one the guard accepts. */
export function imageCreditOf(asset: InstaAssetRow): ImageCredit {
  judge(asset);
  return {
    assetId: asset.id,
    kind: asset.kind,
    author: (asset.author ?? '').trim(),
    licence: asset.licence ?? 'owner',
    sourceUrl: asset.source_url,
    creditLine: creditLineOf(asset),
  };
}

export function judge(asset: InstaAssetRow): void {
  if (!asset.verified) throw new ComposeRefused('asset_unverified', 'the "verified" box of this image is not ticked');
  if (!asset.subject_adult) throw new ComposeRefused('rights', 'the "adult subject, no identifiable child" box is not ticked');
  if (asset.licence === null) throw new ComposeRefused('rights', 'no licence');
  try {
    const verdict =
      asset.kind === 'commons'
        ? checkImageRights({
            source: 'commons',
            ref: asset.commons_title ?? asset.file_path,
            licence: asset.licence === 'owner' ? 'unknown' : COMMONS_LICENCE[asset.licence],
            author: asset.author,
            fileTitle: asset.commons_title,
            verified: asset.verified && asset.source_url !== null,
          })
        : checkImageRights({ source: 'owner', ref: asset.file_path, attestedOwn: asset.kind === 'owner_upload' && asset.licence === 'owner', noMinor: asset.subject_adult, credit: asset.author });
    if (!verdict.overlayTextAllowed) throw new ComposeRefused('overlay_not_allowed', 'a CC BY-SA photo never carries text of ours');
    if (asset.kind === 'owner_upload' && (asset.author ?? '').trim() === '') throw new ComposeRefused('rights', 'the owner photo needs an author line');
  } catch (e) {
    if (e instanceof RightsRefused) throw new ComposeRefused('rights', `${e.code}: ${e.message}`);
    throw e;
  }
}

/** The photo of the slot as a data URI (resized, metadata dropped), after the guard. */
export async function photoFromAsset(asset: InstaAssetRow, bytes: Uint8Array): Promise<PhotoInput> {
  judge(asset);
  const jpeg = await sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000 }).rotate().resize({ width: 1080, height: 1080, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
  return { dataUri: `data:image/jpeg;base64,${jpeg.toString('base64')}`, credit: creditLineOf(asset) };
}
