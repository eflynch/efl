import { json, type Handler } from '../../server/env';
import { listDeletedPages } from '../../server/wiki';

export const onRequestGet: Handler = async ({ env }) => json(await listDeletedPages(env.DB));
