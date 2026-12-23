import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { useEffect, useState } from 'react';
import { api, RequestError } from './api.ts';

/** Face ID, empreinte ou équivalent présent sur cet appareil. */
export function usePasskeySupport() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    if (browserSupportsWebAuthn()) void platformAuthenticatorIsAvailable().then((ok) => { if (alive) setReady(ok); }, () => {});
    return () => { alive = false; };
  }, []);
  return ready;
}

/** L'appareil ne dit pas s'il y a eu refus, délai dépassé ou aucune clé : le message doit couvrir les trois. */
async function onDevice<T>(run: () => Promise<T>, cancelled: string): Promise<T> {
  try { return await run(); } catch (e) {
    const name = (e as Error).name;
    throw new RequestError(name === 'InvalidStateError' ? 'passkey_exists' : name === 'NotAllowedError' || name === 'AbortError' ? cancelled : 'passkey_device');
  }
}

export async function signInWithPasskey(sharedDevice: boolean) {
  const optionsJSON = await api<Parameters<typeof startAuthentication>[0]['optionsJSON']>('POST', '/auth/passkey/start', {});
  const response = await onDevice(() => startAuthentication({ optionsJSON }), 'passkey_none');
  await api('POST', '/auth/passkey', { response, sharedDevice });
}

export async function addPasskey(password: string) {
  const optionsJSON = await api<Parameters<typeof startRegistration>[0]['optionsJSON']>('POST', '/me/passkeys/start', { password });
  const response = await onDevice(() => startRegistration({ optionsJSON }), 'passkey_cancelled');
  await api('POST', '/me/passkeys', { response });
}
