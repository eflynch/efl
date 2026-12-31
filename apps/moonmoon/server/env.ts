export interface Env {
  DB: D1Database;
  /** Images added to wiki pages. */
  IMAGES: R2Bucket;
  /** Zero Trust team domain, e.g. "moonmoon.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) tag of the Access application. */
  ACCESS_AUD?: string;
  /** Secret: comma-separated emails of the housemates who manage the housemate list. */
  ADMIN_EMAILS?: string;
  /** Secret: API token that can edit Access groups and revoke sessions, and nothing else. */
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  /** The Access rule group that lists the housemates. */
  ACCESS_GROUP_ID?: string;
  /** Secret: the JSON key of the Google service account the house calendar is shared with. */
  GOOGLE_SERVICE_ACCOUNT_KEY?: string;
  /** Secret, since it can be someone's email address. */
  GOOGLE_CALENDAR_ID?: string;
  /** Secret: the house's Spliit group. Anyone who has this link can open the group. */
  EXPENSES_URL?: string;
  /** Secret: the house's shared Google Drive folder. */
  DRIVE_URL?: string;
  /**
   * Local development only (set in .dev.vars, never in production):
   * pretend every request is signed in as this email.
   */
  DEV_USER_EMAIL?: string;
}

export interface Data extends Record<string, unknown> {
  email: string;
}

export type Handler = PagesFunction<Env, string, Data>;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function error(status: number, message: string): Response {
  return json({ error: message }, status);
}
