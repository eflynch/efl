import { isValidSlug } from '../../../../../src/shared/wiki';
import { error, json, type Handler } from '../../../../../server/env';
import { listRevisions } from '../../../../../server/wiki';

export const onRequestGet: Handler = async ({ env, params }) => {
  const slug = String(params.slug);
  if (!isValidSlug(slug)) return error(400, 'Invalid page name');
  return json(await listRevisions(env.DB, slug));
};
