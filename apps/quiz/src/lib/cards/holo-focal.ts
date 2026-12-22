// CARDS-C1b: the Holo face frame, photo by photo. The Holo film parts its dots round the point (focal_x, focal_y) of the photo, read as a point of
// the window (card-bake.ts holoFace: [fx, fy + 1]), and the window crops the cut file at the same point (object-position, zoom 1.26 round it). So the
// face is clear of dots when cards_photos.focal_x, focal_y sit ON the face. The files are cut at 50/30, so a photo whose face is off centre keeps
// the dots on it. This module is the one rule that turns a measured face (a rectangle and the eye line, fractions of the 640 x 989 file) into that
// point, and the file that writes it for the owner. Pure: no file, no network, no database. The code needs none of it: without the SQL the cards
// keep the old point and look as they do today.
import { HOLO } from '@/components/cards/face-masks';

/** A face measured on a card file, as fractions (0 to 1) of the file: its rectangle and, when found, the middle of the two eyes. */
export interface FaceBox { x: number; y: number; w: number; h: number; eyes?: readonly [number, number] | null }

export interface Focal { fx: number; fy: number }

/** The dots part at fy + 1 of the window and the zoom keeps the focal point still, so the middle of the parting lies at the focal point plus (1 / zoom) of a percent below it. */
const PART_SHIFT = 1 / HOLO.ky;
const clampInt = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.round(v)));

/**
 * The focal point of a face: across, the middle of the eyes and of the rectangle; down, halfway between the eye line and the middle of the
 * rectangle (the film's parting is an ellipse that already covers hair and chin), less the shift of the parting. Whole numbers (the columns are
 * integers), kept off the edges: 5 to 95 across, 8 to 70 down.
 */
export function holoFocalOf(face: FaceBox): Focal {
  const cx = face.x + face.w / 2, cy = face.y + face.h / 2;
  const ex = face.eyes ? face.eyes[0] : cx, ey = face.eyes ? face.eyes[1] : cy - 0.1 * face.h;
  return { fx: clampInt(((ex + cx) / 2) * 100, 5, 95), fy: clampInt(((ey + cy) / 2) * 100 - PART_SHIFT, 8, 70) };
}

/** One photo of the file: its id, the card it shows on (for the reader), the focal point now and the one to write. */
export interface HoloFocalRow { photo: number; num: string; from: Focal; to: Focal }

const lit = (n: number): string => String(Math.trunc(n));
const guardLines = (tag: string): string => `  IF (now() AT TIME ZONE 'utc')::time >= time '23:50' OR (now() AT TIME ZONE 'utc')::time < time '00:30' THEN
    RAISE EXCEPTION '${tag}: not between 23:50 and 00:30 UTC. Nothing was changed.';
  END IF;
  PERFORM set_config('lock_timeout', '5s', true);`;

function build(rows: readonly HoloFocalRow[], dir: 'apply' | 'undo', day: string): string {
  const tag = dir === 'apply' ? 'CARDS-C1b' : 'CARDS-C1b-undo';
  const src = (r: HoloFocalRow): Focal => (dir === 'apply' ? r.from : r.to);
  const dst = (r: HoloFocalRow): Focal => (dir === 'apply' ? r.to : r.from);
  const values = rows.map((r) => `(${lit(r.photo)}, ${lit(src(r).fx)}, ${lit(src(r).fy)})`).join(',\n      ');
  const updates = rows
    .map((r) => `  UPDATE public.cards_photos SET focal_x = ${lit(dst(r).fx)}, focal_y = ${lit(dst(r).fy)} WHERE id = ${lit(r.photo)};  -- ${r.num}`)
    .join('\n');
  const ids = rows.map((r) => lit(r.photo)).join(', ');
  const head = dir === 'apply'
    ? `-- CARDS-C1b-holo-focal.sql (${day}). Applied by the owner only, in the Supabase SQL Editor, whole file at once.
-- What: moves the focal point (focal_x, focal_y) of ${rows.length} photos onto their face, so the Holo dots part round the face and no longer touch it
--   (the files are cut at 50/30; the film parts at the focal point). One UPDATE per photo, WHERE id. Only focal_x and focal_y change: not the
--   file focal point, the status, the photo, the catalog, nothing else. Idol photos only, none of a group.
-- Guard: refuses, with nothing changed, unless all ${rows.length} photos still have the focal point listed below as "from" (a photo the owner moved since is never overwritten).
-- Effect on the site: the catalog (cached 5 minutes) serves the new point; the files stay as they are (no source photo, the cut file is kept).
-- NEVER between 23:50 and 00:30 UTC. Undo: CARDS-C1b-holo-focal-rollback.sql (puts the exact values back).`
    : `-- CARDS-C1b-holo-focal-rollback.sql (${day}). Undo of CARDS-C1b-holo-focal.sql, the same way: owner only, SQL Editor, whole file at once.
-- What: puts the focal point of the same ${rows.length} photos back to the values they had before (read from the live catalog on ${day}).
-- Guard: refuses, with nothing changed, unless all ${rows.length} photos still have the point the apply file wrote.
-- NEVER between 23:50 and 00:30 UTC.`;
  return `${head}
DO $${dir === 'apply' ? 'c1b' : 'c1bu'}$
DECLARE
  v_ok integer;
BEGIN
${guardLines(tag)}

  SELECT count(*) INTO v_ok
    FROM public.cards_photos p
    JOIN (VALUES
      ${values}
    ) AS w (id, focal_x, focal_y) ON w.id = p.id AND w.focal_x = p.focal_x AND w.focal_y = p.focal_y;
  IF v_ok <> ${rows.length} THEN
    RAISE EXCEPTION '${tag}: % of ${rows.length} photos have the expected focal point. Nothing was changed.', v_ok;
  END IF;

${updates}

  RAISE NOTICE '${tag}: ${rows.length} photos updated.';
END
$${dir === 'apply' ? 'c1b' : 'c1bu'}$;

-- Verify (run after, each answer is given):
-- Verify 1, every photo at the point this file writes: select count(*) from public.cards_photos p join (values ${rows.map((r) => `(${lit(r.photo)}, ${lit(dst(r).fx)}, ${lit(dst(r).fy)})`).join(', ')}) w (id, fx, fy) on w.id = p.id where p.focal_x = w.fx and p.focal_y = w.fy;   expect ${rows.length}
-- Verify 2, none elsewhere: select p.id from public.cards_photos p join (values ${rows.map((r) => `(${lit(r.photo)}, ${lit(dst(r).fx)}, ${lit(dst(r).fy)})`).join(', ')}) w (id, fx, fy) on w.id = p.id where p.focal_x <> w.fx or p.focal_y <> w.fy;   expect 0 rows
-- Verify 3, status untouched: select status, count(*) from public.cards_photos where id in (${ids}) group by status;   expect the same split as before (approved or auto)
`;
}

/** The apply file: one DO block, a guard on the old values, one UPDATE per photo. */
export const holoFocalSql = (rows: readonly HoloFocalRow[], day: string): string => build(rows, 'apply', day);
/** The undo file: the exact old values back. */
export const holoFocalRollback = (rows: readonly HoloFocalRow[], day: string): string => build(rows, 'undo', day);
