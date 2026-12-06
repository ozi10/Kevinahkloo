# Working with two environments

| | Branch | Where it runs | Database | Who sees it |
|---|---|---|---|---|
| **Dev** | `dev` | Vercel *Preview* deployment (stable link: `dev.kesvinahakloo.com` once added, or the `-git-dev-` URL Vercel shows) | its own Supabase project | you and the team only |
| **Main** | `main` | Vercel *Production*: https://www.kesvinahakloo.com | the live Supabase project | customers |

## Rules
1. Every change starts on `dev`. Never commit straight to `main`.
2. Push `dev`, wait for the Vercel Preview to turn Ready, test there (order, payment reference, emails, `/admin`).
3. When it passes, promote it: open a pull request `dev` → `main` on GitHub and merge it (or `git checkout main && git merge dev && git push`). Vercel deploys `main` to production by itself.
4. Check the live site once, then go back to `dev` (`git checkout dev`).

## Vercel setup (one time)
- **Settings → Git → Production Branch:** `main`. Every other branch, `dev` included, becomes a Preview.
- **Settings → Environment Variables:** each variable is scoped to Production, Preview or both. Give **Preview** its own values for at least:
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` of a **separate dev Supabase project** (run `supabase/schema.sql` and `supabase/migration-002-admin.sql` in it), so test orders never touch real ones
  - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`), `SESSION_SECRET`: use different values from production
  - `UPI_ID` (the same account is fine), `SITE_URL` (the preview address)
  - `ORDER_EMAIL`, so dev order emails go to a test inbox and not the owner's
  - `SMTP_URL`, `MAIL_FROM` (same mailbox is fine); leave `WHATSAPP_*` unset in Preview so no real WhatsApp messages go out
- **Settings → Domains → Add `dev.kesvinahakloo.com`**, choose *Git Branch: dev*, then add the CNAME Vercel shows in GoDaddy.
- Preview deployments are behind Vercel sign-in by default (Deployment Protection) and are kept out of search engines.

## Before promoting
`npm test` passes locally, and the checklist in `GO_LIVE_CHECKLIST.md` still holds.
