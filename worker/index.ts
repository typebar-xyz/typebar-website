const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TEM_SEND = 'https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails';

type Result = { ok: true } | { ok: false; error: 'invalid' | 'challenge' | 'server' };

const json = (result: Result, status = 200) => Response.json(result, { status });

const field = (form: FormData, name: string, max: number): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
};

async function passesTurnstile(token: string, ip: string | null, secret: string): Promise<boolean> {
  if (!token) return false;
  const body = new FormData();
  body.append('secret', secret);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const response = await fetch(SITEVERIFY, { method: 'POST', body });
  const outcome = await response.json<{ success: boolean }>();
  return outcome.success;
}

// Sends a notice of the signup through Scaleway Transactional Email. Without a key, as in local
// development, it sends nothing.
async function notify(env: Env, email: string, building: string | null): Promise<void> {
  if (!env.SCW_SECRET_KEY) return;
  const response = await fetch(TEM_SEND, {
    method: 'POST',
    headers: { 'X-Auth-Token': env.SCW_SECRET_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_id: env.SCW_PROJECT_ID,
      from: { email: env.NOTIFY_FROM, name: 'Typebar signups' },
      to: [{ email: env.NOTIFY_TO }],
      subject: `Beta signup: ${email}`,
      text: `${email}\n\nWhat are you building?\n${building ?? '(no answer)'}\n`,
    }),
  });
  if (!response.ok) console.error('Signup notice failed', response.status, await response.text());
}

async function subscribe(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const form = await request.formData().catch(() => null);
  if (!form) return json({ ok: false, error: 'invalid' }, 400);

  const email = field(form, 'email', 254);
  if (!EMAIL.test(email)) return json({ ok: false, error: 'invalid' }, 400);

  const token = field(form, 'cf-turnstile-response', 2048);
  if (!(await passesTurnstile(token, request.headers.get('CF-Connecting-IP'), env.TURNSTILE_SECRET))) {
    return json({ ok: false, error: 'challenge' }, 403);
  }

  const building = field(form, 'building', 280) || null;
  // A second signup with the same address gets the same answer as the first, so the answer does not
  // tell whether an address is on the list. It cancels an earlier unsubscribe.
  await env.DB.prepare(
    `INSERT INTO subscribers (email, building, consent) VALUES (?, ?, ?)
     ON CONFLICT (email) DO UPDATE SET unsubscribed_at = NULL, consent = excluded.consent`,
  )
    .bind(email, building, field(form, 'consent', 280))
    .run();

  // The notice goes out after the response, so a slow or failed send does not affect the signup.
  ctx.waitUntil(notify(env, email, building).catch((error) => console.error('Signup notice failed', error)));

  return json({ ok: true });
}

// Answers with the 404 page of the site.
async function notFound(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/404', request.url));
  return new Response(page.body, { status: 404, headers: page.headers });
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/subscribe') return notFound(request, env);
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
    try {
      return await subscribe(request, env, ctx);
    } catch (error) {
      console.error(error);
      return json({ ok: false, error: 'server' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
