// INSTA-1 lane C: what a panel action answers. A 'use server' file may export only async functions, so the shared shapes live here.
export interface ActionState {
  /** null before the first answer. */
  readonly ok: boolean | null;
  readonly message: string;
}

export const IDLE: ActionState = { ok: null, message: '' };
export const done = (message: string): ActionState => ({ ok: true, message });
export const refused = (message: string): ActionState => ({ ok: false, message });
