import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { marked } from 'marked';
import { parse as parseYaml } from 'yaml';

const DARK = new Set(['blu', 'verde', 'inchiostro', 'rosso']);

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const stripTags = (html) => html.replace(/<[^>]*>/g, '');

function readContent(path) {
  const source = readFileSync(path, 'utf8');
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${path}: frontmatter is missing`);
  return { data: parseYaml(match[1]), body: match[2] };
}

function renderFact(section) {
  const [heading, ...rest] = section.split('\n');
  const match = heading.match(/^(.*?)\s*\{swatch="([^"]*)"\s+color="([^"]*)"\}$/);
  if (!match) throw new Error(`Fact heading needs {swatch="..." color="..."}: ${heading}`);
  const [, title, swatch, color] = match;
  const text = DARK.has(color) ? '; color: var(--carta)' : '';
  return `    <div class="fact">
      <div class="swatch" style="background: var(--${color})${text}">${escape(swatch)}</div>
      <h3>${marked.parseInline(title)}</h3>
      ${marked.parse(rest.join('\n')).trim()}
    </div>`;
}

// Cloudflare's test key passes every visitor. A production build needs the real one.
const TEST_SITE_KEY = '1x00000000000000000000AA';

function turnstileSiteKey() {
  const key = process.env.TURNSTILE_SITE_KEY;
  if (key) return key;
  if (process.argv.includes('--production')) throw new Error('Set TURNSTILE_SITE_KEY for a production build');
  return TEST_SITE_KEY;
}

function fill(templatePath, values) {
  const template = readFileSync(templatePath, 'utf8');
  return template.replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`${templatePath}: no value for {{${key}}}`);
    return values[key];
  });
}

function renderPage({ data, body }, legal) {
  const [hero, ...facts] = body.split(/^## /m);
  const headline = hero.match(/^# (.*)$/m)?.[1];
  if (!headline) throw new Error('The page needs a "# " headline');
  const lede = marked.parseInline(hero.replace(/^# .*$/m, '').trim());

  const modes = Object.entries(data.modes);
  const [firstMode, first] = modes[0];
  const captions = Object.fromEntries(modes.map(([key, mode]) => [key, mode.caption]));

  const values = {
    title: escape(data.title),
    description: escape(data.description ?? stripTags(lede)),
    status: escape(data.status),
    status_short: escape(data.status_short),
    headline: marked.parseInline(headline),
    lede,
    'form.email': escape(data.form.email),
    'form.button': escape(data.form.button),
    'form.optional': escape(data.form.optional),
    'form.consent': escape(data.form.consent),
    form_text: JSON.stringify({ success: data.form.success, error: data.form.error }).replace(/</g, '\\u003c'),
    turnstile_site_key: escape(turnstileSiteKey()),
    mode: escape(firstMode),
    caption: escape(first.caption),
    modes: modes
      .map(([key, mode], i) =>
        `<button type="button" data-mode="${escape(key)}" aria-pressed="${i === 0}">${escape(mode.label)}</button>`)
      .join('\n        '),
    captions: JSON.stringify(captions).replace(/</g, '\\u003c'),
    facts: facts.map(renderFact).join('\n'),
    legal: marked.parse(legal.body).trim(),
  };

  return fill('src/index.html', values);
}

/** Renders a plain text page, such as the legal notice. The header status comes from the landing page. */
function renderDoc({ data, body }, site) {
  return fill('src/page.html', {
    title: escape(data.title),
    description: escape(data.description),
    status: escape(site.status),
    status_short: escape(site.status_short),
    content: marked.parse(body).trim(),
  });
}

// A production build goes to dist/, the folder that `wrangler deploy` uploads. Any other build goes to
// dist-dev/, so a build with the Turnstile test key can never be deployed.
const OUT = process.argv.includes('--production') ? 'dist' : 'dist-dev';

export function build() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT);
  cpSync('public', OUT, { recursive: true, filter: (src) => !src.endsWith('.DS_Store') });
  const index = readContent('content/index.md');
  writeFileSync(`${OUT}/index.html`, renderPage(index, readContent('content/legal.md')));
  console.log(`Built ${OUT}/index.html`);
  for (const file of readdirSync('content')) {
    if (file === 'index.md' || !file.endsWith('.md')) continue;
    const out = `${OUT}/${file.replace(/\.md$/, '.html')}`;
    writeFileSync(out, renderDoc(readContent(`content/${file}`), index.data));
    console.log(`Built ${out}`);
  }
}

if (import.meta.main) build();
