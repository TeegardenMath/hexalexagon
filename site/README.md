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

## Going live

Charlie, in this order:

1. Sign up to Cloudflare in Chrome ("Google" on its sign-up page is quickest) and buy the domain.
2. Run `npx wrangler login` from `site/` and click Allow.
3. In Google Cloud, press "Download JSON" on the client Claude has made, then run `node site/secrets.js`. It passes on the Google secret, makes up `PEPPER` (which keys the scrambled email addresses) and keeps a copy in this Mac's Keychain as `hexalexagon-pepper`. **Never change or lose it**: players who use emailed links would lose their way back to their accounts.

Claude does the rest, asking first where it matters (agreeing to terms, putting the site or the Google app live, setting up mail forwarding, changing the Claude page):

- `npx wrangler d1 create hexalexagon`, then the id and domain in `wrangler.jsonc`, the schema, and the deploy.
- Google Cloud: a project, the consent screen (home page `https://DOMAIN/`, privacy page `https://DOMAIN/privacy`), and a "Web application" client with the redirect address `https://DOMAIN/auth/google/back`, asking only for `openid` and `email`. Then the Search Console record that proves the domain is ours, and the name check.
- `privacy.html`: the date, and a contact address at the domain that Cloudflare forwards, so no personal address is published.
- Later, for emailed links: Resend, with the domain verified. Charlie makes the account and enters `RESEND_KEY` with `npx wrangler secret put RESEND_KEY`; `MAIL_FROM` goes in `wrangler.jsonc`, and the site is built with `--email`.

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
