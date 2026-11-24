// COMMUNITY-1, lane C (CMC). The community pages of the kpop build live here (app/sites/cm-k/community), in a folder no URL reaches: with NET_COMMUNITY off
// the files of app/(site)/community are today's and nothing else answers /community. next.config.ts (beforeFiles, only with NET_COMMUNITY on) rewrites
// /community/** to /sites/cm-k/community/**. A direct /sites/... request is the unknown-URL answer of the build (middleware, routing.ts middlewareStep).
// The shell is the shell of kpopquiz.org: the layout of app/(site) itself, not a copy.
export { default } from '../../(site)/layout';
