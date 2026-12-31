import { json, type Handler } from '../../server/env';
import { isAdmin } from '../../server/housemates';

export const onRequestGet: Handler = async ({ env, data }) =>
  json({ email: data.email, isAdmin: isAdmin(env, data.email) });
