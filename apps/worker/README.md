# GuildNest NestMate — Cloudflare Worker

This is the HTTP-interactions replacement for the existing Gateway bot. The original apps/bot implementation remains untouched during migration.

## Required Worker secrets
- DISCORD_PUBLIC_KEY — Discord Developer Portal → General Information → Public Key.
- DISCORD_BOT_TOKEN — Bot token; never commit it.

The application ID is configured in wrangler.toml. Optional variables: TICKET_CATEGORY_ID, TICKET_STAFF_ROLE_ID, TICKET_LOG_CHANNEL_ID, UPDATES_CHANNEL_ID, BUG_REPORTS_CHANNEL_ID, SUGGESTIONS_CHANNEL_ID, FEEDBACK_CHANNEL_ID.

## Local development
From this directory:
```sh
npm install
# Create .dev.vars with DISCORD_PUBLIC_KEY= and DISCORD_BOT_TOKEN=
npm run typecheck
npm run dev
```

## Register commands
From the repository root, run `npm run register:worker-commands`. Set `DISCORD_BOT_TOKEN` and `DISCORD_APPLICATION_ID` in your shell first. Optionally set `DISCORD_GUILD_ID` to register commands in a test server.

## GitHub auto-deploy (optional)
Add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The included GitHub Actions workflow deploys the Worker from `main` when those secrets are present. The website remains on Vercel.

## Wrangler environments

- Local development uses the top-level configuration: `npm run dev`.
- Production deploys to the existing `guildnest` Worker: `npx wrangler deploy --env production`.
- Development deploys to the isolated `guildnest-development` Worker: `npx wrangler deploy --env development`.

The production environment uses the existing Discord application ID. The development environment intentionally contains a placeholder application ID so it cannot accidentally take over the production Discord application's interaction endpoint. Create a separate Discord application for development, then replace `SET_DEVELOPMENT_DISCORD_APPLICATION_ID_BEFORE_DEPLOY` in `wrangler.toml` with that application's ID before deploying development.

Wrangler environment variables are separate per environment. Set `DISCORD_PUBLIC_KEY` and `DISCORD_BOT_TOKEN` as secrets for each environment (for example, `npx wrangler secret put DISCORD_BOT_TOKEN --env production` and repeat with `--env development`). Add any optional channel/role IDs under the matching `[env.production.vars]` or `[env.development.vars]` table; do not put tokens or private keys in `wrangler.toml`. The development app also needs its own interaction endpoint configured in the Discord Developer Portal.

## Deploy
```sh
npx wrangler secret put DISCORD_PUBLIC_KEY
npx wrangler secret put DISCORD_BOT_TOKEN
npm run deploy
```
Then set Discord Developer Portal → General Information → Interactions Endpoint URL to https://guildnest-nestmate.<your-subdomain>.workers.dev/interactions.

The endpoint verifies Ed25519 signatures and responds to Discord PING. HTTP interactions support slash commands, buttons, and modals, but do not deliver member-join, message, or presence Gateway events. The old Gateway code is intentionally retained until the Worker is deployed and all tests pass.
