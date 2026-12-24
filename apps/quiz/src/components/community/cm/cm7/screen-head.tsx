// CM-7: the head of a space screen (prototype `.shd`): a back arrow on small screens, the 36 px tile, the title and one line under it, the rules button.
// The site header above it is the KpopQuiz header (UxPage); the crumbs of the space page stay where they are.

import Link from 'next/link';

import { Ic } from './icons';

import type { Cm7IconName } from './icons';

export function ScreenHead({ title, sub, icon, tone }: { title: string; sub: string; icon: Cm7IconName; tone?: 'k' | 'g' | 'y' | undefined }): React.ReactElement {
  return (
    <div className="cm7-shd">
      <Link className="cm7-ib cm7-back" href="/community" aria-label="Back to spaces"><Ic name="back" /></Link>
      <span className={`cms-ic ${tone ?? ''}`.trim()} style={{ width: 36, height: 36 }} aria-hidden="true"><Ic name={icon} size="s" /></span>
      <div className="nm"><b>{title}</b><small>{sub}</small></div>
      <Link className="cm7-ib" href="/community/rules" aria-label="Space rules"><Ic name="info" /></Link>
    </div>
  );
}
