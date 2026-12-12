import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ActionForm, Hidden, Submit } from '@/components/admin/insta/ActionForm';
import { CaptionEditor } from '@/components/admin/insta/CaptionEditor';
import { CopyButton } from '@/components/admin/insta/CopyButton';
import { UploadForm } from '@/components/admin/insta/UploadForm';
import { LANE_FR, STATUS_FR, TYPE_FR } from '@/components/admin/insta/labels';
import { BTN, CHIP, H2, HINT, INPUT, LABEL, NOTE_ALERT, NOTE_OK, NOTE_WARN, PANEL } from '@/components/admin/insta/ui';
import { instantLabel, postTitle } from '@/components/admin/insta/week';
import { compose, composeMessage, ComposeRefused } from '@/lib/insta/compose';
import { COLORS, TEMPLATES } from '@/lib/insta/contract';
import { TEMPLATE_SIZE } from '@/lib/insta/render/types';
import { getPost, instaDb, listAssets, listIdeas } from '@/lib/insta/store';

import { aiDraftAction, approveAction, attachImageAction, markHandAction, publishNowAction, rejectAction, rescheduleAction, restoreAction, saveContentAction, unscheduleAction, verifyAssetAction } from '../../actions';
import { loadPhoto, loadShell } from '../../data';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';
import { modeFor } from '../../logic';

import type { ArticlePayload, DebatePayload, ExplainerPayload, PostStatus, QuizPayload } from '@/lib/insta/contract';
import type { SlideSpec } from '@/lib/insta/compose';

export const dynamic = 'force-dynamic';
// "Approuver" renders every slide to JPEG and stores it: up to 10 slides, a few seconds each.
export const maxDuration = 120;

const EDITABLE: readonly PostStatus[] = ['draft', 'to_approve', 'scheduled', 'failed'];
const APPROVABLE: readonly PostStatus[] = ['draft', 'to_approve'];
const MOVABLE: readonly PostStatus[] = ['draft', 'to_approve', 'scheduled', 'failed'];

async function PostPageBody({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactElement> {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const db = instaDb();
  const post = await getPost(db, id);
  if (!post) notFound();

  const shell = await loadShell(db);
  const { photo, problem: photoProblem, asset } = await loadPhoto(db, post);
  let slides: readonly SlideSpec[] = [];
  let warnings: readonly string[] = [];
  let composeProblem: string | null = null;
  try {
    const r = compose(post, { mode: 'preview', photo });
    slides = r.slides;
    warnings = r.warnings;
  } catch (e) {
    if (!(e instanceof ComposeRefused)) throw e;
    composeProblem = composeMessage(e);
  }
  let kitProblem: string | null = null;
  try {
    compose(post, { mode: 'kit', photo });
  } catch (e) {
    if (!(e instanceof ComposeRefused)) throw e;
    kitProblem = composeMessage(e);
  }

  const payload = post.payload as { type?: string };
  const hasSlot = post.post_type === 'article' || post.post_type === 'explainer' || post.post_type === 'birthday';
  const assets = hasSlot ? await listAssets(db) : [];
  const idea = post.idea_id !== null ? (await listIdeas(db, 'accepted', 500)).find((i) => i.id === post.idea_id) ?? null : null;
  const mode = modeFor(post);
  const editable = EDITABLE.includes(post.status);
  const aiDrafted = post.post_type === 'article' && (post.payload as ArticlePayload).draftedBy === 'ai';
  const sizeOf = (s: SlideSpec): { w: number; h: number } => TEMPLATE_SIZE[s.spec.template] ? { w: TEMPLATE_SIZE[s.spec.template].width, h: TEMPLATE_SIZE[s.spec.template].height } : { w: 1080, h: 1350 };
  const v = encodeURIComponent(post.updated_at);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/insta/file" className="text-sm font-medium text-primary underline">Retour à la file</Link>
        <h2 className="mt-1 text-xl font-bold text-primary">{postTitle(post)}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={CHIP}>{TYPE_FR[post.post_type]}</span>
          <span className={CHIP}>{LANE_FR[post.lane]}</span>
          <span className={CHIP}>{STATUS_FR[post.status]}</span>
          <span className={CHIP}>{mode === 'manual' ? 'Publication à la main' : 'Publication par l\'API'}</span>
          <span className={HINT}>{post.scheduled_at ? instantLabel(new Date(post.scheduled_at)) : 'sans créneau'}</span>
        </div>
        {post.last_error && <p className={`${NOTE_ALERT} mt-2`}>Dernière erreur : {post.last_error}</p>}
        {post.rejected_reason && <p className={`${NOTE_WARN} mt-2`}>Rejeté : {post.rejected_reason}</p>}
        {post.ig_permalink && <p className="mt-2 text-sm"><a href={post.ig_permalink} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">Voir le post sur Instagram (nouvel onglet)</a></p>}
      </div>

      <section aria-labelledby="prev-h" className="flex flex-col gap-3">
        <h3 id="prev-h" className={H2}>Aperçu</h3>
        {composeProblem && <p className={NOTE_WARN}>{composeProblem}</p>}
        {photoProblem && <p className={NOTE_WARN}>{photoProblem}</p>}
        {warnings.map((w) => <p key={w} className={NOTE_WARN}>{w}</p>)}
        {payload.type === 'article' && !photo && <p className={HINT}>Sans image téléversée, le cadre pointillé « Your image » ne sort jamais en publication : le post part par l&apos;export Canva (image posée dessous, crédit ajouté dans Canva).</p>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {slides.map((s, i) => {
            const { w, h } = sizeOf(s);
            const src = `/api/admin/insta/p/${post.id}/slide/${i + 1}?v=${v}`;
            return (
              <li key={s.key} className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-primary">{i + 1}. {s.label}</p>
                {/* eslint-disable-next-line @next/next/no-img-element -- an admin preview of a freshly drawn image: no optimizer, no cache */}
                <img src={src} width={w} height={h} loading={i < 2 ? 'eager' : 'lazy'} alt={`Aperçu de la slide ${i + 1} : ${s.label}`} className="h-auto w-full max-w-[540px] rounded-lg border border-default bg-elevated" />
                <a href={src} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary underline">Taille réelle (nouvel onglet)</a>
              </li>
            );
          })}
        </ul>
        {post.post_type === 'debate' && (
          <div className={PANEL}>
            <h4 className="mb-1 text-base font-bold text-primary">À poster à la main</h4>
            <p className="text-sm text-primary">Le sondage s&apos;ajoute dans l&apos;app Instagram. Texte du sticker à copier :</p>
            <p className="my-2 font-mono text-sm text-primary">{(post.payload as DebatePayload).stickerText.a} / {(post.payload as DebatePayload).stickerText.b}</p>
            <CopyButton text={`${(post.payload as DebatePayload).stickerText.a} / ${(post.payload as DebatePayload).stickerText.b}`} label="Copier le texte du sticker" />
          </div>
        )}
        {payload.type === 'quiz' && (
          <details className={PANEL}>
            <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-primary">Faits et sources du quiz</summary>
            <ol className="list-decimal pl-5 text-sm text-primary">
              {(post.payload as QuizPayload).answers.map((a) => <li key={a.index}>{a.answer} <span className="text-secondary">({a.source})</span></li>)}
            </ol>
          </details>
        )}
      </section>

      {editable && (
        <section aria-labelledby="edit-h" className={PANEL}>
          <h3 id="edit-h" className={H2}>Contenu et légende</h3>
          <ActionForm action={saveContentAction} className="flex flex-col gap-4">
            <Hidden name="postId" value={post.id} />
            {payload.type === 'article' && (
              <>
                <label className={LABEL}><span>Titre (60 caractères au plus)</span><input name="title" defaultValue={(post.payload as ArticlePayload).title} maxLength={60} className={INPUT} /></label>
                <label className={LABEL}><span>Résumé (2 à 4 lignes, vos mots)</span><textarea name="summary" rows={5} defaultValue={(post.payload as ArticlePayload).summary} className={INPUT} /></label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={LABEL}><span>Étiquette de la carte</span><input name="tag" defaultValue={(post.payload as ArticlePayload).tag} maxLength={24} className={INPUT} /></label>
                  <label className={LABEL}><span>Chemin affiché</span><input name="hubPath" defaultValue={(post.payload as ArticlePayload).hubPath} maxLength={80} className={INPUT} /></label>
                  <label className={LABEL}><span>Nom de la source</span><input name="sourceName" defaultValue={(post.payload as ArticlePayload).source.name} maxLength={60} className={INPUT} /></label>
                  <label className={LABEL}><span>Date de la source</span><input name="sourceDate" defaultValue={(post.payload as ArticlePayload).source.dateLabel} maxLength={20} className={INPUT} /></label>
                </div>
                <p className={HINT}>La source est nommée sur la carte, son lien va dans la Story. Jamais son texte ni sa photo.</p>
              </>
            )}
            {payload.type === 'explainer' && (
              <>
                <label className={LABEL}><span>Sujet (3 lignes sur la couverture)</span><input name="topic" defaultValue={(post.payload as ExplainerPayload).topic} maxLength={80} className={INPUT} /></label>
                {[1, 2, 3, 4].map((n) => {
                  const sl = (post.payload as ExplainerPayload).slides[n - 1];
                  return (
                    <fieldset key={n} className="flex flex-col gap-3 rounded-lg border border-default p-3">
                      <legend className="px-1 text-sm font-semibold text-primary">Slide {n}{n === 1 ? ' (au moins une)' : ' (laissez vide pour ne pas la créer)'}</legend>
                      <label className={LABEL}><span>Titre, le dernier mot est surligné</span><input name={`s${n}_heading`} defaultValue={sl?.heading ?? ''} maxLength={60} className={INPUT} /></label>
                      <label className={LABEL}><span>Texte (vos mots)</span><textarea name={`s${n}_body`} rows={3} defaultValue={sl?.body ?? ''} maxLength={300} className={INPUT} /></label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={LABEL}><span>Titre de l&apos;exemple (facultatif)</span><input name={`s${n}_example`} defaultValue={sl?.exampleTitle ?? ''} maxLength={60} className={INPUT} /></label>
                        <label className={LABEL}><span>Astuce (facultatif)</span><input name={`s${n}_tip`} defaultValue={sl?.tip ?? ''} maxLength={120} className={INPUT} /></label>
                      </div>
                    </fieldset>
                  );
                })}
              </>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={LABEL}>
                <span>Gabarit</span>
                <select name="template" defaultValue={post.template ?? TEMPLATES[post.post_type][0]} className={INPUT}>
                  {(post.post_type === 'birthday' ? TEMPLATES.birthday.slice(0, 1) : TEMPLATES[post.post_type]).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              {post.post_type === 'quiz' && (
                <label className={LABEL}>
                  <span>Couleur</span>
                  <select name="color" defaultValue={post.color ?? (post.payload as QuizPayload).color} className={INPUT}>
                    {COLORS.map((c) => <option key={c} value={c}>{c === 'pink' ? 'Rose' : c === 'violet' ? 'Violet' : 'Sarcelle'}</option>)}
                  </select>
                </label>
              )}
              {post.post_type !== 'debate' && (
                <label className={LABEL}>
                  <span>Publication</span>
                  <select name="publishMode" defaultValue={mode} className={INPUT}>
                    <option value="api">Par l&apos;API (automatique)</option>
                    <option value="manual">À la main depuis l&apos;app</option>
                  </select>
                </label>
              )}
            </div>
            <CaptionEditor initial={post.caption} />
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="regen" /> Recomposer la légende depuis le gabarit (efface mes changements)</label>
            <p className={HINT}>Enregistrer renvoie le post en « Brouillon » et efface l&apos;approbation : ce qui part est toujours ce que vous avez approuvé. 5 hashtags au plus, pas de @, un chiffre doit venir d&apos;un helper ou de vos propres mots.</p>
            <Submit variant="primary">Enregistrer</Submit>
          </ActionForm>
        </section>
      )}

      {editable && payload.type === 'article' && shell.aiOn && (
        <section aria-labelledby="ai-h" className={PANEL}>
          <h3 id="ai-h" className={H2}>Brouillon IA</h3>
          <p className={`${HINT} mb-2`}>L&apos;IA reçoit seulement le titre, le chapo et le lien ci-dessous, et rend un titre de 60 caractères au plus et un résumé de 2 à 4 lignes. Un brouillon qui reprend 8 mots d&apos;affilée de la source est rejeté. Dépense du mois : {shell.aiSpend.toFixed(3)} / {shell.aiCap} USD.</p>
          {shell.aiSpend >= shell.aiCap ? (
            <p className={NOTE_WARN}>Plafond mensuel atteint : les brouillons IA sont arrêtés jusqu&apos;au mois prochain.</p>
          ) : (
            <ActionForm action={aiDraftAction} className="flex flex-col gap-3">
              <Hidden name="postId" value={post.id} />
              <label className={LABEL}><span>Titre de la source</span><input name="sourceTitle" defaultValue={idea?.source_title ?? ''} maxLength={300} className={INPUT} required /></label>
              <label className={LABEL}><span>Chapo de la source (facultatif, collé par vous)</span><textarea name="lede" rows={3} maxLength={800} className={INPUT} /></label>
              <label className={LABEL}><span>Lien de la source</span><input type="url" name="link" defaultValue={idea?.source_url ?? (post.payload as ArticlePayload).source.url} maxLength={500} className={INPUT} required /></label>
              <Submit>Brouillon IA</Submit>
            </ActionForm>
          )}
        </section>
      )}

      {editable && hasSlot && (
        <section aria-labelledby="img-h" className={PANEL}>
          <h3 id="img-h" className={H2}>Emplacement image</h3>
          {asset ? <p className="mb-2 text-sm text-primary">Image actuelle : n° {asset.id}, {asset.author}, {asset.licence}{asset.verified ? ', vérifiée' : ', NON vérifiée'}.</p> : <p className="mb-2 text-sm text-primary">Aucune image : {post.post_type === 'birthday' ? 'la version texte du gabarit sort' : 'export Canva (emplacement transparent)'}.</p>}
          <ActionForm action={attachImageAction} className="mb-4 flex flex-col gap-2">
            <Hidden name="postId" value={post.id} />
            <label className={LABEL}>
              <span>Choisir une image vérifiée</span>
              <select name="assetId" defaultValue={asset ? String(asset.id) : ''} className={INPUT}>
                <option value="">Aucune</option>
                {assets.filter((a) => a.verified).map((a) => <option key={a.id} value={a.id}>n° {a.id}, {a.author}, {a.licence}</option>)}
              </select>
            </label>
            <Submit>Placer cette image</Submit>
          </ActionForm>
          {assets.filter((a) => !a.verified).length > 0 && (
            <div className="mb-4 flex flex-col gap-2">
              <h4 className="text-base font-bold text-primary">Images à vérifier</h4>
              {assets.filter((a) => !a.verified).map((a) => (
                <ActionForm key={a.id} action={verifyAssetAction} className="flex flex-wrap items-center gap-3 rounded-lg border border-default p-2">
                  <Hidden name="assetId" value={a.id} />
                  <span className="text-sm text-primary">n° {a.id}, {a.author ?? 'sans auteur'}, {a.licence ?? 'sans licence'}{a.source_url ? ', ' : ''}{a.source_url && <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="underline">page Commons</a>}</span>
                  <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="verified" /> Vérifié (auteur et licence contrôlés)</label>
                  <Submit>Enregistrer</Submit>
                </ActionForm>
              ))}
            </div>
          )}
          <h4 className="mb-2 text-base font-bold text-primary">Téléverser une image</h4>
          <UploadForm />
        </section>
      )}

      <section aria-labelledby="act-h" className={PANEL}>
        <h3 id="act-h" className={H2}>Actions</h3>
        <div className="flex flex-col gap-5">
          {APPROVABLE.includes(post.status) && (
            <ActionForm action={approveAction} className="flex flex-col gap-2">
              <Hidden name="postId" value={post.id} />
              {aiDrafted && <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="reviewed" /> J&apos;ai relu et corrigé le titre et le résumé du brouillon IA</label>}
              <Submit variant="primary">Approuver</Submit>
              <p className={HINT}>Contrôle la légende, les droits et le rendu, dessine les images, puis réserve le prochain créneau libre (ou le créneau déjà choisi).</p>
            </ActionForm>
          )}
          {MOVABLE.includes(post.status) && mode === 'api' && (
            <ActionForm action={publishNowAction} className="flex flex-col gap-2">
              <Hidden name="postId" value={post.id} />
              {aiDrafted && <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="reviewed" /> J&apos;ai relu et corrigé le brouillon IA</label>}
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="confirm" /> Oui, publier maintenant</label>
              <Submit>Publier maintenant</Submit>
              <p className={HINT}>Approuve le post pour l&apos;instant présent : le cron de publication le prend à son prochain passage. Mode {shell.mode}{shell.dry ? ', essai à blanc actif : rien ne part vers Meta' : ''}{shell.paused ? ', pause générale active : rien ne part' : ''}.</p>
            </ActionForm>
          )}
          {MOVABLE.includes(post.status) && (
            <ActionForm action={rescheduleAction} className="flex flex-col gap-2">
              <Hidden name="postId" value={post.id} />
              <label className={LABEL}><span>Reprogrammer (jour et heure UTC)</span><input type="datetime-local" name="whenUtc" defaultValue={post.scheduled_at?.slice(0, 16) ?? ''} className={INPUT} required /></label>
              <Submit>Reprogrammer</Submit>
            </ActionForm>
          )}
          {post.status === 'scheduled' && (
            <ActionForm action={unscheduleAction} className="flex"><Hidden name="postId" value={post.id} /><Submit>Retirer du créneau</Submit></ActionForm>
          )}
          {(post.status === 'to_approve' || post.status === 'scheduled' || post.status === 'failed') && (
            <ActionForm action={markHandAction} className="flex flex-col gap-2">
              <Hidden name="postId" value={post.id} />
              <label className={LABEL}><span>Lien du post publié (facultatif)</span><input type="url" name="permalink" placeholder="https://www.instagram.com/p/..." className={INPUT} /></label>
              <Submit>Marquer publié à la main</Submit>
            </ActionForm>
          )}
          {MOVABLE.includes(post.status) && (
            <ActionForm action={rejectAction} className="flex flex-col gap-2">
              <Hidden name="postId" value={post.id} />
              <label className={LABEL}><span>Motif du rejet</span><input name="reason" maxLength={200} className={INPUT} /></label>
              <Submit variant="danger">Rejeter</Submit>
            </ActionForm>
          )}
          {post.status === 'rejected' && <ActionForm action={restoreAction} className="flex"><Hidden name="postId" value={post.id} /><Submit>Remettre en brouillon</Submit></ActionForm>}
        </div>
      </section>

      <section aria-labelledby="dl-h" className={PANEL}>
        <h3 id="dl-h" className={H2}>Kit et export</h3>
        <div className="flex flex-wrap items-center gap-3">
          {kitProblem === null && composeProblem === null ? (
            <a href={`/api/admin/insta/p/${post.id}/zip?kind=kit`} className={BTN} download>Télécharger le kit (JPEG et légende)</a>
          ) : (
            <p className={NOTE_OK}>Kit indisponible : {kitProblem ?? composeProblem}</p>
          )}
          {hasSlot && composeProblem === null && <a href={`/api/admin/insta/p/${post.id}/zip?kind=canva`} className={BTN} download>Exporter pour Canva (PNG, emplacement transparent)</a>}
          <CopyButton text={post.caption} label="Copier la légende" />
        </div>
        <p className={`${HINT} mt-2`}>Le kit sert au planificateur natif d&apos;Instagram. L&apos;export Canva met l&apos;emplacement image à vide : posez votre photo dessous dans Canva et ajoutez le crédit. Publié depuis l&apos;app, marquez le post « publié à la main ».</p>
      </section>
    </div>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function PostPage(props: React.ComponentProps<typeof PostPageBody>): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <PostPageBody {...props} />
    </Shell>
  );
}
