// AD-1: the code page of the panel, at /<ADMIN_PATH>/code. The door first (404 without it), then the shared TOTP page, which answers
// 404 to anyone requireAdmin('mfa') refuses.
import { AdminMfaPage } from '@/components/admin/mfa/mfa-page';
import { requireAdminDoor } from '@/lib/admin/door-guard';

export const dynamic = 'force-dynamic';

export default async function HubAdminCodePage(): Promise<React.ReactElement> {
  const door = await requireAdminDoor();
  return AdminMfaPage({ step: 'code', door });
}
