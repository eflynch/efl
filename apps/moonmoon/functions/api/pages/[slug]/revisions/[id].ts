import { isValidSlug } from '../../../../../src/shared/wiki';
import { error, json, type Handler } from '../../../../../server/env';
import { getRevision } from '../../../../../server/wiki';

export const onRequestGet: Handler = async ({ env, params }) => {
  const slug = String(params.slug);
  const id = Number(params.id);
  if (!isValidSlug(slug) || !Number.isInteger(id)) return error(400, 'Invalid revision');
  const rev = await getRevision(env.DB, slug, id);
  return rev ? json(rev) : error(404, 'No such revision');
};
