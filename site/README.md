# Hexalexagon's own site

The same `hexalexagon.html`, served as static files, plus a small Cloudflare Worker (`worker.js`) and a D1 database (`schema.sql`) for sign-in, saved progress and word notes. The game picks its store by itself: `siteStore` here, `claudeStore` on the Claude page (search `where progress and word notes are kept` in `hexalexagon.html`).

## Try it on this computer

```bash
node site/dev.js
```

It has a pretend Google and prints emails to the terminal. `http://localhost:8787` and `http://127.0.0.1:8787` count as two devices. `node tools/synctest.js` plays devices against the real `worker.js`.

To run it on Cloudflare's own runtime instead (needs Node 22.19 or newer): `npm install` in `site/`, put the settings from the top of `worker.js` in `site/.dev.vars` (never committed; `GOOGLE_AUTH_URL` and `GOOGLE_TOKEN_URL` can point at the pretend Google that `dev.js` serves), then from `site/`:

```bash
npx wrangler d1 execute hexalexagon --local --file schema.sql
```

```bash
npx wrangler dev
```

Tested that way on 2026-12-25 with wrangler 4.177.0. Not yet tried: the real Google, real email, and the site over https.

## Going live: steps only Charlie can do

1. Make a Cloudflare account, and buy the domain there (Registrar).
2. In Google Cloud, make a project and an OAuth client of type "Web application", with the redirect address `https://DOMAIN/auth/google/back`. Ask only for `openid` and `email`. Fill in Branding (home page `https://DOMAIN/`, privacy page `https://DOMAIN/privacy`), prove you own the domain in Search Console, publish the app and submit it for the name check.
3. Approve `privacy.html`: fill in `[DATE]` and `[CONTACT ADDRESS]`.
4. Sign in to Cloudflare's tool and create the database. From `site/`: `npm install`, `npx wrangler login`, `npx wrangler d1 create hexalexagon`. Put the id it prints in `wrangler.jsonc`, along with the Google client ID and the domain.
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
