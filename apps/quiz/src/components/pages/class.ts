// The class names of the filled pages: a site sheet styles its own block classes only (docs/o1/contracts/tokens.md 3.3, rule 6),
// so each site has its own: <site>-filled-<name> (styles/sites/<site>/filled.css).
import { SITE_ID } from '@/lib/site/registry';

/** The filled pages exist on the hub and on OtakuQuiz only. */
export const pr = (name: string): string => `${SITE_ID === 'hub' ? 'hub' : 'anime'}-filled-${name}`;
