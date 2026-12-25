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

Tested that way on 2026-12-25 with wrangler 4.177.0.

## Where it lives

Live at https://hexalexagon.com since 2026-12-25, with Google sign-in only. Real Google sign-in and saving have been tried there; emailed links haven't.

- Cloudflare (Charlie's account): the domain, the Worker, the D1 database, and `hello@hexalexagon.com`, which forwards to Charlie. The `google-site-verification` DNS record must stay, or Google stops trusting the domain.
- Google Cloud (Charlie's account): project `hexalexagon`, client "Hexalexagon website", asking only for `openid` and `email`. The support address is the group `hexalexagon-help@googlegroups.com`. Changing the app's name, home page or privacy link means redoing the name check under Branding.
- Secrets: `GOOGLE_CLIENT_SECRET` and `PEPPER`, put there by Charlie with `node site/secrets.js`. `PEPPER` keys the scrambled email addresses; a copy is in Charlie's Mac Keychain as `hexalexagon-pepper`. **Never change or lose it**: players who use emailed links would lose their way back to their accounts.
- Not done: emailed links. They need a Resend account with the domain verified, `RESEND_KEY` entered by Charlie with `npx wrangler secret put RESEND_KEY`, `MAIL_FROM` in `wrangler.jsonc`, and a build with `--email`.

## Deploying (from `site/`)

```bash
node build.js && npx wrangler deploy
```

If `schema.sql` changed, run this first:

```bash
npx wrangler d1 execute hexalexagon --remote --file schema.sql
```

Not done yet: set `NEW_SITE` near the top of the script in `hexalexagon.html` and republish the Claude page, so it offers to carry progress over.

## Running it

- Word fixes without a new release: edit `live-words.json`, then build and deploy. Same limits as the Claude page's `dict/words`: bonus words only, so puzzle codes never change.
- Read players' word notes: `npx wrangler d1 execute hexalexagon --remote --command "SELECT field, w, SUM(n) AS n FROM notes GROUP BY field, w ORDER BY n DESC"`
- Free-plan limits, checked 2026-12-25: 100,000 Worker requests and 100,000 rows written a day; static files don't count. Past that, saving stops until midnight UTC and the game says it is trying again. A save costs two requests, so a player active for 20 minutes uses roughly 80. The paid plan is $5 a month. Resend's free plan is 100 emails a day; the Worker stops at 90.
