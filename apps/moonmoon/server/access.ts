// Verifies the Cloudflare Access JWT that Access attaches to every request
// it lets through. Access already blocks unauthenticated requests at the
// edge; this is defense in depth (e.g. against requests that reach the
// *.pages.dev hostname directly, bypassing Access on the custom domain).

import type { Env } from './env';

interface Jwk extends JsonWebKey {
  kid: string;
}

interface AccessClaims {
  aud: string | string[];
  email?: string;
  exp: number;
  nbf?: number;
  iss: string;
}

const KEY_TTL_MS = 60 * 60 * 1000;
let keyCache: { domain: string; fetchedAt: number; keys: Map<string, CryptoKey> } | null = null;

async function signingKeys(domain: string, forceRefresh = false): Promise<Map<string, CryptoKey>> {
  if (
    !forceRefresh &&
    keyCache &&
    keyCache.domain === domain &&
    Date.now() - keyCache.fetchedAt < KEY_TTL_MS
  ) {
    return keyCache.keys;
  }
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Failed to fetch Access certs: ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  const map = new Map<string, CryptoKey>();
  for (const jwk of keys) {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    map.set(jwk.kid, key);
  }
  keyCache = { domain, fetchedAt: Date.now(), keys: map };
  return map;
}

function base64UrlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJson<T>(s: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlDecode(s))) as T;
}

async function verifyAccessJwt(token: string, domain: string, aud: string): Promise<AccessClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJson<{ alg: string; kid: string }>(headerB64);
  if (header.alg !== 'RS256') return null;

  let key = (await signingKeys(domain)).get(header.kid);
  if (!key) key = (await signingKeys(domain, true)).get(header.kid); // keys rotated
  if (!key) return null;

  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlDecode(sigB64),
    new TextEncoder().encode(`${headerB64}.${payloadB64}`),
  );
  if (!ok) return null;

  const claims = decodeJson<AccessClaims>(payloadB64);
  const now = Date.now() / 1000;
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(aud)) return null;
  if (claims.iss !== `https://${domain}`) return null;
  if (claims.exp < now) return null;
  if (claims.nbf && claims.nbf > now + 60) return null;
  return claims;
}

function cookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/** Returns the signed-in housemate's email, or null if the request isn't authenticated. */
export async function authenticate(request: Request, env: Env): Promise<string | null> {
  if (env.DEV_USER_EMAIL) return env.DEV_USER_EMAIL;

  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    // Fail closed: without Access configured there is no way to know who this is.
    throw new Error('ACCESS_TEAM_DOMAIN and ACCESS_AUD must be configured');
  }
  const token =
    request.headers.get('cf-access-jwt-assertion') ?? cookie(request, 'CF_Authorization');
  if (!token) return null;
  try {
    const claims = await verifyAccessJwt(token, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
    return claims?.email?.toLowerCase() ?? null;
  } catch (e) {
    console.error('Access JWT verification failed', e);
    return null;
  }
}
