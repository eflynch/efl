import { error, type Handler } from '../../../server/env';
import { isAdmin, NotConfiguredError } from '../../../server/housemates';

// Everything under /api/housemates is for admins only.
export const onRequest: Handler = async (ctx) => {
  if (!isAdmin(ctx.env, ctx.data.email)) return error(403, 'Only admins can manage people');
  try {
    return await ctx.next();
  } catch (e) {
    if (e instanceof NotConfiguredError) return error(501, e.message);
    console.error(e);
    return error(502, 'Cloudflare didn’t accept the request. Nothing may have changed; reload to check.');
  }
};
