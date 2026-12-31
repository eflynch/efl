import type { HouseLink } from '../../src/shared/links';
import { json, type Env, type Handler } from '../../server/env';
import { isAdmin } from '../../server/housemates';

// Only signed-in housemates get these; the links themselves may grant access.
function houseLinks(env: Env): HouseLink[] {
  const links = [
    { label: 'Expenses', url: env.EXPENSES_URL },
    { label: 'Drive', url: env.DRIVE_URL },
  ];
  return links.filter((l): l is HouseLink => !!l.url?.startsWith('https://'));
}

export const onRequestGet: Handler = async ({ env, data }) =>
  json({
    email: data.email,
    isAdmin: isAdmin(env, data.email),
    links: houseLinks(env),
  });
