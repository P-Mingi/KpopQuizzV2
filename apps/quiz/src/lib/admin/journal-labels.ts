// AD-1: the journal keeps short codes (journal.ts); the screen says them in French. journal-labels.test.ts reads the code of every write
// and fails on one without its words here.
import { ROOM_LABELS } from './discord-rooms';

import type { TargetType } from './journal';

export const OTHER_ACTION = 'Autre action';

const EXACT: Readonly<Record<string, string>> = {
  'admin.code': 'Connexion au panel',
  'admin.enrol': 'Double vérification activée',
  'user.suspend': 'Compte suspendu',
  'user.lift': 'Suspension levée',
  'suspension.expired': 'Suspension terminée à son échéance',
  'user.ban': 'Compte banni',
  'user.unban': 'Compte débanni',
  'user.edit': 'Profil modifié',
  'user.export': 'Données du compte exportées',
  'queue.keep': 'Éléments gardés dans la file',
  'queue.remove': 'Éléments retirés de la file',
  'queue.undo': 'Annulation dans la file',
  'queue.keep.report': 'Signalement classé, contenu gardé',
  'queue.remove.report': 'Contenu signalé retiré',
  'queue.keep.group': 'Groupe validé',
  'queue.keep.hidden': 'Texte remis en ligne',
  'queue.remove.hidden': 'Texte laissé masqué',
  'queue.remove.suggestion': 'Suggestion refusée',
  'queue.undo.report': 'Annulation : signalement rouvert',
  'queue.undo.quiz': 'Annulation : quiz remis en ligne',
  'queue.undo.debate_vote': 'Annulation : commentaire remis en ligne',
  'queue.undo.group': 'Annulation : groupe de nouveau à valider',
  'queue.undo.hidden': 'Annulation : texte masqué remis dans la file',
  'queue.undo.suggestion': 'Annulation : suggestion rouverte',
  'quiz.edit': 'Quiz modifié',
  'quiz.difficulty': 'Difficulté d\'un quiz changée',
  'quiz.remove': 'Quiz retiré',
  'quiz.restore': 'Quiz remis en ligne',
  'quiz.image_upload': 'Image de quiz envoyée',
  'report.dismiss': 'Signalement classé',
  'community.restore': 'Texte masqué remis en ligne',
  'group.approve': 'Groupe validé',
  'group.merge': 'Groupes fusionnés',
  'group.delete': 'Groupe supprimé',
  'qotd.set': 'Quiz du jour choisi',
  'qotd.auto': 'Quiz du jour choisi automatiquement',
  'quiz_bank.edit': 'Banque de quiz : quiz modifié',
  'quiz_bank.delete': 'Banque de quiz : quiz supprimé',
  'quiz_bank.schedule': 'Banque de quiz : programmation',
  'blindtest.create': 'Blindtest créé',
  'song.add': 'Chanson ajoutée',
  'song.edit': 'Chanson modifiée',
  'song.delete': 'Chanson supprimée',
  'image.upload': 'Image envoyée',
  'image.import': 'Image importée',
  'image.focal': 'Cadrage d\'une image réglé',
  'image.delete': 'Image supprimée',
  'image.delete_non_free': 'Image non libre supprimée',
  'photo.save': 'Photo enregistrée',
  'photo.remove': 'Photo retirée',
  'asset.save': 'Visuel enregistré',
  'asset.retire': 'Visuel retiré',
  'asset.restore': 'Visuel rétabli',
  'notification.send': 'Notification envoyée',
  'comeback.add': 'Comeback ajouté',
  'comeback.edit': 'Comeback modifié',
  'comeback.delete': 'Comeback supprimé',
  'citation.add': 'Citation ajoutée',
  'citation.edit': 'Citation modifiée',
  'citation.delete': 'Citation supprimée',
  'mv.add': 'Clip suivi ajouté',
  'mv.edit': 'Clip suivi modifié',
  'mv.delete': 'Clip suivi supprimé',
  'gif.add': 'GIF bloqué ou mot ajouté',
  'gif.delete': 'Blocage de GIF retiré',
  'ai_visibility.add': 'Relevé de visibilité IA ajouté',
  'editorial.generate': 'Brouillons générés',
  'editorial.create': 'Brouillon créé',
  'editorial.edit': 'Brouillon modifié',
  'editorial.approve': 'Brouillon approuvé',
  'editorial.reject': 'Brouillon refusé',
  'editorial.quiz_import_quizzes': 'Quiz en brouillon importés',
  'editorial.quiz_approve_quizzes': 'Quiz en brouillon approuvés',
  'editorial.quiz_schedule_quizzes': 'Quiz en brouillon programmés',
  'editorial.quiz_close_review_batch': 'Lot de relecture fermé',
  'editorial.quiz_approve': 'Quiz en brouillon approuvé',
  'editorial.quiz_reject': 'Quiz en brouillon refusé',
  'editorial.quiz_edit': 'Quiz en brouillon modifié',
  'social.image': 'Réseaux : image ajoutée',
  'social.import': 'Réseaux : messages importés',
  'social.approve': 'Réseaux : message approuvé',
  'social.approve_all': 'Réseaux : tous les messages approuvés',
  'social.unapprove': 'Réseaux : approbation retirée',
  'social.withdraw': 'Réseaux : message retiré',
  'social.mark_posted': 'Réseaux : message marqué publié',
  'insta.upload': 'Instagram : image envoyée',
  'insta.move': 'Instagram : publication déplacée',
  'insta.reschedule': 'Instagram : publication reprogrammée',
  'insta.unschedule': 'Instagram : publication déprogrammée',
  'insta.approve': 'Instagram : publication approuvée',
  'insta.publish_now': 'Instagram : publication immédiate',
  'insta.reject': 'Instagram : publication refusée',
  'insta.restore': 'Instagram : publication rétablie',
  'insta.mark_hand': 'Instagram : publiée à la main',
  'insta.save_content': 'Instagram : contenu enregistré',
  'insta.attach_image': 'Instagram : image jointe',
  'insta.verify_asset': 'Instagram : image vérifiée',
  'insta.ai_draft': 'Instagram : brouillon proposé par l\'IA',
  'insta.accept_idea': 'Instagram : idée acceptée',
  'insta.dismiss_idea': 'Instagram : idée écartée',
  'insta.refresh_ideas': 'Instagram : idées renouvelées',
  'insta.set_paused': 'Instagram : pause changée',
  'insta.save_settings': 'Instagram : réglages enregistrés',
  'insta.save_slot': 'Instagram : créneau enregistré',
  'insta.delete_slot': 'Instagram : créneau supprimé',
  'insta.resolve_dispute': 'Instagram : désaccord tranché',
  'insta.set_controversy': 'Instagram : sujet sensible signalé',
  'cards.approve': 'Carte : photo approuvée',
  'cards.reject': 'Carte : photo refusée',
  'cards.remove': 'Carte : photo retirée',
  'cards.focal': 'Carte : cadrage réglé',
  'cards.parts': 'Carte : découpage réglé',
  'cards.lock': 'Carte : blocage réglé',
  'cards.age_locks': 'Carte : blocages d\'âge appliqués',
  'cards.rebuild': 'Cartes : catalogue reconstruit',
  'cards.append': 'Cartes : catalogue complété',
  'cards.close_report': 'Carte : signalement fermé',
  'verse.override': 'Wiki : correction enregistrée',
  'verse.override_delete': 'Wiki : correction retirée',
  'verse.album_keep': 'Wiki : album gardé',
  'verse.album_drop': 'Wiki : album supprimé',
  'verse.idol_activate': 'Wiki : membre publié',
  'verse.idol_keep_hidden': 'Wiki : membre laissé masqué',
  'verse.idol_reject': 'Wiki : membre refusé',
  'verse.refresh_group': 'Wiki : groupe actualisé',
  'verse.stage': 'Wiki : réglage d\'un espace',
  'verse_term.add': 'Terme interdit ajouté',
  'verse_term.delete': 'Terme interdit retiré',
  'run.qotd_publish': 'Lancement à la main : quiz du jour',
  'run.pulse_generate': 'Lancement à la main : Pulse',
  'run.spotify_snapshot': 'Lancement à la main : relevé Spotify',
  'run.mv_snapshot': 'Lancement à la main : relevé des clips',
  'run.verse_role_decay': 'Lancement à la main : rôles du wiki',
  'run.verse_refresh': 'Lancement à la main : actualisation du wiki',
};

/** community.<first part of the path>.<method>, a dash of the path written as an underscore by the journal. */
const COMMUNITY: Readonly<Record<string, string>> = {
  spaces: 'espaces', proposals: 'propositions', staff: 'équipe', applications: 'candidatures', space_proposals: 'demandes d\'espace',
  filters: 'filtres', automod: 'modération automatique', links: 'liens autorisés', escalations: 'cas graves', invites: 'invitations', duty: 'permanences',
};

/** Own keys only: 'constructor' is no code of ours. */
const pick = (words: Readonly<Record<string, string>>, key: string): string | undefined => (Object.hasOwn(words, key) ? words[key] : undefined);
const room = (key: string): string => pick(ROOM_LABELS, key) ?? 'salon inconnu';

export function actionLabel(action: string): string {
  const exact = pick(EXACT, action);
  if (exact) return exact;
  const [family, second, third, fourth] = action.split('.');
  if (family === 'discord' && second === 'switch' && fourth) return `Alertes Discord ${third === 'on' ? 'activées' : 'coupées'} : ${room(fourth)}`;
  if (family === 'discord' && second === 'test' && third) return `Test Discord : ${room(third)}`;
  const area = family === 'community' && second ? pick(COMMUNITY, second) : undefined;
  if (area) return `Communauté : ${area}${third === 'delete' ? ' (retrait)' : ''}`;
  return OTHER_ACTION;
}

const TARGETS: Readonly<Record<TargetType, string>> = {
  user: 'joueur', quiz: 'quiz', report: 'signalement', quiz_bank: 'quiz de la banque', song: 'chanson', game: 'jeu', post: 'message',
  group: 'groupe', draft: 'brouillon', comeback: 'comeback', mv: 'clip', citation: 'citation', album: 'album', idol: 'membre', hidden: 'texte masqué',
  insta_post: 'publication', insta_idea: 'idée', insta_slot: 'créneau', insta_asset: 'image', term: 'terme', asset: 'visuel', suggestion: 'suggestion', debate_vote: 'commentaire',
};

export const targetLabel = (type: string): string => pick(TARGETS, type) ?? 'élément';
