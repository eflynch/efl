import { normalizeEmail, type RemoveHousemateResult } from '../../../src/shared/housemates';
import { error, json, type Handler } from '../../../server/env';
import { isAdmin, removeHousemate, signOut } from '../../../server/housemates';

export const onRequestDelete: Handler = async ({ env, params, data }) => {
  let email: string;
  try {
    email = normalizeEmail(decodeURIComponent(String(params.email)));
  } catch {
    return error(400, 'Invalid email address');
  }
  // Keeps admins from locking themselves, or each other, out.
  if (isAdmin(env, email)) return error(400, 'Admins can’t be removed here');
  const housemates = await removeHousemate(env, email);
  const result: RemoveHousemateResult = { housemates, signedOut: await signOut(env, email) };
  console.log(`${data.email} removed housemate ${email}`);
  return json(result);
};
