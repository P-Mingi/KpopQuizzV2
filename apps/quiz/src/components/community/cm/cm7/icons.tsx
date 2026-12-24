// CM-7: the few line icons of the News, Announcements, Today's board and Request a space screens (the prototype's own paths, 24 grid, stroke 1.75).

const PATHS = {
  news: <><rect x="4" y="5" width="13" height="14" rx="2" /><path d="M17 9h2.5v8.5A1.5 1.5 0 0 1 18 19h-1M7.5 9h6M7.5 12.5h6M7.5 16h4" /></>,
  mega: <><path d="M4 10v4h3l7 4.5v-13L7 10z" /><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" /></>,
  board: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6h2.5a2.5 2.5 0 0 1-2.6 3.4M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5" /></>,
  dance: <><circle cx="13" cy="4.5" r="1.8" /><path d="M9 9.5 12 8l3 2.5 3 .5M12 8l-1 5.5 3.5 2.5-1 4.5M11 13.5 8 15.5l-2.5 4" /></>,
  req: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></>,
  link: <><path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1" /><path d="M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" /></>,
  flag: <path d="M6 21V4.5M6 4.5h10l-1.8 3.75L16 12H6" />,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  sparkle: <path d="M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2" />,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  reply: <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-6l-4.5 3.5V16H7a2.5 2.5 0 0 1-2.5-2.5z" />,
  share: <><path d="M12 15V4M8 7.5 12 4l4 3.5" /><path d="M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12" /></>,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  shield: <><path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z" /><path d="m9 12 2 2 4-4" /></>,
} as const;

export type Cm7IconName = keyof typeof PATHS;

export function Ic({ name, size }: { name: Cm7IconName; size?: 's' | 'xs' | undefined }): React.ReactElement {
  return <svg className={size ? `i ${size}` : 'i'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{PATHS[name]}</svg>;
}
