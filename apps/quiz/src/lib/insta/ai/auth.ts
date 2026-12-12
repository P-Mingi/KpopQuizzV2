// INSTA-1 lane C: how the AI Gateway call authenticates. The project's own OIDC token first (Vercel adds it to the request as a header and to local env pulls),
// else an AI_GATEWAY_API_KEY the owner set himself. A value is never printed, logged or returned to the browser: this module only picks one.

export type GatewayAuth = { readonly kind: 'oidc' | 'api-key'; readonly token: string };

export function resolveGatewayAuth(env: Readonly<Record<string, string | undefined>>, oidcHeader: string | null | undefined): GatewayAuth | null {
  const oidc = (oidcHeader ?? env.VERCEL_OIDC_TOKEN ?? '').trim();
  if (oidc !== '') return { kind: 'oidc', token: oidc };
  const key = (env.AI_GATEWAY_API_KEY ?? '').trim();
  return key !== '' ? { kind: 'api-key', token: key } : null;
}
