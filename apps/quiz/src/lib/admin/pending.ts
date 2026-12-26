// AD-1: a section that is not built yet says "Bientôt" and where the same work is done today. Only screens that exist are linked.
import { MAILBOX, netOrigin } from '@/lib/site/registry';

import type { SiteId } from '@/lib/site/types';

export interface Today { readonly text: string; readonly links: readonly { readonly label: string; readonly href: string }[] }

type Env = Readonly<Record<string, string | undefined>>;

export function todayFor(section: string, site: SiteId | null, env: Env = process.env): Today {
  const at = (id: 'kpop' | 'anime', path: string): string => `${netOrigin(id, env)}${path}`;
  if (section === 'messages') {
    return {
      text: `Les messages de la page Contact arrivent par email à ${MAILBOX} : lisez-les et répondez depuis cette boîte.`,
      links: [{ label: 'Écrire à un joueur (message dans le site)', href: at('kpop', '/admin/dm') }],
    };
  }
  if (section === 'envois') return { text: 'L\'envoi de notifications se fait encore sur l\'écran actuel.', links: [{ label: 'Envoyer une notification', href: at('kpop', '/admin/dm') }] };
  if (section === 'contenu') {
    const kpop = [{ label: 'Quiz et quiz du jour, KpopQuiz', href: at('kpop', '/admin') }];
    const anime = [{ label: 'Quiz, OtakuQuiz', href: at('anime', '/admin?tab=overview') }, { label: 'Photos et cartes', href: at('anime', '/admin?tab=photos') }];
    return { text: 'Les quiz, le quiz du jour, les photos et les cartes se gèrent encore sur les écrans actuels.', links: site === 'kpop' ? kpop : site === 'anime' ? anime : [...kpop, ...anime] };
  }
  return { text: 'Les écrans actuels restent en service.', links: [] };
}
