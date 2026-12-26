// AD-1 (from ADMIN-2): the guard layout of the one admin, the internal tree behind the secret address. notFound() from above every
// page of the tree, before anything is read or shown: first without the door (a direct request to this folder, /admin of the hub, a
// forged header, a deployment without ADMIN_PATH), then without a verified, listed admin. Each page keeps its own requireAdminDoor()
// and requireAdmin(): a layout is not re-run on a client navigation. Nothing of the tree is indexed or sends a referrer.
import { notFound } from 'next/navigation';

import { adminDoorOfRequest, requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';

import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const quiet: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };
  if (!(await adminDoorOfRequest())) return quiet;
  return (await requireAdmin('check')) ? { title: { absolute: 'Admin' }, ...quiet } : quiet;
}

export default async function HubAdminLayout({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {
  await requireAdminDoor();
  const admin = await requireAdmin('mfa');
  if (!admin) notFound();
  return children as React.ReactElement;
}
