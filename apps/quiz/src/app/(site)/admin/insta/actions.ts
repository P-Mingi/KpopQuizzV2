'use server';

// INSTA-1 lane C: every mutation of the panel. Each action re-checks the flag and the admin lock (gate.ts), validates its own input, writes through lane A's store,
// and answers a French sentence. Nothing here calls Meta: "Publier maintenant" only approves the post with scheduled_at = now, the publish cron does the rest.
import { logAdminAction } from '@/lib/admin/journal';
import { randomUUID } from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';

import { COLORS, AUTO_ALLOWED, MAX_HASHTAGS, TEMPLATES } from '@/lib/insta/contract';
import { aiDraftsOn, aiMonthlyCap } from '@/lib/insta/flags';
import { resolveGatewayAuth } from '@/lib/insta/ai/auth';
import { draftFailureMessage, runDraft } from '@/lib/insta/ai/draft';
import { composeCaption, hashtagsOf } from '@/lib/insta/compose';
import { imageCreditOf } from '@/lib/insta/compose/photo';
import { FORBIDDEN_TEXT } from '@/lib/insta/render/guards';
import { refreshIdeas } from '@/lib/insta/ideas';
import {
  aiSpendThisMonth, approvePost, deleteSlot, editPost, getPost, getSettings, insertPost, listAssets, listIdeas, listPosts, listSlots, logRun, markPublishedByHand, patchPost, rejectPost,
  saveSlot, setAssetVerified, setIdeaStatus, transitionPost, updateSettings,
} from '@/lib/insta/store';
import { instantLabel, nextFreeSlot, placementError, slotInstant, startOfWeekUtc } from '@/components/admin/insta/week';

import { done, refused } from './action-types';
import { actionGate } from './gate';
import { captionProblem, checkReady, formatFor, modeFor, storeMedia, withCreditLine, withoutCreditLine } from './logic';

import type { JournalEntry } from '@/lib/admin/journal';
import type { ArticlePayload, ExplainerPayload, PostPayload, QuizColor } from '@/lib/insta/contract';
import type { InstaPostRow, InstaSlotRow } from '@/lib/insta/rows';
import type { Db } from '@/lib/insta/store';
import type { ActionState } from './action-types';

type Ctx = { adminId: string; db: Db };

// ---------- plumbing ----------

const str = (fd: FormData, k: string, max = 2000): string => String(fd.get(k) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const int = (fd: FormData, k: string): number | null => {
  const v = Number(fd.get(k));
  return Number.isInteger(v) && v > 0 ? v : null;
};
const on = (fd: FormData, k: string): boolean => fd.get(k) === 'on' || fd.get(k) === 'true' || fd.get(k) === '1';

async function guarded(what: JournalEntry, fn: (c: Ctx) => Promise<ActionState>): Promise<ActionState> {
  const g = await actionGate();
  if (!g.ok) return refused(g.message);
  try {
    const r = await fn({ adminId: g.adminId, db: g.db });
    if (r.ok) {
      await logAdminAction(g.adminId, what);
      revalidatePath('/admin/insta', 'layout');
    }
    return r;
  } catch (e) {
    unstable_rethrow(e);
    console.error('[insta panel] action failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    return refused('Erreur inattendue : le panneau n\'a rien modifié de plus. Réessayez.');
  }
}

async function audit(db: Db, action: string, postId: number | null, detail: Record<string, unknown> = {}, outcome: 'ok' | 'skip' = 'ok'): Promise<void> {
  await logRun(db, { runId: randomUUID(), kind: 'admin', outcome, postId, detail: { action, ...detail } });
}

const NOT_FOUND = refused('Ce post n\'existe plus.');

// ---------- placing a post on a time ----------

async function othersAround(db: Db, post: InstaPostRow, at: Date): Promise<InstaPostRow[]> {
  const from = new Date(at.getTime() - 2 * 86_400_000).toISOString();
  const to = new Date(at.getTime() + 2 * 86_400_000).toISOString();
  return listPosts(db, { status: ['scheduled', 'published', 'published_by_hand'], lane: post.lane, from, to, limit: 200 });
}

async function placePost(c: Ctx, post: InstaPostRow, at: Date, slotId: number | null, allowPast = false): Promise<ActionState> {
  const settings = await getSettings(c.db);
  const err = placementError({ postId: post.id, lane: post.lane, at, now: new Date(), others: await othersAround(c.db, post, at), caps: settings.caps, allowPast });
  if (err) return refused(err);
  const iso = at.toISOString();
  let row: InstaPostRow | null;
  try {
    if (post.status === 'scheduled') row = await patchPost(c.db, post.id, ['scheduled'], { scheduled_at: iso, slot_id: slotId });
    else if (post.status === 'failed') row = await transitionPost(c.db, post.id, ['failed'], 'scheduled', { scheduled_at: iso, slot_id: slotId, ig_container_id: null, ig_child_ids: [], attempts: 0, next_attempt_at: null, last_error: null, claim_token: null, claimed_at: null });
    else if (post.status === 'draft' || post.status === 'to_approve') row = await patchPost(c.db, post.id, ['draft', 'to_approve'], { scheduled_at: iso, slot_id: slotId });
    else return refused('Ce post ne peut plus être déplacé.');
  } catch (e) {
    if (/duplicate|23505/i.test(e instanceof Error ? e.message : '')) return refused('Ce créneau est déjà pris par un autre post.');
    throw e;
  }
  if (!row) return refused('Le post a changé entre-temps : rechargez la page.');
  await audit(c.db, 'move', post.id, { slotId });
  return done(`Déplacé : ${instantLabel(at)}.`);
}

/** Calendar: a card dropped on a slot (postId, slotId, at = ISO instant of that slot), or the "Déplacer" form (postId, target = "slotId|ISO instant"). */
export async function moveAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.move', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    const target = str(fd, 'target', 60).split('|');
    const slotId = target.length === 2 ? (Number.isInteger(Number(target[0])) && Number(target[0]) > 0 ? Number(target[0]) : null) : int(fd, 'slotId');
    const at = new Date(target.length === 2 ? target[1]! : str(fd, 'at', 40));
    if (id === null || slotId === null || Number.isNaN(at.getTime())) return refused('Créneau ou post invalide.');
    const post = await getPost(c.db, id);
    if (!post) return NOT_FOUND;
    const slot = (await listSlots(c.db)).find((s) => s.id === slotId);
    if (!slot || !slot.enabled) return refused('Ce créneau n\'existe plus.');
    if (slot.lane !== post.lane) return refused(`Un post ${post.lane === 'feed' ? 'feed' : 'Story'} ne va pas dans un créneau ${slot.lane === 'feed' ? 'feed' : 'Story'}.`);
    const real = slotInstant(startOfWeekUtc(at), slot);
    if (real.getTime() !== at.getTime()) return refused('Ce créneau ne tombe pas à cette heure.');
    return placePost(c, post, at, slotId);
  });
}

/** "Reprogrammer": a free date and time in UTC (field whenUtc, "YYYY-MM-DDTHH:MM"). */
export async function rescheduleAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.reschedule', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    const when = str(fd, 'whenUtc', 20);
    if (id === null || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return refused('Date invalide (format attendu : jour et heure UTC).');
    const at = new Date(`${when}:00Z`);
    if (Number.isNaN(at.getTime())) return refused('Date invalide.');
    const post = await getPost(c.db, id);
    if (!post) return NOT_FOUND;
    const slot = (await listSlots(c.db)).find((s) => s.enabled && s.lane === post.lane && slotInstant(startOfWeekUtc(at), s).getTime() === at.getTime());
    return placePost(c, post, at, slot?.id ?? null);
  });
}

// ---------- approve, publish now ----------

async function approveAt(c: Ctx, post: InstaPostRow, reviewed: boolean, when: 'slot' | 'now'): Promise<ActionState> {
  if (post.status === 'scheduled' && post.media_ready) {
    if (when === 'now') return placePost(c, post, new Date(), null, true);
    return refused('Ce post est déjà approuvé et programmé.');
  }
  if (post.status !== 'draft' && post.status !== 'to_approve') return refused('Seuls un brouillon ou un post à approuver peuvent être approuvés.');
  const ready = await checkReady(c.db, post, reviewed);
  if (ready.problems.length > 0) return refused(ready.problems.join('\n'));
  const mode = modeFor(post);
  const settings = await getSettings(c.db);
  const now = new Date();
  const slots = await listSlots(c.db);
  const others = await listPosts(c.db, { status: ['scheduled', 'published', 'published_by_hand'], lane: post.lane, from: new Date(now.getTime() - 2 * 86_400_000).toISOString(), to: new Date(now.getTime() + 30 * 86_400_000).toISOString(), limit: 500 });
  let at: Date;
  let slotId: number | null = null;
  if (when === 'now') {
    at = new Date(Math.floor(now.getTime() / 1000) * 1000);
    const err = placementError({ postId: post.id, lane: post.lane, at, now, others, caps: settings.caps, allowPast: true });
    if (err) return refused(err);
  } else if (post.scheduled_at && Date.parse(post.scheduled_at) > now.getTime() && placementError({ postId: post.id, lane: post.lane, at: new Date(post.scheduled_at), now, others, caps: settings.caps }) === null) {
    at = new Date(post.scheduled_at);
    slotId = post.slot_id;
  } else {
    const next = nextFreeSlot({ post: { id: post.id, type: post.post_type, lane: post.lane }, slots, others, caps: settings.caps, now });
    if (!next) return refused('Aucun créneau libre dans les 4 prochaines semaines : ajoutez un créneau dans Réglages.');
    at = next.at;
    slotId = next.slotId;
  }
  // A one-slide "carousel" (the article cover) goes out as a single image: Meta refuses a carousel of one.
  const format = formatFor(post.format, ready.slides.length);
  // The one media path: the approved slides are rendered and stored NOW, with their hash. The publisher sends these files and renders nothing.
  const media = mode === 'api' ? await storeMedia(c.db, { ...post, format }) : [];
  const patch = { media, media_ready: true, publish_mode: mode, slot_id: slotId, format, ig_container_id: null, ig_child_ids: [], attempts: 0, next_attempt_at: null, last_error: null };
  const staged = post.status === 'draft' ? await transitionPost(c.db, post.id, ['draft'], 'to_approve', patch) : await patchPost(c.db, post.id, ['to_approve'], patch);
  if (!staged) return refused('Le post a changé entre-temps : rechargez la page.');
  let row: InstaPostRow | null;
  try {
    row = await approvePost(c.db, post.id, c.adminId, at.toISOString());
  } catch (e) {
    if (/duplicate|23505/i.test(e instanceof Error ? e.message : '')) return refused('Ce créneau est déjà pris par un autre post.');
    throw e;
  }
  if (!row) return refused('Le post a changé entre-temps : rechargez la page.');
  await audit(c.db, when === 'now' ? 'publish_now' : 'approve', post.id, { mode, slotId });
  const tail = mode === 'manual' ? ' Ce post se poste à la main depuis l\'app : téléchargez le kit ou l\'export Canva, puis « Marquer publié à la main ».' : settings.dry_run ? ' Essai à blanc : rien n\'est envoyé à Meta pour l\'instant.' : '';
  return done(`${when === 'now' ? 'Programmé pour maintenant' : 'Approuvé'} : ${instantLabel(at)}.${tail}`);
}

export async function approveAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.approve', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const post = await getPost(c.db, id);
    return post ? approveAt(c, post, on(fd, 'reviewed'), 'slot') : NOT_FOUND;
  });
}

/** "Publier maintenant": approved with scheduled_at = now. The publish cron (lane D) does the rest; the panel never calls Meta. */
export async function publishNowAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.publish_now', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    if (!on(fd, 'confirm')) return refused('Cochez la case pour confirmer la publication immédiate.');
    const post = await getPost(c.db, id);
    if (!post) return NOT_FOUND;
    if (modeFor(post) === 'manual') return refused('Ce post se poste à la main : utilisez le kit ou l\'export Canva.');
    return approveAt(c, post, on(fd, 'reviewed'), 'now');
  });
}

export async function rejectAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.reject', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const row = await rejectPost(c.db, id, str(fd, 'reason', 200) || 'rejeté');
    if (!row) return refused('Ce post ne peut plus être rejeté.');
    await audit(c.db, 'reject', id);
    return done('Post rejeté.');
  });
}

export async function restoreAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.restore', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const row = await transitionPost(c.db, id, ['rejected'], 'draft', { rejected_reason: null });
    if (!row) return refused('Ce post ne peut pas être restauré.');
    await audit(c.db, 'restore', id);
    return done('Post remis en brouillon.');
  });
}

/** "Retirer du créneau": back to "à approuver", the approval cleared. */
export async function unscheduleAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.unschedule', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const row = await transitionPost(c.db, id, ['scheduled'], 'to_approve', { scheduled_at: null, slot_id: null, approved_by: null, approved_at: null, claim_token: null, claimed_at: null, ig_container_id: null, ig_child_ids: [], attempts: 0, next_attempt_at: null, last_error: null });
    if (!row) return refused('Ce post n\'est plus programmé.');
    await audit(c.db, 'unschedule', id);
    return done('Retiré du créneau : il repasse dans « À approuver ».');
  });
}

export async function markHandAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.mark_hand', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const link = str(fd, 'permalink', 300);
    let permalink: string | null = null;
    if (link !== '') {
      try {
        const u = new URL(link);
        if (u.protocol !== 'https:' || !/(^|\.)instagram\.com$/.test(u.hostname)) throw new Error('host');
        permalink = u.toString();
      } catch {
        return refused('Le lien doit être une adresse https://www.instagram.com/... (ou laissez vide).');
      }
    }
    const row = await markPublishedByHand(c.db, id, permalink);
    if (!row) return refused('Ce post ne peut pas être marqué publié (déjà publié, rejeté, ou statut inattendu).');
    await audit(c.db, 'mark_hand', id);
    return done('Marqué « publié à la main ».');
  });
}

// ---------- editing ----------

function textProblem(label: string, value: string, max: number): string | null {
  if (value.length > max) return `${label} : ${max} caractères au maximum.`;
  if (FORBIDDEN_TEXT.test(value)) return `${label} : pas de tiret long, de demi-cadratin, de points de suspension ni d'emoji.`;
  return null;
}

/** Saves the caption, the template, the colour and the text fields of the post. Any edit sends it back to "Brouillon" with its approval cleared. */
export async function saveContentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.save_content', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const post = await getPost(c.db, id);
    if (!post) return NOT_FOUND;
    if (post.status === 'published' || post.status === 'published_by_hand' || post.status === 'rejected') return refused('Ce post ne peut plus être modifié.');

    let payload = post.payload as PostPayload;
    const problems: string[] = [];
    if (payload.type === 'article') {
      const title = str(fd, 'title', 200).replace(/\s+/g, ' ');
      const summary = str(fd, 'summary', 600).split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
      const tag = str(fd, 'tag', 40).toUpperCase();
      const sourceName = str(fd, 'sourceName', 80);
      const sourceDate = str(fd, 'sourceDate', 30);
      const hubPath = str(fd, 'hubPath', 80);
      for (const p of [textProblem('Titre', title, 60), textProblem('Résumé', summary, 400), textProblem('Étiquette', tag, 24), textProblem('Nom de la source', sourceName, 60), textProblem('Date de la source', sourceDate, 20)]) if (p) problems.push(p);
      if (summary.split('\n').length > 4) problems.push('Résumé : 4 lignes au maximum.');
      if (hubPath !== '' && !/^[a-z0-9.\-/]+$/i.test(hubPath)) problems.push('Chemin : lettres, chiffres, points, tirets et barres seulement (par exemple kpopquiz.org/illit-quiz).');
      payload = { ...payload, title, summary, tag: tag || payload.tag, source: { ...payload.source, name: sourceName || payload.source.name, dateLabel: sourceDate }, hubPath: hubPath || payload.hubPath };
    } else if (payload.type === 'explainer') {
      const topic = str(fd, 'topic', 80);
      const p = textProblem('Sujet', topic, 80);
      if (p) problems.push(p);
      // The slides the owner writes (up to 4 blocks): heading, body, and the optional tip and example title of the inner board. A scheduler draft has none.
      const old = (post.payload as ExplainerPayload).slides;
      const slides: ExplainerPayload['slides'][number][] = [];
      if (fd.has('s1_heading')) {
        for (let n = 1; n <= 4; n += 1) {
          const heading = str(fd, `s${n}_heading`, 60).replace(/\s+/g, ' ');
          if (heading === '') continue;
          const body = str(fd, `s${n}_body`, 300).replace(/\s+/g, ' ');
          const tip = str(fd, `s${n}_tip`, 120).replace(/\s+/g, ' ');
          const exampleTitle = str(fd, `s${n}_example`, 60).replace(/\s+/g, ' ');
          for (const q of [textProblem(`Slide ${n}, titre`, heading, 60), textProblem(`Slide ${n}, texte`, body, 300), textProblem(`Slide ${n}, astuce`, tip, 120), textProblem(`Slide ${n}, exemple`, exampleTitle, 60)]) if (q) problems.push(q);
          if (body === '') problems.push(`Slide ${n} : le texte est vide.`);
          const before = old[n - 1];
          slides.push({ heading, body, source: before?.source ?? null, ...(before?.cells ? { cells: before.cells } : {}), ...(before?.cellsNote ? { cellsNote: before.cellsNote } : {}), ...(tip ? { tip } : {}), ...(exampleTitle ? { exampleTitle } : {}) });
        }
      }
      payload = { ...payload, topic: topic || payload.topic, slides: fd.has('s1_heading') ? slides : old };
    }
    if (problems.length > 0) return refused(problems.join('\n'));

    const template = str(fd, 'template', 40) || post.template || TEMPLATES[post.post_type][0]!;
    const drawn = post.post_type === 'birthday' ? TEMPLATES.birthday.slice(0, 1) : TEMPLATES[post.post_type];
    if (!(drawn as readonly string[]).includes(template)) return refused(post.post_type === 'birthday' ? 'Seul le gabarit bday-2 est dessiné.' : 'Gabarit inconnu pour ce type de post.');
    const color = str(fd, 'color', 10);
    if (post.post_type === 'quiz' && !(COLORS as readonly string[]).includes(color)) return refused('Couleur inconnue.');
    const wanted = str(fd, 'publishMode', 10);
    if (wanted !== '' && wanted !== 'api' && wanted !== 'manual') return refused('Mode de publication inconnu.');

    const next = { ...post, payload, template, color: post.post_type === 'quiz' ? (color as QuizColor) : post.color, publish_mode: (wanted || post.publish_mode) as 'api' | 'manual' };
    next.publish_mode = modeFor(next);
    let caption = str(fd, 'caption', 2400);
    if (on(fd, 'regen') || caption === '') {
      const credit = (payload as { image?: { creditLine?: string } | null; photo?: { creditLine?: string } | null });
      try {
        caption = composeCaption(next, credit.image?.creditLine ?? credit.photo?.creditLine ?? null).text;
      } catch {
        return refused('La légende par défaut ne peut pas être composée : complétez d\'abord le titre et le résumé, ou écrivez la légende à la main.');
      }
    }
    const cp = captionProblem(next, caption);
    if (cp) return refused(cp);
    const tags = hashtagsOf(caption);
    if (tags.length > MAX_HASHTAGS) return refused(`Trop de hashtags : ${MAX_HASHTAGS} au maximum.`);

    const row = await editPost(c.db, id, { caption, hashtags: tags, template, color: next.color, payload, publish_mode: next.publish_mode });
    if (!row) return refused('Le post a changé entre-temps : rechargez la page.');
    await audit(c.db, 'edit', id);
    return done('Enregistré. Le post est repassé en « Brouillon » : approuvez-le de nouveau.');
  });
}

/** The image slot: pick a verified asset, or remove it (assetId empty). */
export async function attachImageAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.attach_image', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const post = await getPost(c.db, id);
    if (!post) return NOT_FOUND;
    const key = post.post_type === 'birthday' ? 'photo' : post.post_type === 'article' || post.post_type === 'explainer' ? 'image' : null;
    if (key === null) return refused('Ce type de post n\'a pas d\'emplacement image.');
    const old = (post.payload as Record<string, { creditLine?: string } | null>)[key]?.creditLine ?? '';
    const assetId = int(fd, 'assetId');
    let credit = null as ReturnType<typeof imageCreditOf> | null;
    if (assetId !== null) {
      const asset = (await listAssets(c.db)).find((a) => a.id === assetId);
      if (!asset) return refused('Image introuvable.');
      try {
        credit = imageCreditOf(asset);
      } catch (e) {
        return refused(e instanceof Error && 'code' in e && (e as { code: string }).code === 'asset_unverified' ? 'Cochez d\'abord « vérifié » sur cette image (auteur et licence contrôlés).' : 'Cette image ne passe pas la garde des droits (adulte, auteur, licence, pas de CC BY-SA sous texte).');
      }
    }
    const payload = { ...(post.payload as object), [key]: credit } as unknown as PostPayload;
    let caption = withoutCreditLine(post.caption, old);
    if (credit) caption = withCreditLine(caption, credit.creditLine);
    const mode = modeFor({ ...post, payload, publish_mode: credit && post.post_type !== 'birthday' ? 'api' : post.publish_mode });
    const row = await editPost(c.db, id, { payload, caption, hashtags: hashtagsOf(caption), publish_mode: mode, asset_id: credit ? credit.assetId : null });
    if (!row) return refused('Le post a changé entre-temps : rechargez la page.');
    await audit(c.db, credit ? 'attach_image' : 'detach_image', id, { assetId: credit?.assetId ?? null });
    return done(credit ? 'Image placée. Le post est repassé en « Brouillon ».' : 'Image retirée.');
  });
}

export async function verifyAssetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.verify_asset', type: 'insta_asset', id: fd.get('assetId') }, async (c) => {
    const id = int(fd, 'assetId');
    if (id === null) return refused('Image invalide.');
    const asset = (await listAssets(c.db)).find((a) => a.id === id);
    if (!asset) return refused('Image introuvable.');
    const verified = on(fd, 'verified');
    if (verified && ((asset.author ?? '').trim() === '' || asset.licence === null || (asset.kind === 'commons' && !asset.source_url) || !asset.subject_adult)) {
      return refused('Impossible : il faut un auteur, une licence, le lien Commons (photo Commons) et la case « sujet adulte ».');
    }
    await setAssetVerified(c.db, id, verified, c.adminId);
    await audit(c.db, verified ? 'verify_asset' : 'unverify_asset', null, { assetId: id });
    return done(verified ? 'Image marquée « vérifiée ».' : 'Image marquée « non vérifiée ».');
  });
}

// ---------- AI draft ----------

export async function aiDraftAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.ai_draft', type: 'insta_post', id: fd.get('postId') }, async (c) => {
    if (!aiDraftsOn()) return refused('Les brouillons IA sont désactivés (INSTA_AI_DRAFTS).');
    const id = int(fd, 'postId');
    if (id === null) return NOT_FOUND;
    const post = await getPost(c.db, id);
    if (!post || post.post_type !== 'article') return refused('Le brouillon IA ne concerne que les articles.');
    if (post.status === 'published' || post.status === 'published_by_hand' || post.status === 'rejected') return refused('Ce post ne peut plus être modifié.');
    const auth = resolveGatewayAuth(process.env, (await headers()).get('x-vercel-oidc-token'));
    const cap = aiMonthlyCap();
    const r = await runDraft(
      { db: c.db, post: (url, init) => fetch(url, { ...init, cache: 'no-store' }), auth, ...(process.env.INSTA_AI_MODEL ? { model: process.env.INSTA_AI_MODEL } : {}), runId: randomUUID(), postId: id, cap },
      { title: str(fd, 'sourceTitle', 300), lede: str(fd, 'lede', 800), link: str(fd, 'link', 500) },
    );
    if (!r.ok) {
      if (r.costUsd > 0) revalidatePath('/admin/insta', 'layout');
      return refused(draftFailureMessage(r, cap, r.reason === 'cap_reached' ? await aiSpendThisMonth(c.db) : undefined));
    }
    const payload: ArticlePayload = { ...(post.payload as ArticlePayload), title: r.title, summary: r.summary, draftedBy: 'ai' };
    let caption = post.caption;
    try { caption = composeCaption({ ...post, payload }, payload.image?.creditLine ?? null).text; } catch { /* keep the old caption; the owner writes it */ }
    const row = await editPost(c.db, id, { payload, caption, hashtags: hashtagsOf(caption) });
    if (!row) return refused('Le post a changé entre-temps : rechargez la page.');
    return done(`Brouillon IA placé (coût estimé ${r.costUsd.toFixed(4)} USD). Relisez et corrigez le titre et le résumé : rien n'est publié sans votre relecture.`);
  });
}

// ---------- ideas ----------

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SOURCE_NAME = { yg_life_rss: 'YG Life', hello82_atom: 'hello82' } as const;

export async function acceptIdeaAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let target: number | null = null;
  const res = await guarded({ action: 'insta.accept_idea', type: 'insta_idea', id: fd.get('ideaId') }, async (c) => {
    const id = int(fd, 'ideaId');
    if (id === null) return refused('Idée invalide.');
    const idea = (await listIdeas(c.db, 'new', 500)).find((i) => i.id === id);
    if (!idea) return refused('Cette idée n\'est plus à traiter.');
    const d = idea.source_date ? new Date(idea.source_date) : null;
    const name = idea.source === 'gdelt' ? new URL(idea.source_url).hostname.replace(/^www\./, '') : SOURCE_NAME[idea.source];
    const payload: ArticlePayload = {
      type: 'article', title: '', summary: '', tag: 'NEWS', source: { name, url: idea.source_url, dateLabel: d ? `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '' },
      hubLine: null, hubPath: 'kpopquiz.org', image: null, draftedBy: 'owner',
    };
    const post = await insertPost(c.db, { dedupe_key: `article:idea:${idea.id}`, post_type: 'article', format: 'single', template: 'news-2-bunnypop', payload, caption: '', hashtags: [], publish_mode: 'manual', idea_id: idea.id, status: 'draft', created_by: c.adminId });
    if (!post) return refused('Un brouillon existe déjà pour cette idée.');
    await setIdeaStatus(c.db, idea.id, 'accepted', post.id);
    await audit(c.db, 'accept_idea', post.id, { ideaId: idea.id });
    target = post.id;
    return done('Brouillon créé.');
  });
  if (res.ok && target !== null) redirect(`/admin/insta/p/${target}`);
  return res;
}

export async function dismissIdeaAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.dismiss_idea', type: 'insta_idea', id: fd.get('ideaId') }, async (c) => {
    const id = int(fd, 'ideaId');
    if (id === null) return refused('Idée invalide.');
    await setIdeaStatus(c.db, id, 'dismissed');
    return done('Idée écartée.');
  });
}

export async function refreshIdeasAction(): Promise<ActionState> {
  return guarded({ action: 'insta.refresh_ideas' }, async (c) => {
    const r = await refreshIdeas(c.db, (url, init) => fetch(url, { ...init, cache: 'no-store' }), new Date(), randomUUID());
    const read = Object.values(r.read).reduce((a, b) => a + b, 0);
    return r.errors.length > 0 && read === 0 ? refused(`Aucun flux n'a répondu (${r.errors.join(', ')}).`) : done(`${r.added} nouvelle(s) idée(s) sur ${read} lues.${r.errors.length > 0 ? ` Flux en erreur : ${r.errors.join(', ')}.` : ''}`);
  });
}

// ---------- settings ----------

export async function setPausedAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.set_paused' }, async (c) => {
    const paused = fd.get('paused') === 'true';
    await updateSettings(c.db, { paused, paused_reason: paused ? str(fd, 'reason', 200) || 'pause depuis le panneau' : null, updated_by: c.adminId });
    await audit(c.db, paused ? 'pause' : 'resume', null);
    return done(paused ? 'Tout est en pause : plus rien ne part.' : 'Pause levée : les posts approuvés repartent à leur heure.');
  });
}

export async function saveSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.save_settings' }, async (c) => {
    const feed = Number(fd.get('feedPerDay'));
    const story = Number(fd.get('storyPerDay'));
    const gap = Number(fd.get('minGapHours'));
    if (![feed, story, gap].every((n) => Number.isInteger(n) && n >= 0)) return refused('Les plafonds sont des nombres entiers.');
    if (feed > 2 || story > 5) return refused('Plafonds de Meta : 2 posts feed et 5 Stories par jour au maximum.');
    if (gap > 24) return refused('Écart minimum : 24 h au maximum.');
    const dry = on(fd, 'dryRun');
    const before = await getSettings(c.db);
    if (before.dry_run && !dry && !on(fd, 'confirmLive')) return refused('Pour sortir de l\'essai à blanc, cochez « Je comprends que les posts approuvés partiront pour de vrai » (et INSTA_DRY_RUN=0 doit aussi être posé dans Vercel).');
    const tpl = str(fd, 'birthdayTemplate', 10);
    // Only bday-2 ("Sober pink field") is drawn: another choice would silently post bday-2 anyway.
    if (tpl !== 'bday-2') return refused('Seul le gabarit bday-2 est dessiné : choisissez bday-2.');
    const auto: Record<string, boolean> = {};
    for (const t of AUTO_ALLOWED) auto[t] = on(fd, `auto_${t}`);
    const autoFrom = str(fd, 'autoFrom', 10);
    if (Object.values(auto).some(Boolean)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(autoFrom)) return refused('Pour passer un type en automatique, donnez la date de début.');
    }
    await updateSettings(c.db, {
      dry_run: dry, caps: { feed_per_day: feed, story_per_day: story, min_gap_hours: gap }, auto_types: auto, auto_from: Object.values(auto).some(Boolean) ? `${autoFrom}T00:00:00Z` : null,
      birthday_template: 'bday-2', updated_by: c.adminId,
    });
    await audit(c.db, 'settings', null, { dry, feed, story, gap, auto });
    return done('Réglages enregistrés.');
  });
}

export async function saveSlotAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.save_slot', type: 'insta_slot', id: fd.get('slotId') }, async (c) => {
    const weekday = Number(fd.get('weekday'));
    const time = str(fd, 'timeUtc', 5);
    const lane = str(fd, 'lane', 5);
    const type = str(fd, 'postType', 12);
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || (lane !== 'feed' && lane !== 'story')) return refused('Créneau invalide (jour 1 à 7, heure HH:MM en UTC, feed ou story).');
    const slot: Omit<InstaSlotRow, 'id'> & { id?: number } = { weekday, time_utc: time, lane, post_type: type === '' ? null : (type as InstaSlotRow['post_type']), label: str(fd, 'label', 40) || null, enabled: on(fd, 'enabled') };
    const id = int(fd, 'slotId');
    if (id !== null) slot.id = id;
    await saveSlot(c.db, slot);
    await audit(c.db, 'save_slot', null);
    return done('Créneau enregistré.');
  });
}

export async function deleteSlotAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.delete_slot', type: 'insta_slot', id: fd.get('slotId') }, async (c) => {
    const id = int(fd, 'slotId');
    if (id === null) return refused('Créneau invalide.');
    await deleteSlot(c.db, id);
    await audit(c.db, 'delete_slot', null);
    return done('Créneau supprimé.');
  });
}

// ---------- birthdays (the closed table; no date is ever returned) ----------

type SourceChoice = 'wikidata' | 'musicbrainz';

export async function resolveDisputeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.resolve_dispute', type: 'idol', id: fd.get('idolId') }, async (c) => {
    const idol = int(fd, 'idolId');
    const source = str(fd, 'source', 12) as SourceChoice;
    if (idol === null || (source !== 'wikidata' && source !== 'musicbrainz')) return refused('Choix invalide.');
    const { data, error } = await c.db.from('idol_birth_facts').select('wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision, minor_at_check, deceased').eq('idol_id', idol).maybeSingle();
    if (error || !data) return refused('Ligne introuvable (le SQL 002 est-il appliqué ?).');
    const row = data as { wikidata_birth_date: string | null; wikidata_precision: number | null; musicbrainz_birth_date: string | null; musicbrainz_precision: number | null; minor_at_check: boolean; deceased: boolean };
    if (row.minor_at_check) return refused('Une personne mineure n\'est jamais arbitrée ni utilisée.');
    if (row.deceased) return refused('Une personne décédée n\'est jamais utilisée.');
    const chosen = source === 'wikidata' ? { d: row.wikidata_birth_date, p: row.wikidata_precision } : { d: row.musicbrainz_birth_date, p: row.musicbrainz_precision };
    if (!chosen.d || chosen.p !== 11) return refused('Cette source n\'a pas de date complète (jour précis).');
    const { error: upErr } = await c.db.from('idol_birth_facts').update({ birth_date: chosen.d, resolution: 'owner', resolved_by: c.adminId, resolved_at: new Date().toISOString(), status: 'verified', needs_review: false, review_reason: null }).eq('idol_id', idol);
    if (upErr) return refused('L\'enregistrement a échoué.');
    await audit(c.db, 'resolve_birthday', null, { idolId: idol, source });
    return done('Litige tranché.');
  });
}

export async function setControversyAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'insta.set_controversy', type: 'idol', id: fd.get('idolId') }, async (c) => {
    const idol = int(fd, 'idolId');
    if (idol === null) return refused('Choix invalide.');
    const flag = on(fd, 'controversy');
    const { error } = await c.db.from('idol_birth_facts').update({ controversy: flag }).eq('idol_id', idol);
    if (error) return refused('L\'enregistrement a échoué.');
    await audit(c.db, flag ? 'flag_controversy' : 'unflag_controversy', null, { idolId: idol });
    return done(flag ? 'Drapeau « controverse » posé : plus aucun post pour cette personne.' : 'Drapeau « controverse » retiré.');
  });
}

