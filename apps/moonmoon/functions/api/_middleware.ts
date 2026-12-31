import { authenticate } from '../../server/access';
import { error, type Handler } from '../../server/env';

// Every /api/* request must come from a signed-in housemate.
export const onRequest: Handler = async (ctx) => {
  // Access doesn't guard the *.pages.dev address, so it can't stop a removed
  // housemate's old token there. Only serve the API on the real domain.
  if (!ctx.env.DEV_USER_EMAIL && new URL(ctx.request.url).hostname.endsWith('.pages.dev')) {
    return error(403, 'Use moonmoon.fyi');
  }
  let email: string | null;
  try {
    email = await authenticate(ctx.request, ctx.env);
  } catch (e) {
    console.error(e);
    return error(500, 'Server is not configured for Cloudflare Access');
  }
  if (!email) return error(401, 'Not signed in');
  ctx.data.email = email;
  try {
    return await ctx.next();
  } catch (e) {
    console.error(e);
    return error(500, 'Something went wrong');
  }
};
