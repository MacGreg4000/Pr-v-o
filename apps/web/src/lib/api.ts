import type { ApiError } from '@preveo/shared';

export class RequestError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

let organizationId: string | null = null;
let askCode: (() => Promise<boolean>) | null = null;
let onSignedOut: (() => void) | null = null;
export const setOrganization = (id: string | null) => { organizationId = id; };
export const setCodePrompt = (fn: typeof askCode) => { askCode = fn; };
export const setSignedOutHandler = (fn: typeof onSignedOut) => { onSignedOut = fn; };

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const file = body instanceof Blob;
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method, credentials: 'same-origin',
      headers: { ...(body === undefined ? {} : { 'content-type': file ? body.type : 'application/json' }), ...(organizationId ? { 'x-organization-id': organizationId } : {}) },
      body: body === undefined ? undefined : file ? body : JSON.stringify(body),
    });
  } catch { throw new RequestError('network'); }
  const data = await r.json().catch(() => null) as T | ApiError | null;
  if (r.ok) return data as T;
  const code = (data as ApiError | null)?.error?.code ?? 'internal';
  // Les droits demandent un code récent : l'écran le demande, puis relance la même action.
  if (code === 'confirm_code_required' && askCode && (await askCode())) return api(method, path, body);
  if (code === 'unauthenticated' && path !== '/me') onSignedOut?.();
  throw new RequestError(code);
}
