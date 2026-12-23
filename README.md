# GuildNest

GuildNest is a modular Discord community management platform. **NestMate** is its Discord bot companion.

The project is organized as a small monorepo:

- `apps/bot` — NestMate Discord bot (TypeScript + discord.js)
- `apps/web` — responsive GuildNest dashboard (Next.js + TypeScript)
- `packages/shared` — shared code planned for later milestones
- `packages/modules` — modular feature foundation planned for later milestones

## Requirements

- Node.js 20 or newer (use the current LTS release)
- npm, included with the Node.js installer
- A Discord application and bot created in the Discord Developer Portal to run NestMate

## Install dependencies

From the repository root:

```powershell
npm install
```

## Configure Discord sign-in on Vercel

In the Discord Developer Portal, open your application and add this exact redirect URI under OAuth2 Redirects:

`https://guildnest.vercel.app/api/auth/callback`

Use this exact URL in both the Discord Developer Portal OAuth2 Redirects list and the Vercel `DISCORD_REDIRECT_URI` environment variable. Add these environment variables to the Vercel project (Production and Preview as appropriate):

- `DISCORD_CLIENT_ID` — your Discord application/client ID
- `DISCORD_CLIENT_SECRET` — the OAuth2 client secret from the Developer Portal; keep it private
- `DISCORD_REDIRECT_URI` — the exact callback URL above
- `SESSION_SECRET` — a random secret of at least 32 characters, used to encrypt the session cookie

You can generate a strong session secret locally with Node.js using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit real values to GitHub or paste secrets into chat. After setting variables, redeploy the Vercel project.

The bot token is separate from the OAuth client secret. Discord login does not automatically connect the bot or implement module actions.

## Run the dashboard

```powershell
npm run dev:web
```

Open http://localhost:3000. The dashboard supports Discord OAuth sign-in and lists servers where the signed-in user has management permissions. A dashboard status panel refreshes the session and managed-server list every 30 seconds while the page is open. Configure the Discord OAuth environment variables below before sign-in will work.

## Run NestMate locally

1. Copy `.env.example` to a file named `.env` in the repository root.
2. Fill in `DISCORD_BOT_TOKEN` and `DISCORD_APPLICATION_ID` in that local file. Optionally set `DISCORD_GUILD_ID` to register commands to one test server first.
3. Register commands:

   ```powershell
   npm run register:commands
   ```

4. Start the bot:

   ```powershell
   npm run dev:bot
   ```

Never paste your bot token into chat, screenshots, source code, or GitHub. If a token is accidentally exposed, reset it in the Discord Developer Portal.

## Support tickets

A server manager with **Manage Server** permission can run `/ticket-panel` in the channel where members should open tickets. Members press **Open a support ticket** to create a private channel. The ticket owner and configured staff role can see it; staff can claim tickets, and the owner or staff can close them. Closed tickets are retained for staff reference.

NestMate needs these Discord permissions to operate the ticket system:

- View Channels
- Send Messages
- Read Message History
- Manage Channels
- Embed Links

Optional Render environment variables (set the values to IDs from your Discord server; leave blank to skip each option):

- `TICKET_CATEGORY_ID` — create ticket channels under this category
- `TICKET_STAFF_ROLE_ID` — grant this role access to tickets and allow its members to claim tickets
- `TICKET_LOG_CHANNEL_ID` — send a short log message when a ticket is closed

Set optional values in Render's service environment settings, not in source code. Never add bot tokens or other secrets to GitHub. If you change environment variables, redeploy the service.

## Checks

```powershell
npm run typecheck:bot
npm run typecheck:web
npm run build:web
```

## Project status

NestMate currently registers 19 slash commands:

- **Guidance and discovery:** `/help`, `/module`
- **Server management:** `/setup`, `/sync`, `/remodel-preview`, `/remodel-apply`, `/staff-center`
- **Community:** `/welcome-panel`, `/rules-panel`, `/community-panel`, `/post-update`, `/about-me`
- **Support:** `/ticket-panel`
- **Moderation:** `/warn`, `/timeout`, `/kick`, `/ban`
- **Applications and diagnostics:** `/application-panel`, `/logs-status`

The bot includes private ticket creation and staff claiming/closing, welcome and rules panels, community forms, member profiles, basic applications with staff decisions, moderation commands with permission and role-hierarchy checks, and configurable activity/moderation event logs. Activity logs intentionally do not copy message content. The dashboard supports Discord OAuth sign-in and managed-server listing when its environment variables are configured.

### Safe server changes

Setup, sync, and remodel commands can create missing items or make the changes described by their previews. Review `/remodel-preview` before `/remodel-apply`. The full remodel reuses matching resources and safely renames known legacy channels into their official destinations only when those destinations do not already exist; messages and custom channel overwrites are preserved. It leaves old categories and unmatched or conflicting legacy channels in place for manual review and never deletes existing server content. The Staff Center command avoids duplicates and does not overwrite permissions on an existing STAFF category.

### Configuration notes

- Set `APPLICATIONS_CHANNEL_ID` to a staff-only application review channel, or create `#staff-applications`.
- Set `ACTIVITY_LOG_CHANNEL_ID` to the desired activity destination, or create `#server-logs`.
- Set `MODERATION_LOG_CHANNEL_ID` to a verified staff-only moderation log destination, or create `#moderation-logs`.
- Use `/logs-status` to check whether the configured destinations are ready.
- Ticket transcripts are not currently implemented; ticket close logging is a short event notification.

We are keeping development free-first. Do not add paid services or subscriptions without explicit approval.
