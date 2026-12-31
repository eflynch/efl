import { json, type Handler } from '../../../server/env';
import { listPages } from '../../../server/wiki';

export const onRequestGet: Handler = async ({ env }) => json(await listPages(env.DB));
