// COMMUNITY-1, lane C (CMC). Invite codes are stored as a SHA-256 hex digest (`cm_invites.code_hash`); the route hashes.
export async function sha256Hex(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
