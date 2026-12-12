import Link from 'next/link';

import { groupGeneration } from '@/lib/generations/generations';

// SEO-2B, A1-09 (rulebook 2.5, 3.2, 3.8, 5.4): the group written as it writes itself, CORTIS (lib/seo/official-name.ts: Wikidata alias,
// Wikipedia "stylized in all caps"); each question heading answered in its first sentence; every fact linked to its source next to it.
// Checked on 2026-11-28 (Wikipedia read through its API; the Wikidata item of the generations file, never a typed id):
//   members, label, debut date: Wikipedia ("formed by BigHit Music in 2025 ... five members: James, Juhoon, Martin, Seonghyeon, and Keonho ...
//     debuted on August 18, 2025 with the single 'What You Want'") and Wikidata (5 members, record label Big Hit Music, inception 2025-08-18);
//   third BigHit Music group after BTS and Tomorrow X Together, the pre-debut single Go!, the treadmill choreography, the name: Wikipedia;
//   the fandom name: Wikipedia only (it cites Topstarnews, a lead; Wikidata has no fandom claim on the item; the Weverse notice and the
//     official sites could not be read or do not give it), so the page does not state it (rulebook 5.4, check S2B-ADV-05): it says, after
//     Wikipedia, that the group announced a fandom name on Weverse (a vaguer true sentence), and says why the name is not printed.
// Members are named by stage name only (rulebook 6.1 and 6.2): no ages, no per-member facts.

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Cortis';

function Sources({ wikidata = true }: { wikidata?: boolean }): React.ReactElement {
  const qid = groupGeneration('cortis')?.wikidata;
  return (
    <span className="art-src">
      {' ('}
      <a href={WIKIPEDIA}>Wikipedia</a>
      {wikidata && qid ? <>{'; '}<a href={`https://www.wikidata.org/wiki/${qid}`}>Wikidata</a></> : null}
      {')'}
    </span>
  );
}

export function ArticleBody(): React.ReactElement {
  return (
    <>
      <p className="art-lead">
        CORTIS is a five-member boy band formed by BigHit Music, the label of BTS and TOMORROW X TOGETHER. They debuted on August 18,
        2025 with the single &quot;What You Want&quot;, and their members are James, Juhoon, Martin, Seonghyeon and Keonho
        <Sources />. If you keep seeing the name and want the short version before you test yourself, this is who CORTIS are, what their
        name means, and where to play a CORTIS quiz.
      </p>

      <h2 id="who-are-the-members">Who are the members of CORTIS?</h2>
      <p>
        CORTIS has five members: James, Juhoon, Martin, Seonghyeon and Keonho<Sources />. Because the group is still new, most fans are
        only starting to tell the members apart by voice and face, which is what makes a CORTIS quiz a fair challenge right now.
      </p>
      <div className="art-cta-inline">
        <Link href="/cortis-quiz" className="art-cta-btn">Take the CORTIS quiz</Link>
      </div>

      <h2 id="when-did-cortis-debut">When did CORTIS debut?</h2>
      <p>
        CORTIS debuted on August 18, 2025 under BigHit Music with the single &quot;What You Want&quot;, performed with choreography on
        treadmills<Sources />. A week earlier, on August 11, 2025, they had released the pre-debut single &quot;Go!&quot;
        <Sources wikidata={false} />. They are BigHit Music&apos;s third group, after BTS and TOMORROW X TOGETHER<Sources wikidata={false} />.
      </p>
      <p className="art-highlight">
        <strong>Tip:</strong> a new group is where quiz scores separate fastest. Everyone knows the veterans; the players who have
        actually listened to a 2025 debut are the ones who clean up on the CORTIS questions.
      </p>

      <h2 id="what-does-cortis-mean">What does the name CORTIS mean?</h2>
      <p>
        The name CORTIS is made of six letters taken from the phrase &quot;Color Outside the Lines&quot;. According to the group&apos;s
        agency, it stands for thinking freely, beyond the norms and expectations set by society<Sources wikidata={false} />. The meaning
        behind a group name is a favourite way for quiz makers to catch out fans who only know the songs.
      </p>

      <h2 id="fandom-name">Does CORTIS have a fandom name?</h2>
      <p>
        Yes. The group announced its fandom name on Weverse<Sources wikidata={false} />. This page will print it once a second source
        confirms it, such as the group&apos;s own notice or Wikidata, because a fandom name is one of the facts our{' '}
        <Link href="/editorial-policy">editorial policy</Link> checks in two sources.
      </p>
      <div className="art-cta-inline">
        <Link href="/cortis-quiz" className="art-cta-btn">CORTIS quiz</Link>
        <Link href="/blindtest" className="art-cta-btn art-cta-secondary">Play the K-pop blind test</Link>
      </div>

      <h2 id="how-to-learn-them">How do you get to know CORTIS fast?</h2>
      <p>
        The quickest route is to play, not cram. Start with the CORTIS quiz to lock in the five members and the basics, then use the
        blind test to train your ear on their sound so a clip is instantly theirs. You build the memory now, while the catalogue is
        small, and every later release is easy to place.
      </p>
      <div className="art-cta-inline">
        <Link href="/cortis-quiz" className="art-cta-btn">Start the CORTIS quiz</Link>
        <Link href="/articles/kpop-blind-test-2026" className="art-cta-btn art-cta-secondary">The 2026 blind test</Link>
      </div>
    </>
  );
}
