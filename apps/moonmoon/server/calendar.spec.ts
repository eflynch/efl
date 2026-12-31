/** @jest-environment node */
import { generateKeyPairSync, verify } from 'crypto';

import { googleCalendarUrl, listEvents } from './calendar';
import type { Env } from './env';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = {
  GOOGLE_CALENDAR_ID: 'house@group.calendar.google.com',
  GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({
    client_email: 'robot@example.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }),
} as Env;
const from = new Date('2027-01-01T00:00:00Z');
const to = new Date('2027-02-01T00:00:00Z');
const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

it('signs in as the service account and tidies up events', async () => {
  let assertion = '';
  let asked = new URL('https://x');
  global.fetch = (async (url: string, init: { body?: URLSearchParams; headers?: Record<string, string> }) => {
    if (url.includes('oauth2')) {
      assertion = init.body?.get('assertion') ?? '';
      return new Response('{"access_token":"tok","expires_in":3600}');
    }
    asked = new URL(url);
    expect(init.headers?.['authorization']).toBe('Bearer tok');
    return new Response(
      JSON.stringify({
        items: [
          { id: 'a', summary: 'Dinner', location: 'Kitchen', start: { dateTime: '2027-01-03T19:00:00-05:00' }, end: { dateTime: '2027-01-03T21:00:00-05:00' } },
          { id: 'b', start: { date: '2027-01-05' }, end: { date: '2027-01-06' } },
          { id: 'c', status: 'cancelled', start: { date: '2027-01-05' }, end: { date: '2027-01-06' } },
        ],
      }),
    );
  }) as unknown as typeof fetch;

  const events = await listEvents(env, from, to);
  expect(events.map((e) => [e.title, e.allDay])).toEqual([['Dinner', false], ['Busy', true]]);
  expect(asked.pathname).toBe('/calendar/v3/calendars/house%40group.calendar.google.com/events');
  expect(asked.searchParams.get('singleEvents')).toBe('true');

  const [head, claims, signature] = assertion.split('.');
  expect(verify('sha256', Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
  expect(JSON.parse(Buffer.from(claims, 'base64url').toString()).iss).toBe('robot@example.com');
});

it('never shows sample events in production', async () => {
  await expect(listEvents({} as Env, from, to)).rejects.toMatchObject({ status: 501 });
});

it('links to the calendar in Google Calendar', () => {
  const cid = new URL(googleCalendarUrl(env) ?? '').searchParams.get('cid') ?? '';
  expect(Buffer.from(cid, 'base64url').toString()).toBe(env.GOOGLE_CALENDAR_ID);
  expect(googleCalendarUrl({} as Env)).toBeNull();
});
