# Brouillons des textes juridiques de la communauté (CGU et confidentialité)

**Brouillons pour le conseil. Rien de ce qui suit n'est publié.** Ces textes ne s'affichent sur les trois sites que lorsque les deux drapeaux NET_COMMUNITY et NET_COMMUNITY_LEGAL sont activés (le second est posé par le propriétaire seulement après le conseil, CM-1b CMB5), ce qui n'est pas le cas en production. Avec l'un des deux coupé, y compris NET_COMMUNITY seul, les pages CGU et confidentialité restent celles d'aujourd'hui, octet pour octet. **Une seule exception, en bas de ce fichier : le paragraphe du point de contact DSA est déjà en ligne.**

Source du code : `apps/quiz/src/lib/community/legal/terms.ts` et `privacy.ts`. Chaque bloc anglais ci-dessous est copié mot pour mot depuis ces fichiers, et un test (`legal-drafts.test.ts`) échoue si un paragraphe du code manque ici. La note en français au-dessus de chaque bloc dit à quoi il sert.

Décisions du propriétaire du 13 décembre 2026 : les jeunes de 13 et 14 ans sont acceptés dans une communauté verrouillée avec l'accord d'un parent, sur les trois sites (kpopquiz.org, OtakuQuiz, Bunnyverse). Chaque durée de conservation citée vient du SQL (`docs/pending-migrations/community`), pas d'une intention.

## Jetons remplacés dans le texte

| Jeton | Sens | KpopQuiz | OtakuQuiz | Bunnyverse |
|---|---|---|---|---|
| {site} | la marque du site ou, sur la page de confidentialité commune à OtakuQuiz et Bunnyverse, les trois marques | KpopQuiz | OtakuQuiz | KpopQuiz, OtakuQuiz and Bunnyverse (page de confidentialité du réseau) |
| {sites} | les trois marques | KpopQuiz, OtakuQuiz and Bunnyverse | idem | idem |
| {email} | la seule boîte publiée | hello@kpopquiz.org | idem | idem |
| {rules_url} | les règles de la communauté | kpopquiz.org/community/rules | bunnyverse.org/anime/community/rules | bunnyverse.org/community/rules |
| {report_url} | le formulaire de notification publique | kpopquiz.org/community/report | bunnyverse.org/anime/community/report | bunnyverse.org/community/report |
| {legal_url} | les mentions légales (point de contact DSA) | kpopquiz.org/legal | bunnyverse.org/anime/legal | bunnyverse.org/legal |

## Points ouverts à trancher avant publication

1. Les 13 et 14 ans : le code verrouille aujourd'hui ces comptes hors de toute la communauté (ni rejoindre, ni écrire, ni discuter). Il n'existe aucune étape qui demande ou enregistre l'accord d'un parent. Les textes posent la règle (accord d'un parent ou tuteur, confirmé par l'usage) sans décrire une étape qui n'existe pas, et sans définir ce que "verrouillé" permet.
2. Posts et commentaires masqués par un modérateur : aucune purge dans le code (seuls les messages de chat sont effacés 183 jours après le masquage). L'avis envoyé à la personne dit "gardé 6 mois puis effacé" : exact pour un message de chat, pas pour un post ou un commentaire.
3. Table des signalements : seule la copie du contenu est vidée (365 jours après la clôture). La ligne du signalement (motif, détails, courriel et nom du formulaire public, empreinte de l'adresse réseau) n'a pas de durée de suppression dans le code. Le texte le dit sans inventer de durée.
4. Un signalement sur un contenu garde une copie du texte même après la suppression du compte de son auteur (le lien est coupé, la copie reste jusqu'à 365 jours après la clôture).
5. L'appel : le code attribue l'examen à un autre modérateur, et à défaut au propriétaire. Le cas d'une décision prise par le propriétaire lui-même est traité par un autre lot (MOD3).
6. Journal des décisions du filtre (AUTOMOD-1) : proposition de 730 jours, comme le journal de modération, sauf gel légal. Il ne contient jamais le texte (règle, catégorie, effet, lieu, compte, heure, position des mots). Durée proposée par le code, pas encore arrêtée : à confirmer ou à raccourcir par le conseil.
7. Preuve d'escalade (AUTOMOD-1) : quand le filtre refuse un texte qui peut mettre un enfant en danger, une copie du texte et des derniers messages de la même personne dans le même salon (au plus 5, sur 10 minutes) est gardée dans la file des signalements, sous gel légal. Aucune date de fin n'est fixée dans le code. Le conseil dit quand la lever et si un signalement aux autorités s'impose.
8. Décisions automatisées (AUTOMOD-1) : l'avis dit désormais que la décision a été prise par des moyens automatisés (refus, retenue par le filtre, masquage automatique après signalements). Une personne lit toujours l'appel. Le conseil vérifie la formule au regard de l'article 17 du DSA.
9. 13 et 14 ans (MOD12) : ils peuvent signaler (lecture seule ne veut pas dire muet). Le conseil confirme que cela reste compatible avec l'accord d'un parent.
10. Messages privés et filtre avant l'envoi (CM-8) : chaque texte est contrôlé automatiquement avant d'être envoyé, comme l'écran Messages le dit déjà. Le conseil dit si cela est permis (messagerie électronique, règlement (UE) 2026/1881, valable jusqu'au 3 avril 2028, consultation préalable de la CNIL ou non) et sur quelle base (accord des deux membres ou sécurité du service). Si la réponse est non, le paragraphe sur le filtre des messages privés est à réécrire et le filtre à couper en messagerie.
11. Lecture humaine d'un message privé (CM-8) : un message que le filtre marque sans le refuser part quand même, et une copie est déposée en signalement : un modérateur peut donc le lire sans qu'une personne l'ait signalé. Un refus pour risque pour un enfant garde le texte refusé comme preuve. Le brouillon du plan disait qu'aucun humain ne lit sans signalement : le code fait foi et le texte le dit. Le conseil confirme la formule.
12. Gel légal des messages privés (CM-8) : pour un signalement de niveau le plus haut (hors automutilation), le message signalé et les 20 qui le précèdent sont gelés. Aucune date de fin n'est fixée dans le code. Le texte le dit. Le conseil propose une durée et une procédure de levée.
13. Demandes de message (CM-8) : le texte dit qu'une demande peut ne jamais être vue par l'autre personne, comme l'écran. Il ne dit pas pourquoi. Le conseil confirme que cette formule suffit, et le propriétaire décide s'il veut en dire plus.
14. Photos de couverture (CM-8) : le code ne garde pas le fichier dans certains cas que le texte ne détaille pas (décision à confirmer par le propriétaire, marquée [Supposé] dans le SQL privé). Le texte dit seulement qu'une photo "can wait" dans un stockage privé et qu'une photo non approuvée n'est jamais affichée. Le conseil confirme que cela reste vrai pour tous.
15. Photos de couverture, conservation (CM-8) : la ligne de chaque photo (compte, post, résultat du contrôle, relecteur, motif, empreinte SHA-256) n'a aucune durée de suppression dans le code, y compris l'empreinte d'une photo refusée. Seuls les fichiers sont balayés (toutes les heures). Le lien avec le compte est coupé à la suppression du compte. Le texte le dit sans inventer de durée. Le conseil propose une durée pour l'empreinte et pour la ligne.
16. Photos de couverture, droits (CM-8) : le texte interdit d'envoyer une photo sans en avoir le droit, mais ne décrit aucune licence donnée au site sur la photo. Le conseil dit s'il en faut une, et quel risque prend le propriétaire en approuvant une photo d'idole prise ailleurs.
17. Alertes vers Discord (CM-8) : aucun appel à un webhook Discord n'existe dans le code de cette branche. Le paragraphe prévu est en bas de ce fichier et n'est pas affiché. À ajouter au code des textes quand l'envoi existe, avec Discord dans la liste des prestataires de la page de confidentialité.
18. Écarts entre les notes de travail et le code, tranchés en faveur du code (CM-8) : le signalement d'un message privé envoie le message et les 20 précédents (les notes disaient 10 avant et 5 après) ; trois signalements d'un même auteur sur des messages privés lèvent une alerte mais ne masquent rien (les notes de lot disaient "3 signalements masquent" pour les posts, le chat et les commentaires seulement).

## CGU (Terms of Service), les trois sites

### Phrases remplacées

_Remplace la phrase d'âge de la section "Your account". Avant : "at least 15" (KpopQuiz, Bunnyverse) ou "at least 13" (OtakuQuiz). La phrase suivante sur les moins de 18 ans reste telle quelle._

> You must be at least 13 years old to use {site}. If you are 13 or 14, you may use it only with the agreement of a parent or legal guardian, and the community is locked for you.

_Bunnyverse seulement : remplace les trois premières phrases de la section "Minors". Le reste du paragraphe (rien ne s'achète) reste, et la phrase sur la publicité d'un mineur connu s'y ajoute (article 28 du DSA, lue de la tranche d'âge de la communauté ; voir la phrase dans la section Publicité de la confidentialité, qui est la même)._

> The sites are not for children under 13. If you are under 13, please do not create an account, and if you are a parent who finds one, write to us and we delete it. People aged 13 or 14 may use the sites only with the agreement of a parent or guardian, and the community is locked for them. Players between 15 and 17 need the agreement of a parent or guardian.

_KpopQuiz et OtakuQuiz : remplace "Moderation decisions are final." dans la section "Moderation"._

> Decisions in the community can be appealed, as the section on moderation in the community sets out.

### Sections ajoutées avant la section Contact

#### The community

_Titre de section (numérotée par la page : KpopQuiz et OtakuQuiz 11 et 12, Bunnyverse 14 et 15, Contact passe en dernier)._

_Présente la communauté et dit qui la dirige._

> The community of {site} is made of spaces where fans write posts and comments and, in some spaces, chat. Volunteer moderators and the owner of the sites run it.

_Rend les règles de la communauté applicables et dit qu'elles sont acceptées à l'inscription._

> The community rules apply to everything you write there, in addition to these terms. You can read them at {rules_url}. You accept them when you first join the community.

_Dit qui peut participer : 15 ans et plus ; 13 et 14 ans dans une communauté verrouillée avec l'accord d'un parent ou tuteur ; fermé sous 13 ans._

> You can take part in the community from the age of 15. People aged 13 or 14 are accepted in a locked community, and only with the agreement of a parent or legal guardian, which you confirm by using it. Locked means that you can read the community but cannot join a space, so you cannot post, comment or chat. You can still report content that breaks the rules. The community is closed to anyone under 13.

_Dit que le mois et l'année de naissance sont demandés une fois, ne se changent pas seuls, et que sous 13 ans la suppression du compte démarre._

> When you first join, we ask for your month and year of birth. You give it once and you cannot change it yourself. If it is wrong, write to {email}. If it puts you under 13, we start the deletion of your account.

_Donne un contact aux parents._

> A parent or legal guardian who has a question about the account of a child can write to {email}.

_Présente les messages privés dans les CGU : privés, ouverts aux membres qui peuvent participer, demande de message, ni photo ni fichier, règles applicables, filtre avant l'envoi._

> Members can also send each other direct messages. They are private between the two people, and they are open only to members who can take part in the community. A message to someone who is not your friend with their agreement is sent as a message request, which the other person may never see. You cannot send photos or files in them. The community rules apply to direct messages too, and our filter checks every text before it is sent.

_Présente la photo de couverture d'un post dans les CGU : relue par un modérateur avant l'affichage, peut être refusée, ce qu'il ne faut pas envoyer. Aucune licence n'est décrite : voir point ouvert 16._

> When you write a post, you can give it a photo of your own as its cover. A moderator looks at the photo before it is shown, and it can be refused. Do not use a photo of someone who did not agree to it, a photo that shows contact details, or a photo that you do not have the right to share.

#### Moderation in the community

_Titre de section (numérotée par la page : KpopQuiz et OtakuQuiz 11 et 12, Bunnyverse 14 et 15, Contact passe en dernier)._

_Décrit comment la modération décide (filtre, signalements, puis un modérateur)._

> Moderators act on the community rules and on the law. Our filter can hold a message or a post until a moderator reads it, and content that several people report is hidden until a moderator decides. A moderator then makes the decision.

_Dit que le filtre peut décider seul (refus, retenue, masquage après signalements), que l'avis le dit, et qu'un appel est toujours lu par une personne (DSA art. 17, paragraphe 3, point c). Ajout AUTOMOD-1 : à relire par le conseil._

> Some decisions are taken by automated means. Our filter can refuse a text, hold it for a moderator, or hide a post or a comment that several people report, before any person has read it. When it refuses a text, it tells you at once and nothing is saved. When it holds or hides something, the notice says that the decision was taken by automated means. A person reads every appeal, and an appeal is never decided by a machine.

_Décrit l'avis motivé envoyé à la personne (DSA art. 17) et l'envoi par courriel des décisions graves._

> When we remove your content or restrict your account, we send you a notice. It says what we did, which rule or law we applied, the facts we relied on, whether a filter or a person decided, what content we removed (only you can see it) and how to appeal. For the most serious decisions we also send it by email.

_Décrit l'appel : une fois par avis, 6 mois, un autre modérateur, 7 jours._

> You can appeal a decision against you. Each notice can be appealed once, within 6 months of the decision. Another member of the moderation team, who took no part in the decision, reviews the appeal and is asked to answer within 7 days. When the owner of the sites took the decision, the owner reviews it again, within the same 7 days, and the notice tells you so. If the appeal succeeds, we undo the decision.

_Décrit le formulaire de notification ouvert à tous (DSA art. 16)._

> Anyone can tell us about content they think is illegal or against the rules, with the notice form at {report_url}. You do not need an account. Explain why, and say that you act in good faith. Your name and your email address are optional. If you give an email address, we confirm that we got your notice and we tell you our decision. A person reads every notice.

_Nomme les organes de règlement extrajudiciaire de l'article 21 du DSA en termes généraux, et le recours en justice._

> If you disagree with a decision, you can also bring the dispute to an out-of-court dispute settlement body certified under article 21 of the Digital Services Act (Regulation (EU) 2022/2065). The European Commission publishes the list of the certified bodies. You can also go to court in your country.

_Dit comment un message privé arrive à un modérateur, que le signalement ne masque rien seul, que la décision peut faire l'objet d'un appel._

> Direct messages are private, and moderators do not read them. A moderator sees a direct message only if someone reports it, if our filter flags it, or if our filter refuses a text that may put a child at risk. You can report any message and block anyone from a conversation. A report of a direct message does not hide it on its own: a moderator decides, and the decision can be appealed like any other.

_Dit qu'une photo est contrôlée par un outil puis par une personne avant l'affichage, et qu'une photo non approuvée n'est jamais affichée._

> A photo on a post is checked by an automated tool, and then by a moderator, before it is shown. A person decides, and a photo that nobody has approved is never shown.

_Renvoie aux mentions légales pour le point de contact DSA (articles 11 et 12)._

> Our point of contact for the Digital Services Act is named in the legal notice, at {legal_url}.

## Confidentialité (Privacy), les trois sites

La page de KpopQuiz est la sienne. La page OtakuQuiz et Bunnyverse est la politique commune du réseau (bunnyverse.org/privacy).

### Phrases remplacées

_Remplace le paragraphe "Children" (KpopQuiz : "not directed at children under 15" ; réseau : "not for children under {minAge}")._

> Children under 13 may not use {site}. People aged 13 or 14 need the agreement of a parent or legal guardian, and the community is locked for them. If you are under 13, please do not create an account. If we learn that we hold data from a child under 13, we delete it. A parent or legal guardian can write to {email} about the account of a child.

_Remplace la dernière phrase de la section Publicité ("We do not ask your age. We never ask for personalised ads for a player we know to be under 18."), devenue fausse quand la communauté demande l'âge. Le brouillon reprend la promesse de l'article 28 du DSA : le code la tient (lib/community/server/ads-minor.ts lit la tranche d'âge du profil de la communauté quand NET_COMMUNITY est allumé ; une lecture en échec compte comme un mineur). Drapeaux éteints, la phrase d'aujourd'hui reste, octet pour octet._

> We ask for your age only if you join the community, as the section on the community explains. When we know you are under 18, from the age range you gave when you joined the community, we only show you ads that are not personalised.

_La phrase de la promesse seule, reprise dans la section "Minors" des CGU de Bunnyverse (après "rien ne s'achète")._

> When we know you are under 18, from the age range you gave when you joined the community, we only show you ads that are not personalised.

_Remplace le paragraphe "Data retention" de la page KpopQuiz seulement ("We delete accounts by hand [...] within 30 days"). Un seul délai : 7 jours, celui que le code applique (lib/passport/deletion/policy.ts ligne 11). Les quiz publiés sont gardés sous le nom "deleted user" sauf demande contraire (KEEP_QUIZZES_DEFAULT, même fichier)._

> Your data is retained as long as your account is active. We delete an account 7 days after you ask. Ask with Delete account in Settings where it is offered, from the contact page, or by email to {email}, and you can cancel during those 7 days. Your published quizzes are kept under the name "deleted user" unless you ask us to remove them too.

### Sections ajoutées avant la section Your rights

#### The community: what we keep

_Titre de section._

_Liste ce que la communauté conserve : contenus, réactions, adhésions, blocages, notifications._

> If you take part in the community of {site}, we keep what you write there: your posts, your comments and, where a space has chat, your chat messages, each with its date and its space.

_Liste le reste du profil de la communauté._

> We also keep your hearts and reactions, the spaces you joined, the version of the rules you accepted and when, the people you blocked, your notification choices and the notifications the community sends you.

_Dit ce que voient les autres et que le courriel, le mois de naissance et la tranche d'âge ne sont pas montrés._

> Other people who can read a space see what you write there, with your username and your avatar. Your email address, your birth month and your age group are not shown to other people.

_Dit quand un post peut apparaître dans les moteurs de recherche (auteur adulte, accord pour ce post, mis en avant)._

> A post can be shown by search engines only if a moderator features it, its author is 18 or older, and the author agreed to it for that post. No post by someone under 18 is shown there.

_Dit que le signalement d'une personne connectée garde un lien vers son compte._

> If you report something while you are signed in, the report keeps a link to your account.

_Dit ce que garde le formulaire de notification publique (explication, nom et courriel facultatifs, empreinte de l'adresse réseau, pas l'adresse). Aucune durée dans le code : voir point ouvert 3._

> If you send a notice with the public form, we keep what you wrote in it: your explanation, your name and your email address if you gave them, and a code made from your network address and the day, which we use to limit abuse. We do not keep the network address itself. We use your email address only to confirm that we got your notice and to tell you our decision. Your name, your email address and that code are erased 365 days after the notice is closed, unless a legal hold applies.

#### The community: your age

_Titre de section._

_Dit ce qui est demandé (mois et année), où c'est gardé, les tranches d'âge, et que la saisie couvre les trois sites._

> When you first join the community we ask for your month and year of birth, not your day. You give it once, and it covers {sites}. We keep it in a private record, and from it we work out an age group: under 13, 13 or 14, 15 to 17, or 18 and over. The group changes by itself as you get older.

_Dit à quoi sert la tranche d'âge (participer dès 15 ans ; modérateur et recherche dès 18 ans). CM-8 : la mention de la bio de la fiche est retirée, la fiche n'affiche plus de bio pour personne (CM-PC01)._

> We use the age group to decide who can take part in the community (15 and over), who can be a moderator (18 and over), and whether a post can be shown by search engines (the author must be 18 or over).

_Dit que l'âge n'est pas vérifié, ce qui se passe sous 13 ans (suppression du compte) et à 13 ou 14 ans (accord d'un parent, communauté verrouillée, compte et mois de naissance gardés jusqu'aux 15 ans)._

> We do not check the age you give. If your birth month puts you under 13, the community is closed to you and we start the deletion of your account. If you are 13 or 14, you may read the community only with the agreement of a parent or legal guardian, and it is locked for you: you cannot join a space, so you cannot post, comment or chat. You can still report content that breaks the rules. We keep your account and your birth month, so that the community can open when you turn 15.

#### The community: moderation records

_Titre de section._

_Dit ce que garde le journal de modération et les notes privées des modérateurs._

> When a moderator acts on your content or your account, we record the action: who acted, on what, which rule, the reason we show you, and whether a filter or a person decided. Moderators can also write private notes about a member, which the member does not see.

_Dit ce que garde le filtre (catégorie et heure, jamais les mots)._

> When our filter holds or refuses a message, we record your account, the category and the time. We do not record the words.

_Dit ce que garde le journal des décisions du filtre : règle, catégorie, effet, lieu, compte, heure, position des mots, jamais le texte ; 730 jours sauf gel légal (proposition AUTOMOD-1, voir point ouvert 6)._

> Our filter also keeps a decision log. For each decision it records the rule, its category, whether the text was refused, held or flagged, where it happened, your account, the time and the place of the matched words in the text. It never records the text itself. An entry is deleted 730 days after the decision, unless a legal hold applies.

_Dit que le refus d'un texte qui peut mettre un enfant en danger garde une copie du texte et des derniers messages de la personne dans le même salon, sous gel légal, sans date de fin fixée (proposition AUTOMOD-1, voir point ouvert 7)._

> When our filter refuses a text that may put a child at risk, a person must read it, so we keep a copy of that text and of your last messages in the same room, as evidence. This copy is kept under a legal hold, and we have not set an end date for it.

_Dit que le filtre décide par des moyens automatisés, comment, et qu'un appel est lu par une personne (DSA art. 17, paragraphe 3, point c)._

> Our filter decides by automated means. It compares what you write with lists of words and patterns of text. A person reads every appeal.

_Dit ce que garde un appel._

> If you appeal, we keep your appeal, who reviewed it and the answer.

#### The community: how long we keep it

_Titre de section._

_Messages de chat : 365 jours (épinglés ou sous gel légal exceptés). C05-growth.sql ligne 737._

> Chat messages are deleted 365 days after they were sent, unless a message is pinned or under a legal hold.

_Suppression par la personne : texte effacé aussitôt ; posts et commentaires gardés jusqu'à leur suppression ou celle du compte._

> When you delete a message, a post or a comment yourself, its text is erased at once, and an empty line stays so that the conversation keeps its order. Posts and comments stay until you delete them or your account is deleted.

_Message masqué par un modérateur : texte effacé 183 jours après (C04-safety.sql ligne 576, C05-growth.sql ligne 739) ; post ou commentaire masqué : gardé (point ouvert 2)._

> When a moderator hides a chat message, a post or a comment, its text is erased 183 days later, which is the time you have to appeal. If an appeal is still open then, the text stays until the appeal is decided and is then erased. Text under a legal hold is not erased.

_Historique des modifications : 30 jours (C05-growth.sql lignes 742 et 743)._

> The history of the edits of a message or a post is deleted 30 days after each edit.

_Signalements : copie vidée 365 jours après la clôture (C05-growth.sql ligne 747) ; la ligne elle-même sans durée (points ouverts 3 et 4)._

> A report keeps a copy of the content it is about. The copy is erased 365 days after the report is closed, unless a legal hold applies. Deleting an account does not remove it. A report you made, or that names you, loses its link to your account when your account is deleted. A notice sent with the public form also loses the name, the email address and the network code of the person who sent it 365 days after it is closed, unless a legal hold applies. The report itself, with its reason and its details, is kept, and we have not set an end date for it.

_Sanctions : 730 jours après la fin ; appels : 730 jours (C05-growth.sql lignes 749 et 750)._

> A sanction (a mute or a ban) is deleted 730 days after it ends. A ban with no end date stays while it applies. An appeal is deleted 730 days after you sent it.

_Journal de modération : 730 jours, non effacé avec le compte (C05-growth.sql ligne 752, C07-deletion.sql lignes 15 à 17)._

> The moderation log is deleted 730 days after each entry, unless a sanction, an appeal or a GIF block still refers to it. It is not erased when an account is deleted: the person it names then no longer has an account.

_Filtre : 30 jours ; compteurs : 1 jour ; compteurs du formulaire public : 2 jours (C05-growth.sql lignes 757, 745, 759, 746)._

> The short filter records described above (account, category and time) are deleted after 30 days, and the decision log has its own period, given above. The counters that limit how often you can act are deleted after 1 day, and the counters of the public notice form after 2 days.

_Demandes d'espace : 365 jours ; candidatures refusées : 183 jours (C05-growth.sql lignes 760 et 761)._

> A request to open a space is deleted 365 days after it was made. A declined application to become a moderator is deleted 183 days after the decision.

_Mois de naissance, tranche d'âge, profil : tant que le compte existe (C07-deletion.sql lignes 92 et 93)._

> Your month and year of birth, your age group and the rest of your community profile are kept while your account exists, and they are deleted with it.

_Suppression du compte : 7 jours pour changer d'avis (lib/passport/deletion/policy.ts ligne 11), puis effacement (C07-deletion.sql lignes 62 à 103)._

> When you delete your account, you have 7 days to change your mind. After that, your memberships, reactions, hearts, blocks, notes about you, notifications, applications, birth month and community profile are deleted. Your messages and comments become empty lines that name no one, and your posts are emptied and marked deleted.

#### The community: direct messages

_Titre de section._

_Décrit les messages privés : texte, sticker, carte ; ni photo ni fichier ; ouverts seulement aux membres qui peuvent participer (donc pas aux comptes verrouillés). Code : lib/community/server/dm-handlers.ts, lib/community/dm-card.ts, CM-DM01.sql (cm_dm_pre)._

> Members of the community can send each other direct messages: private messages between two people. A message is a text, a sticker or a card (the result of a game, or a share of a quiz or a post). You cannot send a photo or a file in a direct message. Direct messages are open only to members who can take part in the community, so not to an account that is locked.

_Décrit la demande de message : un seul texte tant qu'elle n'est pas acceptée, ni sticker ni carte ; la personne peut ne jamais la voir ; une demande supprimée paraît en attente à l'expéditeur. Texte d'écran : "Sent as a request. They may not see it unless you're friends." (CM-DM02-same-answer.sql). Le texte ne dit pas comment une demande peut ne pas arriver : voir point ouvert 13._

> A message to someone who is not your friend with their agreement is sent as a message request. You can send one text message until the other person accepts, with no sticker and no card. A request may never be seen by the other person, who can also turn message requests off, delete a request or block you. A request that is deleted looks like a waiting request to the person who sent it.

_Liste ce qui est gardé pour les messages privés : contenu, réactions, demandes d'ami, réglages, blocages, marque de lecture. Le signal "est en train d'écrire" n'est pas gardé (cm_dm_typing ne fait que diffuser)._

> For each direct message we keep its text, sticker or card, its date and its conversation. We also keep your reactions, your friend requests (they carry no text), your message settings (message requests, friend requests, and whether others see that you read a message), the people you blocked, and a mark of how far you have read each conversation, to show what is new. We do not keep the signal that shows that someone is typing.

_Dit qui peut lire : les deux personnes seulement ; l'équipe ne parcourt pas les conversations ; trois cas d'accès (signalement, message signalé par le filtre, refus d'un texte pouvant mettre un enfant en danger). Voir point ouvert 11 sur le filtre et la lecture humaine._

> Only the two people in a conversation can read it. Our staff cannot browse conversations. A message reaches a moderator only if someone reports it, if our filter flags it, or if our filter refuses a text that may put a child at risk, as the section on moderation records says.

_Dit que le filtre contrôle chaque texte avant l'envoi (comme l'écran Messages), qu'un refus n'est pas enregistré sauf la preuve d'escalade, qu'un message seulement signalé part et peut être déposé comme signalement. Base juridique du filtre en messagerie privée : point ouvert 10 (avocat)._

> Before a direct message is sent, our filter checks the text automatically, for example for contact details, threats and grooming. A refused message is not sent and is not saved, except a refused text that may put a child at risk, which is kept as evidence as the section on moderation records says. A message that the filter only flags is sent, and a copy can also be filed as a report for a moderator to read. The filter decides by automated means.

_Décrit le signalement d'un message privé : le message et jusqu'à 20 messages avant lui (CM-DM01.sql cm_dm_report ; l'écran dit "The team sees this message and the 20 before it") ; aucun masquage par poids ; gel légal pour les signalements les plus graves, sans date de fin (point ouvert 12). Le brouillon DM.md parle de 10 avant et 5 après : le code fait foi._

> You can report any message of the other person and block them from the conversation. A report sends that message and up to 20 messages before it in the conversation to our moderators, with the names of the people who wrote them. They cannot read anything else of the conversation. A report of a direct message hides nothing on its own: a moderator decides. For the most serious reports, the messages are kept under a legal hold, and we have not set an end date for it. The copy in a report is kept as the section on how long we keep it says.

_Durées des messages privés : 90 jours (réglage dm_retention_days, plancher 30), masqué par un modérateur 183 jours puis effacé (plus si appel ouvert), message retiré par son auteur : texte gardé 30 jours, demandes d'ami non acceptées 30 jours (cm_dm_purge, CM-DM01.sql et CM-DM02-same-answer.sql)._

> A direct message is deleted 90 days after it was sent, unless it is under a legal hold or a moderator hid it. When a moderator hides a direct message, its text is erased 183 days later, which is the time you have to appeal, and later if an appeal is still open then. When you unsend a message, it disappears for both people at once and its text is erased 30 days later, so that a report made just before it can still be checked. A friend request that was not accepted is deleted 30 days after it was answered, or after it was sent if nobody answered.

_Suppression du compte : texte, stickers et cartes effacés, réactions supprimées, l'autre personne garde une ligne vide (cm_dm_profiles_before_delete). La copie dans un signalement reste, comme pour les autres contenus._

> When your account is deleted, after the 7 days you have to change your mind, the text, stickers and cards of your direct messages are erased and your reactions are deleted. The other person keeps an empty line that names no one. The copy inside a report stays, as for any other content.

_Export : seulement ce que la personne a écrit, ses demandes d'ami et ses réglages, jamais les mots de l'autre (cm_dm_export, route me/export, avec le drapeau de chat)._

> The export of your community data includes the direct messages you wrote, your friend requests and your message settings. It never includes the words of the other person.

#### The community: photos on posts

_Titre de section._

_Dit ce que peut être la couverture d'un post : générée, bibliothèque, photo envoyée (AM05-covers.sql)._

> When you write a post, its cover can be a picture we generate, a photo from our library or a photo that you upload.

_Décrit le traitement de la photo : réencodage JPEG sur notre serveur (retire l'EXIF, donc le lieu), contrôle automatique de nudité sur notre serveur (nsfwjs, aucun tiers), refus : rien n'est gardé._

> Your photo is shrunk and saved again as a JPEG on our own server, which removes the data hidden in a photo, such as where it was taken. An automated tool on the same server then checks it for nudity. The check does not send your photo to any other service. A photo that the tool refuses is not stored, and we tell you only that the photo cannot be used.

_Décrit l'attente : le post paraît tout de suite avec la couverture générée, la photo attend dans un stockage privé, un modérateur décide, 72 heures sans réponse = jamais affichée, l'auteur peut la reprendre. "Can wait" est voulu : le code ne garde pas le fichier de certains comptes (point ouvert 14)._

> Your post is published at once with a generated cover. If your photo passes the check, it can wait in a private store, which only our server and our moderators can reach, until a moderator looks at it. It is shown only after a moderator approves it, and until then you see "Your photo is being reviewed". If nobody answers within 72 hours, the photo is never shown. You can take your photo back while it waits.

_Dit qu'un modérateur peut refuser, avec des motifs courants, sans dire lequel à l'auteur (motifs du code : personne, selfie, nudité, coordonnées, photo d'agence ou de presse, capture de clip, droits, autre)._

> A moderator can refuse a photo, for example because it shows someone who did not agree to it, shows contact details, or is a photo you may not have the right to share. We do not tell you which reason was chosen.

_Dit ce qui se passe à l'approbation : copie dans un stockage public, nom aléatoire, visible avec le post, ouvrable par quiconque a l'adresse du fichier._

> When a moderator approves a photo, it is copied to a public store, under a name made of random characters, and shown with your post. Anyone who can read the post can see it, and anyone who has the address of the file can open it.

_Dit comment les fichiers disparaissent : balayage toutes les heures (refus, retrait, délai dépassé, plus utilisée, post ou compte supprimé)._

> A photo that is refused, taken back, not reviewed in time or no longer used by a post is deleted from our storage by a sweep that runs every hour. The photo of a post that is deleted, or of an account that is deleted, is deleted in the same way.

_Dit ce que garde la ligne de chaque photo : compte, post, heure, résultat du contrôle, relecteur, motif, empreinte SHA-256 ; l'empreinte d'une photo refusée est gardée pour ne pas la reprendre ; aucune date de fin dans le code (point ouvert 15) ; le lien avec le compte est coupé à la suppression du compte._

> For each photo we keep a record: your account, the post, the time, the result of the automated check, who reviewed it and the reason of a refusal, and a code that identifies the file (a SHA-256 fingerprint). We keep the fingerprint of a refused photo so that the same photo is not accepted again. We have not set an end date for these records. When your account is deleted, the records lose their link to your account.

#### The community: live updates

_Titre de section._

_Dit que l'écran se met à jour en direct par Supabase Realtime (déjà cité comme hébergeur de la base) ; le chat est diffusé aux personnes du salon._

> The community updates your screen as things happen, through Supabase, which hosts our database. Chat messages are delivered live to the people in the room.

_Dit que pour un message privé le signal ne contient que des numéros, jamais le texte, sur un canal que seule la personne concernée écoute (lib/community/server/send.ts dmMessages ; cm_topic_ok)._

> For a direct message, our server sends only a signal made of numbers, the conversation and the message, never the text, on a channel that only the person it is for can listen to. Their screen then asks our server for the text.

## Paragraphes prévus, pas encore dans le code

_Alertes vers Discord (point ouvert 17). NON AFFICHÉ : aucun code n'envoie encore ces alertes. Le paragraphe n'est dans aucun module de texte et aucun test ne le lit. Il décrit le format fermé prévu : référence, motif, espace, salon, niveau, nombre, heure, et jamais un texte, un pseudo ou une image._

> When a report needs a moderator quickly, our team can receive an alert on a private channel of a chat service, Discord. The alert holds a reference number, the reason, the space, the level and the time. It never holds the text of a message, a username, a photo or any other personal data of a member.

## Point de contact DSA (déjà en ligne dès la fusion)

_Ce paragraphe n'est pas un brouillon : il est EN LIGNE sur les trois sites dès la fusion, sans aucun drapeau, dans la page Legal (composant DsaContact de app/(site)/legal/page.tsx, repris tel quel par les pages de OtakuQuiz et de Bunnyverse). Il attend l'accord écrit du propriétaire (CM-1b CMB3). Titre de la section : "Point of contact (Digital Services Act)". {site} et {email} sont remplis comme ci-dessus ; la seule adresse est celle que la page publie déjà sous Publisher._

> {site} has one point of contact for the authorities of the Member States, the European Commission and the European Board for Digital Services (article 11 of the Digital Services Act, Regulation (EU) 2022/2065), and for the people who use the service (article 12). It is the email address given above: {email}. You can write to us in English or in French.
