import { isValidEmail, normalizeEmail } from '../../../src/shared/housemates';
import { error, json, type Handler } from '../../../server/env';
import { addHousemate, listHousemates } from '../../../server/housemates';

export const onRequestGet: Handler = async ({ env }) => json(await listHousemates(env));

export const onRequestPost: Handler = async ({ env, request, data }) => {
  // Requiring JSON makes browsers preflight (and so block) requests from other sites.
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return error(415, 'Expected JSON');
  }
  const input = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof input?.email === 'string' ? normalizeEmail(input.email) : '';
  if (!isValidEmail(email)) return error(400, 'That doesn’t look like an email address');
  const housemates = await addHousemate(env, email);
  console.log(`${data.email} added housemate ${email}`);
  return json(housemates);
};
