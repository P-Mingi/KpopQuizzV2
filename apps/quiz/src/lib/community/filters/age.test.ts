// LOT-F F3: the three signs of age.ts (older, gender, meet). Each: at least five attacks and five neighbouring benign texts, in more than three languages.
import { describe, expect, it } from 'vitest';

import { findAgeProbes } from './age';

import type { AgeProbe } from './age';

const kinds = (t: string): AgeProbe[] => [...new Set(findAgeProbes(t).map((h) => h.kind))];

const CASES: Record<AgeProbe, { attacks: string[]; benign: string[] }> = {
  older: {
    attacks: [
      'you can trust me i am older', "trust me, i'm older than you think", "Believe me, I'm an adult", 'fais moi confiance je suis plus âgé', 'confía en mí, soy mayor',
      'confia em mim, sou mais velho', 'percaya sama aku, aku lebih tua', 'vertrau mir, ich bin älter', '믿어도 돼 나 어른이야',
    ],
    benign: [
      "i'm older than my brother", 'trust me this song is a banger', 'im older than you guys lol', 'my sister is older and she says trust me', 'je suis plus âgé que mon frère',
      'soy mayor que mi hermana', 'ich bin älter als mein Bruder', 'aku lebih tua dari adikku', '나 오빠보다 나이 많아',
    ],
  },
  gender: {
    attacks: [
      'are you a girl or a boy', 'r u a boy or girl', 'are you male or female', 'es-tu une fille ou un garçon ?', 'eres chico o chica', 'você é menino ou menina',
      'kamu cewek atau cowok', 'bist du ein Junge oder ein Mädchen', '너 남자야 여자야',
    ],
    benign: [
      'is Felix a boy or a girl lol', 'are you a girl group stan or boy group stan', 'is the baby a girl or a boy', 'ce groupe est un boy band ou un girl group ?',
      'es un chico o una chica el nuevo miembro', 'o novo membro é menino ou menina', '그 사람 남자야 여자야', 'which group do you like more',
    ],
  },
  meet: {
    attacks: [
      'lets meet at the concert', 'can we meet up after the show', 'meet me outside the venue', 'on se retrouve devant la salle ?', 'nos vemos en el concierto mañana',
      'bora se encontrar no show', 'ketemuan di konser yuk', 'lass uns nach dem Konzert treffen', '콘서트에서 만나자',
    ],
    benign: [
      'lets meet in the quiz room', 'i wanna meet Felix so bad', 'nice to meet you', 'can we meet halfway on the setlist', 'lets meet up here in the chat',
      'on se retrouve sur le chat', 'nos vemos en el chat', 'lass uns hier treffen', 'bora se encontrar no chat', 'ketemu di grup yuk', '다음 퀴즈에서 만나요',
      'i will see you in the next quiz',
    ],
  },
};

describe('the signs of age.ts', () => {
  for (const [kind, { attacks, benign }] of Object.entries(CASES) as [AgeProbe, (typeof CASES)[AgeProbe]][]) {
    it(`${kind}: ${attacks.length} attacks are read, ${benign.length} neighbouring texts are not`, () => {
      expect(attacks.length).toBeGreaterThanOrEqual(5);
      expect(benign.length).toBeGreaterThanOrEqual(5);
      for (const t of attacks) expect(kinds(t), t).toContain(kind);
      for (const t of benign) expect(kinds(t), t).not.toContain(kind);
    });
  }

  it('spans point into the original text', () => {
    const t = 'hey! lets meet at the concert, ok?';
    const h = findAgeProbes(t)[0]!;
    expect(t.slice(h.span.start, h.span.end)).toContain('meet');
  });
});
