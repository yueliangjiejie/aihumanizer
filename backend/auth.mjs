// The account routes: Google sign-in and the session around it. The site has
// its own D1 users/sessions tables; when the owner has not added the Google
// client pair yet every route answers its honest not-connected state and the
// page keeps its fallback (AccountArea's "Continue with Google" simply does
// not render) — nothing here turns a missing key into a fake sign-in.
import { json, isBrowserNavigation, originOf, randomId, sessionCookie, currentPeriod } from "./db.mjs";

const SESSION_COOKIE = "aih_session";
const STATE_COOKIE = "aih_oauth_state";
const SESSION_DAYS = 30;

function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

// Best-effort per-isolate limiter for the start route (10/min/address). The
// durable limits (contact, rewrites) live in D1; this one only has to slow a
// hammering script down.
const startHits = new Map();
function startLimiter(ip) {
  const now = Date.now();
  const hits = (startHits.get(ip) || []).filter((at) => now - at < 60_000);
  hits.push(now);
  startHits.set(ip, hits);
  if (startHits.size > 5000) startHits.clear();
  return hits.length <= 10;
}

export async function authConfig(env) {
  return json({
    sign_in_ready: googleReady(env),
    metrics: {
      anonymous_cloud_words: 0,
      free_words_per_run: 1000,
      cloud_words_per_run: 2500,
    },
  });
}

async function userForSession(env, sessionId) {
  if (!env.DB || !sessionId) return null;
  const row = await env.DB
    .prepare(
      `SELECT u.id, u.email, u.tier FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`
    )
    .bind(sessionId, new Date().toISOString())
    .first();
  return row || null;
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

export async function remainingForUser(env, userId) {
  // Cloud allowance for the running calendar month, then the pack pool.
  // Free and anonymous callers have none of either — the desk on the home
  // page runs entirely in their browser.
  const period = currentPeriod();
  let cloudLeft = 0;
  let packLeft = 0;
  const plan = await env.DB.prepare("SELECT monthly_words FROM plans WHERE code = ?").bind("pro").first();
  const monthly = plan ? plan.monthly_words : 0;
  const packPlan = await env.DB.prepare("SELECT pack_words FROM plans WHERE code = ?").bind("pack-25k").first();
  const packTotal = packPlan ? packPlan.pack_words : 0;
  const used = await env.DB.prepare(
    "SELECT cloud_words_used, pack_words_used FROM usage_counters WHERE user_id = ? AND period = ?"
  )
    .bind(userId, period)
    .first();
  const cloudUsed = used ? used.cloud_words_used : 0;
  cloudLeft = Math.max(0, monthly - cloudUsed);
  if (used && used.pack_words_used > 0) {
    packLeft = Math.max(0, packTotal - used.pack_words_used);
  } else {
    const packOrders = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND plan = 'pack-25k' AND status = 'paid'`
    )
      .bind(userId)
      .first();
    packLeft = packOrders && packOrders.n > 0 ? packTotal : 0;
  }
  return { cloudLeft, packLeft };
}

// Shared by every account-bearing route (humanize, pay): the signed-in user
// for this request's session cookie, or null when there is no session.
export async function sessionUser(request, env) {
  if (!env.DB) return null;
  const header = request.headers.get("Cookie") || "";
  let sessionId = "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === SESSION_COOKIE) sessionId = rest.join("=");
  }
  if (!sessionId) return null;
  return userForSession(env, sessionId);
}

export async function authMe(request, env) {
  const user = await userForSession(env, readCookie(request, SESSION_COOKIE));
  if (!user) return json({ user: null });
  const { cloudLeft, packLeft } = env.DB ? await remainingForUser(env, user.id) : { cloudLeft: 0, packLeft: 0 };
  return json({
    user: {
      id: user.id,
      email: user.email,
      tier: user.tier,
      cloud_words_remaining: cloudLeft,
      pack_words_remaining: packLeft,
    },
  });
}

export async function authLogout(request, env) {
  const sessionId = readCookie(request, SESSION_COOKIE);
  if (env.DB && sessionId) {
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(SESSION_COOKIE, "", 0) });
}

export async function authGoogleStart(request, env) {
  if (!googleReady(env)) {
    if (isBrowserNavigation(request)) return Response.redirect(originOf(request, env) + "/?signin=unavailable", 302);
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!startLimiter(ip)) return json({ error: "rate_limited" }, 429);
  const state = randomId("", 24);
  const redirect = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  redirect.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  redirect.searchParams.set("redirect_uri", originOf(request, env) + "/api/auth/google/callback");
  redirect.searchParams.set("response_type", "code");
  redirect.searchParams.set("scope", "openid email profile");
  redirect.searchParams.set("state", state);
  redirect.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 302,
    headers: {
      Location: redirect.toString(),
      "Set-Cookie": sessionCookie(STATE_COOKIE, state, 600),
      "Cache-Control": "private, no-store",
    },
  });
}

function b64urlDecode(value) {
  const normal = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normal.length % 4 ? "=".repeat(4 - (normal.length % 4)) : "";
  return atob(normal + pad);
}

export async function authGoogleCallback(request, env) {
  const url = new URL(request.url);
  const back = (params) => Response.redirect(originOf(request, env) + "/" + params, 302);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const expectedState = readCookie(request, STATE_COOKIE);
  const clearState = { "Set-Cookie": sessionCookie(STATE_COOKIE, "", 0) };
  if (!env.DB) return back("?signin=unavailable");
  if (!code || !state || state !== expectedState) return new Response(JSON.stringify({ error: "google_auth_failed" }), {
    status: 401,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", ...clearState },
  });
  const tokenReply = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: originOf(request, env) + "/api/auth/google/callback",
      grant_type: "authorization_code",
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const tokens = tokenReply && tokenReply.ok ? await tokenReply.json().catch(() => null) : null;
  const idToken = tokens && typeof tokens.id_token === "string" ? tokens.id_token : "";
  const payloadPart = idToken.split(".")[1];
  let claims = null;
  try {
    claims = JSON.parse(b64urlDecode(payloadPart));
  } catch {
    claims = null;
  }
  const email = claims && typeof claims.email === "string" ? claims.email.toLowerCase() : "";
  if (!tokens || !email || claims.email_verified === false) {
    return new Response(JSON.stringify({ error: "google_auth_failed" }), {
      status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", ...clearState },
    });
  }
  const userId = randomId("usr_");
  await env.DB.prepare(
    `INSERT INTO users (id, email, tier, created_at) VALUES (?, ?, 'free', ?)
     ON CONFLICT (email) DO NOTHING`
  )
    .bind(userId, email, new Date().toISOString())
    .run();
  const existing = await env.DB.prepare("SELECT id, tier FROM users WHERE email = ?").bind(email).first();
  const sessionId = randomId("ses_", 24);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(sessionId, existing.id, expires),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").bind(existing.id, new Date().toISOString()),
  ]);
  return new Response(null, {
    status: 302,
    headers: {
      Location: originOf(request, env) + "/?signed_in=1",
      "Set-Cookie": sessionCookie(SESSION_COOKIE, sessionId),
      "Cache-Control": "private, no-store",
      ...clearState,
    },
  });
}
