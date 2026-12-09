import { setPausedAction } from '@/app/(site)/admin/insta/actions';

import { ActionForm, Hidden, Submit } from './ActionForm';
import { CHIP, NOTE_ALERT, NOTE_WARN } from './ui';

import type { Shell } from '@/app/(site)/admin/insta/data';

/** The top band of every page: mode, dry run, pause (with its button), token age, AI spend, quota, followers. */
export function Banner({ shell }: { shell: Shell }): React.ReactElement {
  const t = shell.token;
  return (
    <section aria-label="État" className="flex flex-col gap-2">
      <ul className="flex flex-wrap items-center gap-2">
        <li className={CHIP}>Mode : {shell.mode === 'api' ? 'api' : 'kit (aucun appel à Meta)'}</li>
        <li className={CHIP}>Essai à blanc : {shell.dry ? 'oui' : 'non'}</li>
        <li className={CHIP}>Pause : {shell.paused ? 'oui' : 'non'}</li>
        <li className={CHIP}>{t.text}</li>
        {shell.quota && <li className={CHIP}>Quota Meta : {shell.quota.used} / {shell.quota.total} sur 24 h</li>}
        {shell.followers !== null && <li className={CHIP}>Abonnés : {shell.followers}</li>}
        {shell.aiOn && <li className={CHIP}>IA ce mois : {shell.aiSpend.toFixed(2)} / {shell.aiCap} USD</li>}
        {shell.handle && <li className={CHIP}>Compte : {shell.handle}</li>}
      </ul>
      {t.level === 'warn' && <p className={NOTE_WARN}>Le jeton Instagram a plus de 45 jours : générez-en un nouveau dans les prochains jours (il expire à 60 jours).</p>}
      {t.level === 'alert' && <p className={NOTE_ALERT}>Le jeton Instagram est en danger (plus de 52 jours ou contrôle échoué) : régénérez-le maintenant, sinon la publication s&apos;arrête.</p>}
      {shell.live && (
        <ActionForm action={setPausedAction} className="flex flex-wrap items-center gap-3">
          <Hidden name="paused" value={shell.paused ? 'false' : 'true'} />
          <Submit variant={shell.paused ? 'primary' : 'danger'}>{shell.paused ? 'Reprendre' : 'Tout mettre en pause'}</Submit>
        </ActionForm>
      )}
    </section>
  );
}
