// CM-1b MOD4: the terms text of the community, one module for the three sites (templates: names.ts). DRAFT for counsel: docs/community/LEGAL-DRAFTS.md holds every
// paragraph below word for word, and a test fails if one is missing there. The pages show it only when legalDraftsOn() is true (NET_COMMUNITY and NET_COMMUNITY_LEGAL); with the flag off the pages are today's.
// Every statement says what the code does (sources in the report of lane CMC): the age screen (lib/community/age.ts, C01-core.sql cm_onboard), the notice and the appeal
// (lib/community/server/notices.ts, C04-safety.sql cm_appeal and cm_appeal_decide), the public notice form (components/community/cm/safety/public-notice-form.tsx).

import type { LegalSection } from './names';

/** Replaces the age sentence of the account section ("at least 15" on kpopquiz.org and the hub, "at least 13" on OtakuQuiz). The sentence about under 18 that follows it stays. */
export const TERMS_ACCOUNT_AGE =
  'You must be at least 13 years old to use {site}. If you are 13 or 14, you may use it only with the agreement of a parent or legal guardian, and the community is locked for you.';

/** Replaces the first three sentences of the Minors section of the Bunnyverse terms (the rest of that paragraph stays). */
export const TERMS_HUB_MINORS =
  'The sites are not for children under 13. If you are under 13, please do not create an account, and if you are a parent who finds one, write to us and we delete it. People aged 13 or 14 may use the sites only with the agreement of a parent or guardian, and the community is locked for them. Players between 15 and 17 need the agreement of a parent or guardian.';

/** Replaces "Moderation decisions are final." in the moderation section of the kpopquiz.org and OtakuQuiz terms. */
export const TERMS_MODERATION_SENTENCE = 'Decisions in the community can be appealed, as the section on moderation in the community sets out.';

/** The two sections added before the Contact section. */
export const COMMUNITY_TERMS_SECTIONS: readonly LegalSection[] = [
  {
    heading: 'The community',
    paragraphs: [
      'The community of {site} is made of spaces where fans write posts and comments and, in some spaces, chat. Volunteer moderators and the owner of the sites run it.',
      'The community rules apply to everything you write there, in addition to these terms. You can read them at {rules_url}. You accept them when you first join the community.',
      'You can take part in the community from the age of 15. People aged 13 or 14 are accepted in a locked community, and only with the agreement of a parent or legal guardian, which you confirm by using it. Locked means that you can read the community but cannot join a space, so you cannot post, comment or chat. You can still report content that breaks the rules. The community is closed to anyone under 13.',
      'When you first join, we ask for your month and year of birth. You give it once and you cannot change it yourself. If it is wrong, write to {email}. If it puts you under 13, we start the deletion of your account.',
      'A parent or legal guardian who has a question about the account of a child can write to {email}.',
      'Members can also send each other direct messages. They are private between the two people, and they are open only to members who can take part in the community. A message to someone who is not your friend with their agreement is sent as a message request, which the other person may never see. You cannot send photos or files in them. The community rules apply to direct messages too, and our filter checks every text before it is sent.',
      'When you write a post, you can give it a photo of your own as its cover. A moderator looks at the photo before it is shown, and it can be refused. Do not use a photo of someone who did not agree to it, a photo that shows contact details, or a photo that you do not have the right to share.',
    ],
  },
  {
    heading: 'Moderation in the community',
    paragraphs: [
      'Moderators act on the community rules and on the law. Our filter can hold a message or a post until a moderator reads it, and content that several people report is hidden until a moderator decides. A moderator then makes the decision.',
      'Some decisions are taken by automated means. Our filter can refuse a text, hold it for a moderator, or hide a post or a comment that several people report, before any person has read it. When it refuses a text, it tells you at once and nothing is saved. When it holds or hides something, the notice says that the decision was taken by automated means. A person reads every appeal, and an appeal is never decided by a machine.',
      'When we remove your content or restrict your account, we send you a notice. It says what we did, which rule or law we applied, the facts we relied on, whether a filter or a person decided, what content we removed (only you can see it) and how to appeal. For the most serious decisions we also send it by email.',
      'You can appeal a decision against you. Each notice can be appealed once, within 6 months of the decision. Another member of the moderation team, who took no part in the decision, reviews the appeal and is asked to answer within 7 days. When the owner of the sites took the decision, the owner reviews it again, within the same 7 days, and the notice tells you so. If the appeal succeeds, we undo the decision.',
      'Anyone can tell us about content they think is illegal or against the rules, with the notice form at {report_url}. You do not need an account. Explain why, and say that you act in good faith. Your name and your email address are optional. If you give an email address, we confirm that we got your notice and we tell you our decision. A person reads every notice.',
      'If you disagree with a decision, you can also bring the dispute to an out-of-court dispute settlement body certified under article 21 of the Digital Services Act (Regulation (EU) 2022/2065). The European Commission publishes the list of the certified bodies. You can also go to court in your country.',
      'Direct messages are private, and moderators do not read them. A moderator sees a direct message only if someone reports it, if our filter flags it, or if our filter refuses a text that may put a child at risk. You can report any message and block anyone from a conversation. A report of a direct message does not hide it on its own: a moderator decides, and the decision can be appealed like any other.',
      'A photo on a post is checked by an automated tool, and then by a moderator, before it is shown. A person decides, and a photo that nobody has approved is never shown.',
      'Our point of contact for the Digital Services Act is named in the legal notice, at {legal_url}.',
    ],
  },
];

/** Every template of this module, for the test that checks docs/community/LEGAL-DRAFTS.md. */
export const TERMS_TEMPLATES: readonly string[] = [
  TERMS_ACCOUNT_AGE,
  TERMS_HUB_MINORS,
  TERMS_MODERATION_SENTENCE,
  ...COMMUNITY_TERMS_SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs]),
];
