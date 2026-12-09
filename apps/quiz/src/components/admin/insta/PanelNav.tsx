'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/admin/insta', label: 'Calendrier' },
  { href: '/admin/insta/file', label: 'File' },
  { href: '/admin/insta/idees', label: 'Idées d\'articles' },
  { href: '/admin/insta/anniversaires', label: 'Anniversaires' },
  { href: '/admin/insta/reglages', label: 'Réglages' },
  { href: '/admin/insta/journal', label: 'Journal' },
] as const;

export function PanelNav(): React.ReactElement {
  const path = usePathname();
  return (
    <nav aria-label="Panneau Instagram" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
      {ITEMS.map((i) => {
        const current = i.href === '/admin/insta' ? path === i.href : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={current ? 'page' : undefined}
            className={`inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-3 text-sm font-semibold ${current ? 'bg-btn text-white' : 'border border-default bg-surface text-primary hover:bg-elevated'}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
