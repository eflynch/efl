import { HOME_SLUG, isValidSlug } from '../../../../src/shared/wiki';
import { error, json, type Handler } from '../../../../server/env';
import { deletePage, getPage, savePage, validateSave } from '../../../../server/wiki';

export const onRequestGet: Handler = async ({ env, params }) => {
  const slug = String(params.slug);
  if (!isValidSlug(slug)) return error(400, 'Invalid page name');
  const page = await getPage(env.DB, slug);
  return page ? json(page) : error(404, 'No such page');
};

export const onRequestPut: Handler = async ({ env, params, request, data }) => {
  const slug = String(params.slug);
  if (!isValidSlug(slug)) return error(400, 'Invalid page name');
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return error(400, 'Expected JSON');
  }
  const req = validateSave(input);
  if (typeof req === 'string') return error(400, req);

  const result = await savePage(env.DB, slug, req, data.email);
  if (!result.ok) {
    return json({ error: 'Someone else edited this page while you were editing', current: result.current }, 409);
  }
  return json(result.page);
};

export const onRequestDelete: Handler = async ({ env, params }) => {
  const slug = String(params.slug);
  if (!isValidSlug(slug)) return error(400, 'Invalid page name');
  if (slug === HOME_SLUG) return error(400, 'The home page can’t be deleted');
  return (await deletePage(env.DB, slug)) ? json({ ok: true }) : error(404, 'No such page');
};
