// Reads the house's Google Calendar as a service account: a robot Google user
// that the calendar is shared with. Read-only.

import type { CalendarEvent } from '../src/shared/calendar';
import type { Env } from './env';

/** A problem worth explaining to the housemate, with the HTTP status to use. */
export class CalendarError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';

function base64Url(data: ArrayBuffer | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signedJwt(email: string, privateKeyPem: string, now: number): Promise<string> {
  const der = atob(privateKeyPem.replace(/-----[^-]+-----|\s/g, ''));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(der, (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const iat = Math.floor(now / 1000);
  const claims = { iss: email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 };
  const unsigned = `${base64Url('{"alg":"RS256","typ":"JWT"}')}.${base64Url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64Url(signature)}`;
}

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

async function accessToken(keyJson: string): Promise<string> {
  if (tokenCache?.key === keyJson && tokenCache.expiresAt > Date.now()) return tokenCache.token;
  const { client_email, private_key } = JSON.parse(keyJson) as { client_email: string; private_key: string };
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: await signedJwt(client_email, private_key, Date.now()),
    }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status}): ${await res.text()}`);
  const { access_token, expires_in } = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { key: keyJson, token: access_token, expiresAt: Date.now() + (expires_in - 60) * 1000 };
  return access_token;
}

interface GoogleTime {
  date?: string;
  dateTime?: string;
}

interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  start: GoogleTime;
  end: GoogleTime;
}

function toEvent(e: GoogleEvent): CalendarEvent {
  return {
    id: e.id,
    // Google leaves the title out of events marked private.
    title: e.summary || 'Busy',
    location: e.location ?? null,
    allDay: !!e.start.date,
    start: e.start.date ?? e.start.dateTime ?? '',
    end: e.end.date ?? e.end.dateTime ?? '',
  };
}

/** Events that overlap [from, to), in order, with repeating events spelled out. */
export async function listEvents(env: Env, from: Date, to: Date): Promise<CalendarEvent[]> {
  if (!env.GOOGLE_SERVICE_ACCOUNT_KEY || !env.GOOGLE_CALENDAR_ID) {
    if (env.DEV_USER_EMAIL) return sampleEvents(from, to);
    throw new CalendarError(501, 'The calendar isn’t set up yet. See the README.');
  }
  const query = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    maxResults: '2500',
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env.GOOGLE_CALENDAR_ID)}/events?${query}`,
    { headers: { authorization: `Bearer ${await accessToken(env.GOOGLE_SERVICE_ACCOUNT_KEY)}` } },
  );
  if (res.status === 404) {
    throw new CalendarError(502, 'Google can’t find the calendar. Is it shared with the site’s service account?');
  }
  if (!res.ok) throw new Error(`Google Calendar failed (${res.status}): ${await res.text()}`);
  const { items = [] } = (await res.json()) as { items?: GoogleEvent[] };
  return items.filter((e) => e.status !== 'cancelled').map(toEvent);
}

/** The same link Google's "Get shareable link" gives. It only works for people the calendar is shared with. */
export function googleCalendarUrl(env: Env): string | null {
  if (!env.GOOGLE_CALENDAR_ID) return null;
  return `https://calendar.google.com/calendar/u/0?cid=${base64Url(env.GOOGLE_CALENDAR_ID)}`;
}

/** Made-up events for local development. */
function sampleEvents(from: Date, to: Date): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const day = 86_400_000;
  const at = (time: number, hours: number) => new Date(time + hours * 3600_000).toISOString();
  for (let t = Math.floor(from.getTime() / day) * day; t < to.getTime(); t += day) {
    const date = new Date(t);
    const add = (title: string, start: string, end: string, location: string | null = null) =>
      events.push({ id: `${title}-${t}`, title, location, allDay: start.length === 10, start, end });
    if (date.getUTCDate() === 12) add('Alex away', at(t, 0).slice(0, 10), at(t + 3 * day, 0).slice(0, 10));
    if (date.getUTCDay() === 6) add('Garden work party', at(t, 15), at(t, 18), 'Back garden');
    if (date.getUTCDay() === 0) add('House dinner (sample)', at(t, 23), at(t, 25), 'Kitchen');
  }
  return events.filter((e) => Date.parse(e.end) > from.getTime() && Date.parse(e.start) < to.getTime());
}
