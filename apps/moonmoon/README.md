# Moon Moon Farm — moonmoon.fyi

House website for the Moon Moon Farm co-op.

| Path | What | Who can see it |
| --- | --- | --- |
| `/` | Public landing page (`src/app/public/landing.tsx`) | Everyone |
| `/house` | House home: the wiki's `home` page + recent changes | Housemates |
| `/house/wiki` | Wiki index, `/house/wiki/:slug`, `…/edit`, `…/history` | Housemates |
| `/house/calendar` | The house's Google Calendar, view-only | Housemates |
| `/house/images` | Every uploaded image, where it's used, and a delete button | Housemates |
| `/house/username` | Pick the name others see on your edits | Housemates |
| `/house/people` | Add and remove the people who can sign in | Admins |
| `/api/*` | Wiki API (Pages Functions in `functions/`) | Housemates |

Everything runs on Cloudflare:

- **Pages** hosts the static React build and runs `functions/` as the API.
- **D1** (SQLite) stores the wiki: `pages` holds the current text, `revisions` keeps every saved version. `usernames` maps each email to the name its owner picked; edits are stored by email, so a new name shows on old edits too. The schema is in `migrations/`.
- **R2** stores images added to wiki pages, in the `moonmoon-images` bucket. They are served through `/api/images/*`, so only housemates can see them. Keep the bucket itself private. Deleting an image is permanent; old revisions that used it show a broken image.
- **Access** (Zero Trust) puts a login in front of `/house*` and `/api/*`. Whoever is in the "Housemates" Access rule group is a housemate; the app has no accounts of its own. Admins (`ADMIN_EMAILS`) edit that group from `/house/people`. As a second line of defense, the API also checks the Access JWT itself (`server/access.ts`).

Deleting a page keeps its revisions. Deleted pages are listed at the bottom of `/house/wiki` and can be restored from their history. The `home` page can't be deleted.

Saves use optimistic concurrency. The editor sends the version it started from. If someone saved in the meantime, the API answers `409`, and the editor shows the other person's text so you can merge by hand.

## Local development

```sh
cp apps/moonmoon/.dev.vars.example apps/moonmoon/.dev.vars   # sets DEV_USER_EMAIL
npx nx run moonmoon:db-migrate-local                          # create the local D1 database
npx nx run moonmoon:dev                                       # API on :8788, app on http://localhost:4300
```

Access doesn't exist locally. In its place, `DEV_USER_EMAIL` in `.dev.vars` signs every request in as that address. The calendar shows sample events. The People page edits a made-up list that resets when the dev server reloads. `.dev.vars` is never deployed; don't set that variable in Cloudflare.

`wrangler pages dev` (4.x) doesn't take bindings from `wrangler.toml`, so the `api` target passes `--d1 DB=…` and `--r2 IMAGES=…` explicitly. The id must match `preview_database_id` in `wrangler.toml`, which is where the local migrations were applied.

Other targets:

- `npx jest -c apps/moonmoon/jest.config.ts`: unit tests. `nx test` currently fails workspace-wide on a missing external-dependency error.
- `npx nx run moonmoon:typecheck-functions`: type-check the API code.

## One-time setup

1. **DNS.** Add `moonmoon.fyi` to your Cloudflare account and point the registrar's nameservers at Cloudflare.
2. **Database.** Run this from `apps/moonmoon`:
   ```sh
   npx wrangler login
   npx wrangler d1 create moonmoon
   ```
   Then paste the printed `database_id` into `wrangler.toml`.
3. **Image bucket.** Enable R2 in the Cloudflare dashboard, then run `npx wrangler r2 bucket create moonmoon-images`.
4. **Pages project.** Run `npx wrangler pages project create moonmoon --production-branch main`. Then, in the dashboard, go to Workers & Pages → moonmoon → Custom domains and add `moonmoon.fyi` (optionally `www.moonmoon.fyi` too).
5. **Access.** In Zero Trust:
   1. Under Settings → Authentication, add the **One-time PIN** login method. Optionally add Google as well.
   2. Under Access → Applications, add a **Self-hosted** application named "Moon Moon Farm house" with these destinations: `moonmoon.fyi/house`, `moonmoon.fyi/house/*` and `moonmoon.fyi/api/*`.
   3. Create a **rule group** named "Housemates" with the Include rule "Emails", listing at least the admins. Give the application an **Allow** policy whose only Include rule is that group. Don't also list emails in the policy itself: the site can't see or remove those.
   4. Copy the application's **AUD tag** and your **team domain** (`<team>.cloudflareaccess.com`) into `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN` in `wrangler.toml`.

   The API refuses every request until both values are set.
6. **People page.** Put your account id and the rule group's id into `CF_ACCOUNT_ID` and `ACCESS_GROUP_ID` in `wrangler.toml`. Create an API token for this account with only **Access: Groups → Edit** and **Access: Organizations → Revoke**. (If removing someone reports that they couldn't be signed out, the token needs **Access: Organizations → Edit** instead.) Then, from `apps/moonmoon`:
   ```sh
   npx wrangler pages secret put CF_API_TOKEN --project-name moonmoon
   npx wrangler pages secret put ADMIN_EMAILS --project-name moonmoon   # comma-separated
   ```
7. **Calendar** (optional; the site works without it).
   1. In [Google Cloud](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
   2. Under IAM & Admin → Service Accounts, create a service account. It needs no roles. Under its Keys tab, add a **JSON** key and download it. If Google says key creation is blocked, your Google organization forbids it; use a project under a personal account.
   3. In Google Calendar, open the house calendar's settings and share it with the service account's email address, with permission **See all event details**. Copy the **Calendar ID** from "Integrate calendar".
   4. From `apps/moonmoon`:
      ```sh
      npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_KEY --project-name moonmoon < path/to/key.json
      npx wrangler pages secret put GOOGLE_CALENDAR_ID --project-name moonmoon
      ```
      Then delete the downloaded key file. Never commit it.
8. **Links in the navbar** (optional). Each appears once its secret is set. Run these and paste the link when asked:
   ```sh
   npx wrangler pages secret put EXPENSES_URL --project-name moonmoon   # the house's Spliit group
   npx wrangler pages secret put DRIVE_URL --project-name moonmoon      # the shared Google Drive folder
   ```
   Keep the links out of git: anyone with the Spliit link can open the group. (Spliit doesn't allow being embedded in other sites.)
9. Deploy (below). Then check Workers & Pages → moonmoon → Settings → Bindings: there should be `DB` and `IMAGES` bindings and the two `ACCESS_*` variables.

**Adding or removing a housemate:** an admin does it at `/house/people`; removing someone also ends their sessions. Editing the rule group in the Cloudflare dashboard works too.

**Changing who is an admin:** set the `ADMIN_EMAILS` secret again and redeploy. An admin must also be in the rule group to sign in.

## Deploy

```sh
npx nx run moonmoon:deploy
```

This type-checks the API, builds the app, applies any new D1 migrations to production, and runs `wrangler pages deploy`.

## Ideas for later

- Full-text search: D1 supports FTS5.
- A chore rotation under `/house`.
