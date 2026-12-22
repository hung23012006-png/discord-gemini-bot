# discord-gemini-bot

Serverless Discord bot that connects Google Gemini AI (`gemini-3.5-flash-lite`) to Discord channels via Cloudflare Workers and HTTP Interactions.

Send a `/chat` command in Discord and get instant AI assistance back — running 24/7 on the edge with zero server maintenance and no WebSocket gateway required.

## Features

* **Slash commands** — `/chat <prompt>` for clean, native Discord interactions
* **Serverless & 24/7 uptime** — runs on Cloudflare Workers edge network (free-tier friendly, no VPS or local machine needed)
* **Deferred responses** — immediately acknowledges commands with a "thinking..." state and processes Gemini API calls asynchronously via `ctx.waitUntil`
* **Cryptographic verification** — validates every incoming Discord request using Ed25519 signatures (`discord-interactions`)
* **Smart length handling** — automatically formats and caps responses to comply with Discord's 2,000-character message limit
* **Powered by Gemini** — uses `gemini-3.5-flash-lite` via the Google Generative Language API

## Prerequisites

* **Node.js >= 18**
* **Cloudflare account** (for deploying Workers via Wrangler)
* **Discord Application** with a Bot Token, Application ID, and Public Key ([Discord Developer Portal](https://discord.com/developers/applications))
* **Gemini API Key** ([Google AI Studio](https://aistudio.google.com/api-keys))

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/hung23012006-png/discord-gemini-bot.git
cd discord-gemini-bot

# 2. Install dependencies
npm install

# 3. Configure Cloudflare Worker secrets
npx wrangler secret put DISCORD_PUBLIC_KEY
npx wrangler secret put GEMINI_API_KEY

# 4. Deploy to Cloudflare Workers
npx wrangler deploy
```

After deploying, copy the generated `https://discord-gemini-bot.<your-subdomain>.workers.dev` URL for the Discord setup below.

## Configuration

Secrets are managed securely via Cloudflare Workers Secrets (never committed to Git):

| Secret | Description | Source |
| :--- | :--- | :--- |
| `DISCORD_PUBLIC_KEY` | Verifies Ed25519 request signatures from Discord | Discord Developer Portal → General Information |
| `GEMINI_API_KEY` | Authenticates requests to the Gemini API | Google AI Studio → API Keys |

## Discord Bot Setup

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and create a new application.
2. Under **General Information**, copy your **Application ID** and **Public Key**.
3. Under **Bot**, reset/copy your **Bot Token**.
4. Under **OAuth2 → URL Generator**:
   * Select scopes: `bot` and `applications.commands`.
   * Select bot permissions: `View Channels`, `Send Messages`, `Embed Links`, `Read Message History`, `Use Slash Commands`.
   * Choose **Guild Install**, open the generated URL, and invite the bot to your server.
5. Register the `/chat` slash command using a one-time script (`node register.js` with your `APPLICATION_ID` and `BOT_TOKEN`), then delete the script to keep your token safe.
6. Back in **General Information**, paste your Cloudflare Worker URL into **Interactions Endpoint URL** and click **Save Changes**.

## Usage

### Discord Commands

| Command | Description |
| :--- | :--- |
| `/chat <prompt>` | Send a question or coding prompt to Gemini AI |

### Wrangler CLI Commands

```bash
# Deploy latest changes to Cloudflare Workers
npx wrangler deploy

# Stream real-time logs for debugging
npx wrangler tail

# Update or rotate API secrets
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put DISCORD_PUBLIC_KEY
```

## Development

```bash
# Run locally with Wrangler dev server
npx wrangler dev

# Deploy to production
npx wrangler deploy
```

To switch Gemini models, update the endpoint URL in `src/index.js`:

```javascript
const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
```

## Architecture

```text
Discord User
    ↓  /chat <prompt>
Discord API (HTTP Interactions)
    ↓  POST + Ed25519 signature headers
Cloudflare Worker (src/index.js)
    ├─ verifyKey() ──► 401 if invalid
    ├─ PING ─────────► PONG (endpoint verification)
    └─ /chat ────────► Immediate DEFERRED response ("thinking...")
                           ↓  ctx.waitUntil() background task
                       Google Gemini API (gemini-3.5-flash-lite)
                           ↓  generated response (capped < 2000 chars)
                       Discord Webhook PATCH (@original)
                           ↓
                       Discord Channel Message
```

## License

MIT
