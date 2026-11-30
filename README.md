# typebar.xyz

The website of [Typebar](https://typebar.xyz), a rich text engine for web and native editing experiences. For now it is a one-page teaser, a legal notice and a signup form for the closed beta.

The pages are static. One Cloudflare Worker serves them and handles the signup form, with D1 for storage and Turnstile against bots.

## Layout

- `content/index.md`: the words of the landing page. Short strings are in the frontmatter. The headline, the lede and the three blocks are in the body. A block heading carries its swatch: `## Title {swatch="1M+ words" color="blu"}`.
- `src/index.html`: the landing page markup, with `{{placeholders}}`. The sample document stays in the template, because its text is tied to the markup of each tab.
- `public/`: styles (`site.css`, shared by all pages), logos and favicons, copied as they are.
- `public/robots.txt`, `sitemap.xml` and `llms.txt` are written by hand. Update them when a page is added or the copy changes.
- `public/social-card.png` is the sharing preview (Open Graph and X). Its source is `src/social-card.html`. Render it again with `node scripts/social-card.mjs`, which uses the local Chrome.
- Every other file in `content/` becomes a plain text page through `src/page.html`: `content/legal.md` becomes `/legal`. A page with `noindex: true` in its frontmatter gets no sharing tags and tells search engines to skip it. The landing page also opens the legal notice in a dialog, from the same file.
- `build.mjs` fills the templates and adds the canonical link and the sharing tags to each page. A normal build goes to `dist-dev/`, with Cloudflare's Turnstile test key. A production build (`--production`) goes to `dist/`, with the real key. `wrangler deploy` uploads `dist/` only, so a test build cannot go live.
- Production builds load Umami from `insights.nesasio.xyz` (website ID in `build.mjs`). It sets no cookies and counts visits on `typebar.xyz` only. Local builds leave it out.
- `src/_headers`: the security and cache headers of the static files. The build adds the hashes of the inline scripts to its Content Security Policy and writes it to the output folder. A new outside script or service must be added to the policy.
- `worker/index.ts`: the Worker. It answers `POST /api/subscribe`, and answers any other address that matches no file with the 404 page (`content/404.md`).
- `migrations/`: the D1 schema.

## Develop

Needs Node 24 or later and pnpm.

```sh
pnpm install
cp .dev.vars.example .dev.vars
pnpm dev      # builds, rebuilds on change, runs the Worker with a local database at http://localhost:8000
pnpm build    # builds dist-dev/ once
pnpm check    # generates the Worker types and type-checks the Worker
```

`dev.mjs` applies the migrations to the local database, then runs `wrangler dev`. Set `PORT` to use another port. It does not reload the browser.

## Signup form

- The form posts to `/api/subscribe` with `fetch`. The Worker checks the Turnstile token, then stores the email, the optional "What are you building?" and the consent text in D1.
- The same address twice gets the same answer, so the form does not tell who is on the list.
- Turnstile is invisible unless Cloudflare has a doubt about the visitor (`interaction-only`).
- Locally, Turnstile uses Cloudflare's test keys, which pass everyone: the site key in `build.mjs`, the secret in `.dev.vars`.
- Each signup sends a notice to `NOTIFY_TO` (`wrangler.jsonc`) through Scaleway Transactional Email, after the response. Locally `SCW_SECRET_KEY` is empty, so no notice goes out.

## Deploy

The Worker needs two secrets, set once with `pnpm exec wrangler secret put <name>`:

- `TURNSTILE_SECRET`: the secret key of the Turnstile widget.
- `SCW_SECRET_KEY`: a Scaleway API key that may send through Transactional Email.

Then, each time:

```sh
pnpm run deploy
```

The `deploy` script carries the widget's site key, which is public. Use `pnpm run deploy`: `pnpm deploy` is a different, built-in pnpm command.

Read the list:

```sh
pnpm exec wrangler d1 execute typebar-site --remote --command "select email, building, created_at from subscribers where unsubscribed_at is null order by created_at"
```

## License

All rights reserved. The source is public for reference. The text, the logos and the brand files are not for reuse.

The fonts in `public/fonts/` (Space Grotesk, Space Mono and Newsreader) are under the SIL Open Font License. The license of each is in `public/fonts/OFL-<name>.txt`.
