# Vitala Amanah on Cloudflare

This branch deploys the organiser to Cloudflare Workers with an empty D1 database. Use Node 24 and the pinned pnpm version. `pnpm build:cloudflare` packages the Next.js application, including the two themes and public demo.

- Bind the D1 database as `AMANAH_DB` and apply both files in `d1/migrations`. To validate locally run `pnpm exec wrangler d1 migrations apply vitala-amanah --local` before `pnpm preview:cloudflare`.
- Use Worker secrets for `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `CRON_SECRET`. Set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the deployed origin and `VITALA_OWNER_EMAIL` to the verified Google account that should have owner access. Allowlist the exact origin plus `/api/auth/callback/google` in Google OAuth. The public demo opens without an account. Google sign-in is required for real records, invitations and trial claims.
- When testing payments, use Stripe test credentials and price IDs. Register the deployed `/api/stripe/webhooks` endpoint and verify a subscription, a failed payment and an expiry before taking live payments. The Cloudflare Worker invokes the expiry workflow at 09:15 Malaysia time.
- The app tracks document locations. It has no R2 binding. The legacy extension endpoint serves fictional values, and adding an asset opens the signed-in web workspace.
- Check database workflows with `pnpm dlx tsx@4.20.6 tests/d1-workspace.integration.ts` on Node 24.

## Cloudflare Workers Builds

Use `pnpm build:cloudflare` as the build command and `pnpm exec wrangler deploy` as the deploy command. Set `NODE_VERSION=24` and `PNPM_VERSION=11.7.0` in the build environment. Apply schema migrations to the bound database with `pnpm exec wrangler d1 migrations apply AMANAH_DB --remote` before routing real users to the Worker.
