# 🎭 Discord EmojiKit

A self-hosted custom emoji system for Discord. Use any image as an emoji, host your own pack, or subscribe to someone else's.

**No Nitro required. No emoji slots used. Your images, your server.**

---

## How it works

```
Your Images → Your Server → Public URL → Discord Message
                  ↓
         manifest.json (shareable link)
                  ↓
         Friends subscribe → they get your emojis too
```

There are two roles:

- **Host** — runs the server kit, manages the emoji library, shares their manifest URL
- **Subscriber** — just installs the plugin and pastes a manifest URL from a host

Most people only need to be a subscriber. You only need to host if you want to manage your own pack.

---

## Quick Start (Subscriber)

1. Install [BetterDiscord](https://betterdiscord.app)
2. Download [`EmojiKit.plugin.js`](./plugin/EmojiKit.plugin.js) → place in your BD plugins folder
3. Enable it in Discord Settings → Plugins
4. Click the 😊 button in the chat bar
5. In the setup wizard, paste a manifest URL from a friend or community

Done. You'll see their emojis in the picker immediately.

---

## Self-Hosting Guide

### What you need

- A VPS or server with a public IP (a $6/mo [Hetzner](https://hetzner.com) or [DigitalOcean](https://digitalocean.com) box works great)
- Docker + Docker Compose installed
- A domain name (optional but recommended for HTTPS)

### Step 1 — Clone the server kit

```bash
git clone https://github.com/DrkSun81/discord-emoji-kit
cd discord-emoji-kit/server
```

### Step 2 — Configure your environment

```bash
cp .env.example .env
nano .env
```

Fill in the values:

```env
# Your server's public URL — this is what gets embedded in Discord messages
BASE_URL=https://emojis.yourdomain.com

# A strong random key — generate with: openssl rand -hex 32
API_KEY=your_secret_key_here

# Metadata for your pack (shown to subscribers)
PACK_NAME=My Emoji Pack
PACK_AUTHOR=YourName
```

### Step 3 — SSL Certificate

**Option A: Behind Cloudflare (recommended — free + easy)**

If your domain uses Cloudflare, enable "Full" SSL mode in Cloudflare's dashboard. Cloudflare handles HTTPS between users and Cloudflare, then you can use a self-signed cert between Cloudflare and your server, or just use HTTP internally.

Edit `nginx/nginx.conf` and comment out the redirect block and SSL directives — let Cloudflare handle it.

**Option B: Let's Encrypt with Certbot**

```bash
apt install certbot
certbot certonly --standalone -d emojis.yourdomain.com
cp /etc/letsencrypt/live/emojis.yourdomain.com/fullchain.pem nginx/ssl/cert.pem
cp /etc/letsencrypt/live/emojis.yourdomain.com/privkey.pem nginx/ssl/key.pem
```

**Option C: Behind existing reverse proxy (NPM, Caddy)**

Comment out the nginx SSL block and just run HTTP internally. Your reverse proxy handles the HTTPS termination.

### Step 4 — Start the server

```bash
docker compose up -d
```

Test it:

```bash
curl https://emojis.yourdomain.com/manifest.json
```

You should see a JSON response with your pack info.

### Step 5 — Connect the plugin

In Discord, open EmojiKit settings → Add Pack → "Connect My Server"

- Server URL: `https://emojis.yourdomain.com`
- API Key: the key from your `.env`

### Step 6 — Share your pack

Give your friends this URL:

```
https://emojis.yourdomain.com/manifest.json
```

They paste it in their EmojiKit plugin under "Subscribe to a Pack". They get your full emoji library with no server setup required.

---

## Uploading Emojis

### From the plugin (recommended)

EmojiKit Settings → scroll down to "Upload Emojis" → drag & drop your images

### From the web

`POST https://yourdomain.com/api/emojis`

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -F "files=@my_emoji.png" \
  https://emojis.yourdomain.com/api/emojis
```

### Bulk upload

```bash
# Upload a whole folder
for f in ./my_emojis/*.png; do
  curl -X POST \
    -H "Authorization: Bearer YOUR_API_KEY" \
    -F "files=@$f" \
    https://emojis.yourdomain.com/api/emojis
done
```

### Supported formats

`PNG`, `GIF` (animated), `JPG`, `JPEG`, `WEBP`

Max 2MB per file (configurable in `.env`).

---

## API Reference

All write endpoints require `Authorization: Bearer YOUR_API_KEY`.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/manifest.json` | None | Public pack manifest (share this) |
| GET | `/api/emojis` | ✓ | List all emojis |
| POST | `/api/emojis` | ✓ | Upload one or more images |
| DELETE | `/api/emojis/:filename` | ✓ | Delete an emoji |
| PATCH | `/api/emojis/:filename` | ✓ | Rename an emoji |
| GET | `/health` | None | Health check |

---

## Updating

```bash
cd discord-emoji-kit/server
git pull
docker compose up -d --build
```

Your emoji data lives in a Docker volume and won't be affected.

---

## Firewall

Only ports 80 and 443 need to be open publicly. The API port (3000) is internal-only.

```bash
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 22/tcp
ufw enable
```

---

## FAQ

**Can other people use my emojis as reactions?**
No — Discord reactions require the emoji to be uploaded to a Discord server. This system handles inline message images only.

**Is this against Discord's ToS?**
Using BetterDiscord is against Discord's ToS. Use at your own discretion, same as any BD plugin.

**How many emojis can I host?**
As many as your disk holds. There's no hard limit in the server kit.

**Can I use a Samba/NFS share as the source?**
Not directly — Discord needs a public HTTPS URL. But you can mount your NAS share on the server and point the Docker volume at it, so your NAS effectively becomes the emoji store.

**Can I run multiple packs on one server?**
Not yet in v1 — one server = one pack. Multi-pack support per server is planned.

---

## Project Structure

```
discord-emoji-kit/
├── plugin/
│   └── EmojiKit.plugin.js     # BetterDiscord plugin
└── server/
    ├── docker-compose.yml
    ├── .env.example
    ├── nginx/
    │   └── nginx.conf
    └── api/
        ├── Dockerfile
        ├── package.json
        └── index.js
```

---

## Contributing

PRs welcome. Ideas for future versions:
- Vencord plugin port
- Web UI for managing emojis without the plugin
- Multi-pack support per server instance
- Pack discovery / community registry
- Sync from local folder (via companion desktop app)

---

## License

MIT
