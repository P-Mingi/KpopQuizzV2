import { headers } from 'next/headers';

import { ActionForm, Hidden, Submit } from '@/components/admin/insta/ActionForm';
import { WEEKDAYS_FR, TYPE_FR } from '@/components/admin/insta/labels';
import { H2, HINT, INPUT, LABEL, PANEL } from '@/components/admin/insta/ui';
import { resolveGatewayAuth } from '@/lib/insta/ai/auth';
import { ALWAYS_APPROVED, AUTO_ALLOWED, POST_TYPES } from '@/lib/insta/contract';
import { aiMonthlyCap } from '@/lib/insta/flags';
import { instaDb, instaLive, getSettings, listSlots } from '@/lib/insta/store';

import { deleteSlotAction, saveSettingsAction, saveSlotAction, setPausedAction } from '../actions';
import { loadShell } from '../data';
import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

import type { InstaSlotRow } from '@/lib/insta/rows';

export const dynamic = 'force-dynamic';

function SlotFields({ slot }: { slot?: InstaSlotRow }): React.ReactElement {
  return (
    <>
      {slot && <Hidden name="slotId" value={slot.id} />}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <label className={LABEL}>
          <span>Jour</span>
          <select name="weekday" defaultValue={slot?.weekday ?? 1} className={INPUT}>{WEEKDAYS_FR.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
        </label>
        <label className={LABEL}><span>Heure UTC</span><input name="timeUtc" defaultValue={slot?.time_utc.slice(0, 5) ?? '12:00'} pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={INPUT} required /></label>
        <label className={LABEL}>
          <span>Type de lane</span>
          <select name="lane" defaultValue={slot?.lane ?? 'feed'} className={INPUT}><option value="feed">Feed</option><option value="story">Story</option></select>
        </label>
        <label className={LABEL}>
          <span>Type de post</span>
          <select name="postType" defaultValue={slot?.post_type ?? ''} className={INPUT}><option value="">Tous</option>{POST_TYPES.map((t) => <option key={t} value={t}>{TYPE_FR[t]}</option>)}</select>
        </label>
        <label className={LABEL}><span>Nom</span><input name="label" defaultValue={slot?.label ?? ''} maxLength={40} className={INPUT} /></label>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="enabled" defaultChecked={slot?.enabled ?? true} /> Créneau actif</label>
    </>
  );
}

async function SettingsPageBody(): Promise<React.ReactElement> {
  const db = instaDb();
  if (!(await instaLive(db))) return <p className="text-sm text-secondary">Rien à afficher tant que le SQL 001 n&apos;est pas appliqué.</p>;
  const [settings, slots, shell] = await Promise.all([getSettings(db), listSlots(db), loadShell(db)]);
  const auth = resolveGatewayAuth(process.env, (await headers()).get('x-vercel-oidc-token'));
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="pause-h" className={PANEL}>
        <h2 id="pause-h" className={H2}>Pause générale</h2>
        <p className="mb-2 text-sm text-primary">{settings.paused ? `En pause${settings.paused_reason ? ` : ${settings.paused_reason}` : ''}. Rien ne part.` : 'Actif : les posts approuvés partent à leur heure.'}</p>
        <ActionForm action={setPausedAction} className="flex flex-col gap-2">
          <Hidden name="paused" value={settings.paused ? 'false' : 'true'} />
          {!settings.paused && <label className={LABEL}><span>Raison (facultatif)</span><input name="reason" maxLength={200} className={INPUT} /></label>}
          <Submit variant={settings.paused ? 'primary' : 'danger'}>{settings.paused ? 'Reprendre' : 'Tout mettre en pause'}</Submit>
        </ActionForm>
      </section>

      <section aria-labelledby="set-h" className={PANEL}>
        <h2 id="set-h" className={H2}>Essai à blanc, plafonds, mode automatique</h2>
        <ActionForm action={saveSettingsAction} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-semibold text-primary">Essai à blanc</legend>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="dryRun" defaultChecked={settings.dry_run} /> Essai à blanc : tout tourne, aucun appel d&apos;écriture vers Meta</label>
            {settings.dry_run && <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="confirmLive" /> Je comprends que, si je décoche l&apos;essai à blanc, les posts approuvés partiront pour de vrai</label>}
            <p className={HINT}>Les deux doivent être levés : cette case et la variable INSTA_DRY_RUN=0 dans Vercel. Mode actuel de la variable INSTA_MODE : {shell.mode}.</p>
          </fieldset>
          <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <legend className="text-sm font-semibold text-primary">Plafonds par jour (Meta : 2 posts feed et 5 Stories au maximum)</legend>
            <label className={LABEL}><span>Posts feed par jour</span><input type="number" name="feedPerDay" min={0} max={2} defaultValue={settings.caps.feed_per_day} className={INPUT} /></label>
            <label className={LABEL}><span>Stories par jour</span><input type="number" name="storyPerDay" min={0} max={5} defaultValue={settings.caps.story_per_day} className={INPUT} /></label>
            <label className={LABEL}><span>Écart minimum (heures)</span><input type="number" name="minGapHours" min={0} max={24} defaultValue={settings.caps.min_gap_hours} className={INPUT} /></label>
          </fieldset>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-semibold text-primary">Mode automatique par type</legend>
            <p className={HINT}>Les 4 premières semaines, tout passe par votre approbation. Les articles, explainers, anniversaires et débats restent toujours approuvés à la main : {ALWAYS_APPROVED.map((t) => TYPE_FR[t]).join(', ')}.</p>
            {AUTO_ALLOWED.map((t) => <label key={t} className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name={`auto_${t}`} defaultChecked={settings.auto_types[t] === true} /> {TYPE_FR[t]} en automatique</label>)}
            {ALWAYS_APPROVED.map((t) => <label key={t} className="flex min-h-[44px] items-center gap-2 text-sm text-secondary"><input type="checkbox" disabled /> {TYPE_FR[t]} : toujours approuvé</label>)}
            <label className={LABEL}><span>Automatique à partir du</span><input type="date" name="autoFrom" defaultValue={settings.auto_from?.slice(0, 10) ?? ''} className={INPUT} /></label>
          </fieldset>
          <label className={LABEL}>
            <span>Gabarit des anniversaires</span>
            <select name="birthdayTemplate" defaultValue={settings.birthday_template} className={INPUT}>
              <option value="bday-2">bday-2, rose sobre (défaut, dessiné)</option>
              {['bday-1', 'bday-3', 'bday-4', 'bday-5'].map((b) => <option key={b} value={b}>{b} (pas encore dessiné : l&apos;aperçu utilise bday-2)</option>)}
            </select>
          </label>
          <Submit variant="primary">Enregistrer les réglages</Submit>
        </ActionForm>
      </section>

      <section aria-labelledby="slots-h" className="flex flex-col gap-3">
        <h2 id="slots-h" className={H2}>Créneaux (heures UTC)</h2>
        <ul className="flex flex-col gap-2">
          {slots.map((s) => (
            <li key={s.id} className="rounded-xl border border-default bg-surface p-3">
              <ActionForm action={saveSlotAction} className="flex flex-col gap-2">
                <SlotFields slot={s} />
                <Submit>Enregistrer ce créneau</Submit>
              </ActionForm>
              <ActionForm action={deleteSlotAction} className="mt-2 flex">
                <Hidden name="slotId" value={s.id} />
                <Submit variant="danger">Supprimer ce créneau</Submit>
              </ActionForm>
            </li>
          ))}
        </ul>
        <div className={PANEL}>
          <h3 className="mb-2 text-base font-bold text-primary">Ajouter un créneau</h3>
          <ActionForm action={saveSlotAction} className="flex flex-col gap-2"><SlotFields /><Submit variant="primary">Ajouter</Submit></ActionForm>
        </div>
      </section>

      <section aria-labelledby="ai-h" className={PANEL}>
        <h2 id="ai-h" className={H2}>Brouillons IA</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-primary">
          <li>Interrupteur INSTA_AI_DRAFTS : {shell.aiOn ? 'allumé' : 'éteint'}</li>
          <li>Dépense du mois : {shell.aiSpend.toFixed(4)} USD sur un plafond de {aiMonthlyCap()} USD{shell.aiSpend >= aiMonthlyCap() ? ' : plafond atteint, les brouillons sont arrêtés' : ''}</li>
          <li>Authentification de la passerelle : {auth === null ? 'aucune (posez AI_GATEWAY_API_KEY dans Vercel, ou activez OIDC)' : auth.kind === 'oidc' ? 'OIDC du projet' : 'clé du propriétaire'} (jamais affichée)</li>
        </ul>
      </section>
    </div>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function SettingsPage(): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <SettingsPageBody />
    </Shell>
  );
}
