// COMMUNITY-1, lane D. The tabs of the staff page, in a plain module: the server page needs `isModTab`, and `mod-space.tsx` is a client file.

export const MOD_TABS = [
  { id: 'queue', label: 'Queue' },
  { id: 'members', label: 'Members' },
  { id: 'log', label: 'Log' },
  { id: 'settings', label: 'Settings' },
  { id: 'stats', label: 'Stats' },
  { id: 'events', label: 'Events' },
] as const;
export type ModTab = (typeof MOD_TABS)[number]['id'];
export const isModTab = (s: string | undefined): s is ModTab => MOD_TABS.some((t) => t.id === s);
