// The server side of the secret door (lib/admin/door.ts is the edge-safe half; ADMIN-2 branch, taken by AD-1). A request is "at the
// door" only when the middleware set the door header with the value derived from ADMIN_PATH; a direct request to the internal tree, a
// forged header and a request on a deployment without ADMIN_PATH are not. Every page and layout of the hub admin tree starts with
// requireAdminDoor(): notFound() before any session is read.
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { ADMIN_DOOR_HEADER, adminDoorPrefix, isAdminDoorValue } from './door';

export interface AdminDoor {
  /** '/<ADMIN_PATH>': the address of the admin, for the links the admin's own pages build. */
  readonly prefix: string;
}

/** The door of this request, or null. */
export async function adminDoorOfRequest(): Promise<AdminDoor | null> {
  // Outside the try, and before the variable is read: headers() must be free to tell Next that the render is dynamic (a caught
  // signal, or a build without ADMIN_PATH, would let a build prerender the 404 of an admin page).
  const h = await requestHeaders();
  const prefix = adminDoorPrefix();
  if (!h || prefix === null) return null;
  return (await isAdminDoorValue(h.get(ADMIN_DOOR_HEADER))) ? { prefix } : null;
}

async function requestHeaders(): Promise<Headers | null> {
  try {
    return await headers();
  } catch (err) {
    // Next's own signals carry a digest and must go on; "called outside a request" (a unit test) is no door.
    if (typeof err === 'object' && err !== null && 'digest' in err) throw err;
    return null;
  }
}

/** The door of this request, else the 404 of the site. Called first by every layout and page of the hub admin tree. */
export async function requireAdminDoor(): Promise<AdminDoor> {
  const door = await adminDoorOfRequest();
  if (!door) notFound();
  return door;
}
