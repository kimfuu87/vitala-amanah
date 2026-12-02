# vibe-stack-supabase

Next.js 15 + Supabase starter for shipping vibe-coded apps fast. Clone, provision, build.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router, React 19, Server Actions) |
| Language | TypeScript strict |
| Styles | Tailwind CSS v4 (CSS-first, no config file) |
| Auth + DB | Supabase (`@supabase/ssr`) |
| Package manager | Bun |
| Deploy | Vercel |

## Quick start

```bash
bun install
cp .env.example .env.local   # fill in your Supabase keys
bun dev
```

Open http://localhost:3000. Edit `app/page.tsx` to start building.

## Provisioning a new project

Use the `/new-vibe-project <name>` skill (see `claude-dotfiles` repo) which:
1. Clones this template and renames it
2. Creates a new GitHub repo and pushes
3. Creates a Supabase project and injects URL + anon key
4. Creates a Vercel project linked to the GitHub repo
5. Triggers first deploy and returns the preview URL

## Working with AI

See [CLAUDE.md](CLAUDE.md) for conventions. This repo is pre-wired for gstack — start with `/office-hours`.

## Switching to Neon

If you need Postgres without Supabase (e.g. prefer Drizzle ORM + Clerk for auth), a `vibe-stack-neon` variant is planned. For now: fork this and swap `@supabase/ssr` for `drizzle-orm` + `@neondatabase/serverless`, add Clerk or NextAuth.

## Family Continuity release

The public `/demo` walkthrough uses fictional browser state and can be tested without a database or account.
To enable signed-in Family Packs, apply the Family Continuity and billing migrations to the existing Vitala Amanah database before deploying to production. The migrations keep the organiser and previously authored packs in place.

Family invitations can be sent from an email draft or copied into a private message. Acceptance requires the link and a signed-in account matching the invited email. The owner can update the selected snapshot, view the access history or revoke it. The recipient can confirm a handover and update only their assigned tasks.

Use the existing Stripe account and configure its webhook with the events listed in `app/api/stripe/webhooks`. Optional founding annual price IDs in `.env.example` enable the RM149 Pro and RM249 Family offers. Checkout checks the MYR price and interval before opening. Assisted setup requests appear in the admin account-request queue for manual booking and payment.
