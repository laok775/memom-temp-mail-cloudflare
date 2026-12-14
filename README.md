# memom-temp-mail-cloudflare

Run your own temp email service on a domain you own: Cloudflare Email Routing receives the mail, a small Email Worker parses it, and a self-hosted [TempFastMail](https://github.com/kasteckis/TempFastMail) inbox stores and shows it. No mail server to run.

- **Live demo:** https://tfm.memom.mom/
- **Full guide:** https://tfm.memom.mom/guides/cloudflare-temp-email
- **Public API:** https://tfm.memom.mom/developers

This repository holds the pieces we use for [Memom Temp Mail](https://tfm.memom.mom/): the Email Worker and small API examples. The inbox app itself is the upstream TempFastMail project.

## How it works

```mermaid
flowchart LR
    S[Sender] -->|SMTP| R["Cloudflare Email Routing<br/>catch-all rule"]
    R -->|Send to a Worker| W["Email Worker<br/>postal-mime parses MIME"]
    W -->|"POST /api/email (JSON)<br/>Authorization: shared key"| A["Self-hosted TempFastMail<br/>Symfony + SQLite in Docker"]
    A --> U[Web inbox and REST API]
```

1. **Email Routing** accepts mail for every address on the domain through a catch-all rule.
2. The rule hands each message to the **Email Worker**, which parses the raw message with [postal-mime](https://github.com/postalsys/postal-mime) and posts JSON to the app.
3. **TempFastMail** checks the shared key, matches the envelope recipient (`real_to`) to an inbox and stores the message. It answers `201` when the message is stored.

Text-only messages have no HTML part, so the Worker wraps the text body in `<pre>` before sending it. Attachment bytes aren't forwarded; only their names and types go into `metadata`.

## Repository layout

```
.
├── README.md
├── LICENSE                  GPL-3.0 (same as upstream TempFastMail)
├── worker/                  Cloudflare Email Worker
│   ├── src/index.js
│   ├── wrangler.toml        placeholders only
│   ├── package.json
│   └── .dev.vars.example
└── examples/                Memom public API, minimal clients
    ├── curl.sh
    ├── python_example.py
    └── node_example.mjs
```

## Quick start

You need a domain on Cloudflare (a spare domain or subdomain is best: the catch-all rule takes over its mail), a server with Docker reachable over HTTPS, and Node.js 18+ for `wrangler`.

### 1. Run the inbox app

```yaml
services:
  tempfastmail:
    image: kasteckis/tempfastmail:latest
    environment:
      CREATE_RECEIVED_EMAIL_API_AUTHORIZATION_KEY: <long-random-string>  # e.g. openssl rand -hex 32
      DEFAULT_URI: https://mail.example.com
    ports:
      - "80:80"
    volumes:
      - ./sqlite:/app/sqlite
```

Put it behind HTTPS (a reverse proxy, or proxy the hostname through Cloudflare). Read the upstream README for the default admin login, and change it.

### 2. Enable Email Routing

Cloudflare dashboard → your domain → **Email → Email Routing** → enable it and let Cloudflare add the MX and SPF records. Remove MX records that point elsewhere.

### 3. Deploy the Worker

```bash
cd worker
npm install
# edit wrangler.toml: set INBOX_URL to your app's public URL (no trailing slash)
npx wrangler login
npx wrangler secret put INBOX_KEY   # paste the same value as CREATE_RECEIVED_EMAIL_API_AUTHORIZATION_KEY
npx wrangler deploy
```

The key is stored as a Worker secret. Don't put it in `wrangler.toml` or commit it.

### 4. Route all addresses to the Worker

**Email Routing → Routing rules** → enable **Catch-all** → action **Send to a Worker** → pick the Worker you deployed.

### 5. Test

Create an address in the app and send it a message from your normal mailbox. It should show up within seconds. If it doesn't, run `npx wrangler tail` and send again:

| Worker log | Meaning |
|---|---|
| no error | the app answered `201`, the message is stored |
| `inbox returned 401` | the Worker's `INBOX_KEY` doesn't match the app's key |
| `inbox returned 422` | a required field (such as `real_to`) was missing |

## Before opening it to the public

A public temp mail site attracts bots fast. What helped us on Memom:

- **Only accept traffic from Cloudflare at the origin**, so nobody can skip Cloudflare or fake the visitor IP header.
- **Rate-limit inbox creation per IP**, grouping IPv6 by /64, and put a human check such as [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) in front of anonymous creation.
- **Treat the ingest key like a password.** Anyone holding it can insert mail. Rotate it if it leaks.
- **Decide on retention** and state it on the site; a catch-all inbox grows quickly.

Email Routing only receives mail. Sending needs a separate outbound service, which a temp inbox usually doesn't need.

## Using the hosted API instead

If you'd rather not host anything, Memom has a small REST API for signed-in users. Sign in at https://tfm.memom.mom/, open **My mailboxes** and generate a key (`meow_…`) from the API panel. Each key allows 60 requests a minute.

| Method & path | What it does |
|---|---|
| `GET /api/v1/me` | Key check: user and quota |
| `GET /api/v1/mailboxes` | Your inboxes with unread counts |
| `POST /api/v1/mailboxes` | Create an inbox; optional body `{"prefix":"..."}` |
| `GET /api/v1/mailboxes/{address}/emails` | List messages; `?unread_only=1&limit=50` |
| `GET /api/v1/mailboxes/{address}/emails/{id}` | One message with HTML; `?mark_read=1` marks it read |

Each message carries a `verification_code` field that the service has already extracted (or `null`). Error responses have `"ok": false` and a `message` (currently often in Chinese). See https://tfm.memom.mom/developers for every endpoint.

```bash
export MEMOM_API_KEY=meow_xxx
./examples/curl.sh my-prefix          # needs curl and jq
python examples/python_example.py     # needs requests
node examples/node_example.mjs        # Node.js 18+
```

Each example checks the key, creates an inbox, then polls for unread mail for up to two minutes and prints the sender, subject and verification code. Creating an inbox uses one of your account's slots.

## Credits

- [kasteckis/TempFastMail](https://github.com/kasteckis/TempFastMail) by @kasteckis: the open-source inbox app this setup is built on. Memom runs a fork of it.
- [kasteckis/cloudflare-email-worker-html-parser](https://github.com/kasteckis/cloudflare-email-worker-html-parser): the author's original Email Worker, which defined the JSON payload the app expects. The Worker here is a rewrite of the same idea.
- [postal-mime](https://github.com/postalsys/postal-mime) for MIME parsing inside Workers.

## License

GPL-3.0-or-later, the same license as upstream TempFastMail. See [LICENSE](LICENSE).
