// COUTS-1: the columns the catalog reads of the cards tables. They were read with '*', because some columns came with later files (102, 116,
// 118, 141); '*' also carries what nobody reads (a photo row holds its file address, its review notes, the heads box, its hash). The named
// list is asked first; a database where one of these columns does not exist yet answers 42703, and the read is done again with '*', as before.

export const CATALOG_COLUMNS = 'card_no, num, entity_id, rarity, edition, photo_id, part, small_2x, variant';
export const ENTITY_COLUMNS = 'id, kind, name, group_id, debut_year, sort_key, lock_reasons, end_year, age_lock, active';
export const IMAGE_COLUMNS = 'id, focal_x, focal_y, storage_path, source_path, file_focal_x, file_focal_y, small_2x, parts, file_parts, file_pano';
export const PHOTO_COLUMNS = `${IMAGE_COLUMNS}, slot, source, source_page, author, author_url, licence, licence_url, share_alike, modified, event_date`;

/** True for the answer of a database that does not have one of the named columns. */
export function isMissingColumn(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null | undefined;
  return e?.code === '42703' || /column .* does not exist/i.test(typeof e?.message === 'string' ? e.message : '');
}

/** `read(columns)`, then `read('*')` when a column is missing. Any other failure is thrown as it is. */
export async function withColumns<T>(columns: string, read: (columns: string) => Promise<T>): Promise<T> {
  try {
    return await read(columns);
  } catch (err) {
    if (!isMissingColumn(err)) throw err;
    return read('*');
  }
}
