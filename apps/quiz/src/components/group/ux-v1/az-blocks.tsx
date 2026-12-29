import { IntentLink } from '@/components/ux-v1/intent-link';

import { quizzesLabel } from '@/lib/ux-v1/p3/model';

import { GroupAvatar } from './group-avatar';

import type { IndexGroup, LetterBlock } from '@/lib/ux-v1/p3/model';

/**
 * The A to Z of the groups directory (owner, 2026-10-31, CR-015): the bar of letters, then per letter the cards with a square
 * image and the number of quizzes (styles/kpop/groups-az.css). Every hub is a real link in the served HTML; groups without a quiz
 * are muted ("No quiz yet"). Hooks-free: GroupsBrowser (every site) and GroupsFinder (kpopquiz.org, UX-1 T5) share it.
 */
export function AzBlocks({ blocks }: { blocks: LetterBlock<IndexGroup>[] }): React.ReactElement {
  return (
    <>
      <nav className="kpop-az-jump" aria-label="Jump to letter">
        {blocks.map((b) => <a key={b.key} href={`#${b.id}`}>{b.key}</a>)}
      </nav>
      {blocks.map((b) => (
        <div key={b.key} className="p3-azl">
          {/* Same anchor ids as the live directory (#letter-A ... #letter-other),
              each letter a self-link so every existing jump target still resolves. */}
          <h3 id={b.id}><a href={`#${b.id}`}>{b.key}</a></h3>
          <ul>
            {b.groups.map((g) => (
              <li key={g.slug}>
                <IntentLink href={`/${g.slug}-quiz`} className={g.quizzes > 0 ? 'p3-azr' : 'p3-azr is-zero'}>
                  <GroupAvatar name={g.name} photo={g.photo} size={44} />
                  <span className="kpop-az-text">
                    <span className="p3-azr-n">{g.name}</span>
                    <small className="ux-num">{g.quizzes > 0 ? quizzesLabel(g.quizzes) : 'No quiz yet'}</small>
                  </span>
                </IntentLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
