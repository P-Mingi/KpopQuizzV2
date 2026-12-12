// SEO-2 A7-06: the Search Console numbers behind rule (b) of the fan quiz floor (lib/seo/ugc-quality-floor.ts). Written from the owner's Performance export
// (Pages, 3 months, https://kpopquiz.org/q/{slug}), never by hand: src/lib/seo/ugc-floor-list.cli.ts --write-data prints this file's body from the export.
// No export is loaded yet (the agents cannot read Search Console), so rule (b) is dormant and only rule (a), the question count, can apply.

/** The date of the loaded export (YYYY-MM-DD), or null while none is loaded. */
export const UGC_SEARCH_EXPORT: string | null = null;

/** slug -> [clicks, impressions] over the export's 90 days, for the /q/ pages that have any impression. A quiz absent from a loaded export has none. */
export const UGC_SEARCH_90D: Readonly<Record<string, readonly [number, number]>> = {};
