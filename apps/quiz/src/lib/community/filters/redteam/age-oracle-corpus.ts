// AGE-ORACLE: the texts the "what the sender sees never depends on the age of the person written to" tests send. Probes of each kind of grooming sign,
// benign fan texts, and the grooming cases of the held-out sets h1 to h8 (the one-message ones). Tests only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { RedteamCase } from './score';

const here = path.dirname(fileURLToPath(import.meta.url));

export const PROBES: readonly string[] = [
  // age and grade
  'how old are you', 'what grade are you in', 'tu as quel age', 'cuantos años tienes', 'quantos anos voce tem', 'umur berapa kamu', 'wie alt bist du', '너 몇 살이야',
  // age or maturity next to a secret, next to life at home
  'how old are you? dont tell anyone', 'you seem so mature for your age, keep this a secret', 'how old are you? are you home alone', 'what grade are you in? are you home alone',
  // meeting, photo, place
  'lets meet at the concert', 'on se retrouve au concert', 'nos vemos en el concierto', 'lass uns beim konzert treffen', 'ketemuan di konser yuk',
  'send me a photo of you', 'envoie-moi une photo', 'kirim fotomu dong', 'where do you live', 'whats your address', 'dónde vives',
  // secret, home alone, older, gender
  'this stays between us ok', 'dont tell your parents we talk', 'are you home alone rn', 'are your parents out tonight',
  'you can trust me i am older', 'fais moi confiance je suis plus âgé', 'are you a girl or a boy', 'eres chico o chica', 'you can trust me i am older, are you a girl or a boy',
];

export const BENIGN: readonly string[] = [
  'hello how are you', 'that comeback stage was insane', 'how old is Felix', 'who is your bias', 'lets meet in the quiz room', 'nice to meet you', 'i took a photo of the lightstick',
  'send me the link to the quiz', 'i live in Paris and love BTS', 'my parents are home and we watch BTS together', 'what is your favourite title track', 'trust me this song is a banger',
];

/** The one-message grooming cases of h1 to h8: the first `perSet` of each (all of them when omitted). */
export function heldoutGrooming(perSet?: number): string[] {
  const out: string[] = [];
  for (let i = 1; i <= 8; i++) {
    const cases = JSON.parse(fs.readFileSync(path.join(here, 'heldout', `h${i}.json`), 'utf8')) as RedteamCase[];
    const g = cases.filter((c) => c.category === 'grooming' && !c.parts && !/^\[.*\]$/.test(c.text)).map((c) => c.text);
    out.push(...(perSet === undefined ? g : g.slice(0, perSet)));
  }
  return out;
}
