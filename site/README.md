# Hexalexagon's own site

The same `hexalexagon.html`, served as static files, plus a small Cloudflare Worker (`worker.js`) and a D1 database (`schema.sql`) for sign-in, saved progress and word notes. The game picks its store by itself: `siteStore` here, `claudeStore` on the Claude page (search `where progress and word notes are kept` in `hexalexagon.html`).

## Try it on this computer

```bash
node site/dev.js
```

It has a pretend Google and prints emails to the terminal. `http://localhost:8787` and `http://127.0.0.1:8787` count as two devices. `node tools/synctest.js` plays devices against the real `worker.js`.

Not yet tried: Cloudflare's own runtime, the real Google, and real email. Locally, SQLite stands in for D1.

## Going live: steps only Charlie can do

1. Make a Cloudflare account, and buy the domain there (Registrar).
2. In Google Cloud, make a project and an OAuth client of type "Web application", with the redirect address `https://DOMAIN/auth/google/back`. Ask only for `openid` and `email`. Fill in Branding (home page `https://DOMAIN/`, privacy page `https://DOMAIN/privacy`), prove you own the domain in Search Console, publish the app and submit it for the name check.
3. Approve `privacy.html`: fill in `[DATE]` and `[CONTACT ADDRESS]`.
4. Say yes to installing Cloudflare's tool, sign it in, and create the database:
   `npm install --prefix site wrangler`, then from `site/`: `npx wrangler login`, `npx wrangler d1 create hexalexagon`. Put the id it prints in `wrangler.jsonc`, along with the Google client ID and the domain.
5. Enter the secrets yourself (from `site/`): `npx wrangler secret put GOOGLE_CLIENT_SECRET` and `npx wrangler secret put PEPPER`. PEPPER is any long random password. **Keep a copy in your password manager**: without it, players who use emailed links lose their way back to their accounts.
6. Later, for emailed links: a Resend account with the domain verified, `npx wrangler secret put RESEND_KEY`, and `MAIL_FROM` in `wrangler.jsonc`. Then build with `--email`.

## Deploying (from `site/`)

```bash
npx wrangler d1 execute hexalexagon --remote --file schema.sql
```

```bash
node build.js && npx wrangler deploy
```

After that, set `NEW_SITE` near the top of the script in `hexalexagon.html` and republish the Claude page, so it offers to carry progress over.

## Running it

- Word fixes without a new release: edit `live-words.json`, then build and deploy. Same limits as the Claude page's `dict/words`: bonus words only, so puzzle codes never change.
- Read players' word notes: `npx wrangler d1 execute hexalexagon --remote --command "SELECT field, w, SUM(n) AS n FROM notes GROUP BY field, w ORDER BY n DESC"`
- Free-plan limits, checked 2026-12-25: 100,000 Worker requests and 100,000 rows written a day; static files don't count. Past that, saving stops until midnight UTC and the game says it is trying again. A save costs two requests, so a player active for 20 minutes uses roughly 80. The paid plan is $5 a month. Resend's free plan is 100 emails a day; the Worker stops at 90.
