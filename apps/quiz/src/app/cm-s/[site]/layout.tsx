// COMMUNITY-1, lane C (CMC). The community pages of the anime and hub builds live here (app/cm-s/[site]/community), in a folder no URL reaches:
// with NET_COMMUNITY off the files of app/sites/[site] are today's. next.config.ts (beforeFiles, only with NET_COMMUNITY on) rewrites /community/** to
// /cm-s/<site>/community/**; a direct /cm-s/... request is the unknown-URL answer of the build (middleware.ts). The shell is the layout of
// app/sites/[site] itself, not a copy. (`dynamicParams` is a segment config: Next wants the literal here, the same value as that layout.)
export const dynamicParams = false;
export { default, generateStaticParams, metadata } from '../../sites/[site]/layout';
