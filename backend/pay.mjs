// The payment lane on the site's own Worker (plan: backend-contract.md,
// /api/pay/*). The provider is this site's own Waffo store; the preview signs
// with the test merchant key and production with the live one, chosen by the
// environment the Worker runs in — never by which key happens to be present.
//
// Money rules honoured here:
//   - checkout persists an opaque order bound to the buyer (or a guest cookie)
//     with project, tier, period, amount and currency BEFORE any redirect;
//   - on return the exact provider order is retrieved server-side by our own
//     unguessable order reference, and every binding is verified before the
//     same atomic grant the webhook uses runs (status flips pending → paid
//     exactly once);
//   - webhook callbacks verify Waffo's own signature (the SDK carries the
//     per-environment public key; an owner-saved override key wins), dedup by
//     event id, and acknowledge unrelated events without side effects;
//   - pending, refunded, mismatched or unverifiable orders never grant.
import { json, isBrowserNavigation, originOf, randomId, sessionCookie, ipPrefix } from "./db.mjs";
import { sessionUser, remainingForUser } from "./auth.mjs";
import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const ENTRY_TIERS = { pro: null, "pro-annual": null, "pack-25k": null };

function payEnvOf(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  return {
    production,
    merchantId: String((production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID) || ""),
    privateKey: String((production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY) || ""),
    storeId: String(env.WAFFO_STORE_ID || ""),
  };
}

function keysBound(e) {
  return Boolean(e.merchantId && e.privateKey && e.storeId);
}

// The mode is the environment the Worker runs in: the preview Worker was given
// the test keys, production the live ones (site setup rules, payments).
export function payMode(env) {
  return payEnvOf(env).production ? "live" : "test";
}

function guestCookieValue(request) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === "aih_guest") return rest.join("=");
  }
  return "";
}

// --- provider transport -----------------------------------------------------

function pemToPkcs8(pem) {
  const body = pem.includes("-----")
    ? pem.replace(/-----(BEGIN|END)( RSA)?( EC)? PRIVATE KEY-----/g, "").replace(/\s+/g, "")
    : pem.replace(/\s+/g, "");
  const raw = atob(body);
  const der = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) der[i] = raw.charCodeAt(i);
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

async function waffoRequest(env, path, payload) {
  const e = payEnvOf(env);
  if (!keysBound(e)) throw new Error("waffo_not_connected");
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digestBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const digest = btoa(String.fromCharCode(...new Uint8Array(digestBuffer)));
  const toSign = `POST\n${path}\n${timestamp}\n${digest}`;
  const key = await pemToPkcs8(e.privateKey);
  const signatureBuffer = await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, key, new TextEncoder().encode(toSign));
  const signature = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer)));
  const response = await fetch(`https://api.waffo.ai${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-merchant-id": e.merchantId,
      "x-timestamp": timestamp,
      "x-signature": signature,
      "x-idempotency-key": signature.slice(0, 32),
    },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  let answer;
  try {
    answer = await response.json();
  } catch {
    throw new Error(`waffo_http_${response.status}`);
  }
  if (!response.ok || (Array.isArray(answer.errors) && answer.errors.length)) {
    const detail = Array.isArray(answer.errors) && answer.errors[0] ? String(answer.errors[0].message || answer.errors[0].code || "") : "";
    throw new Error(`waffo_http_${response.status}${detail ? `:${detail.slice(0, 120)}` : ""}`);
  }
  return answer.data || {};
}

async function waffoGraphql(env, query, variables) {
  const answer = await waffoRequest(env, "/v1/graphql", { query, variables });
  if (Array.isArray(answer.errors) && answer.errors.length) throw new Error("waffo_graphql_error");
  return answer;
}

// --- status -----------------------------------------------------------------

export async function payStatus(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const products = { ...ENTRY_TIERS };
  if (env.DB) {
    const rows = await env.DB.prepare("SELECT code, provider_product_id FROM plans").all().catch(() => ({ results: [] }));
    for (const row of rows.results || []) if (row.code in products) products[row.code] = row.provider_product_id || null;
  }
  const bound = keysBound(payEnvOf(env));
  const ready = bound && products.pro && products["pro-annual"] && products["pack-25k"];
  return json({
    project: String(env.SHIPSITE_PROJECT_ID || ""),
    keysBound: bound,
    mode: payMode(env),
    ready: Boolean(ready),
    products,
  });
}

// --- plan -------------------------------------------------------------------

export async function payPlan(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "db_not_connected" }, 503);
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "sign_in_required" }, 401);
  const pro = await env.DB.prepare("SELECT code, monthly_words, words_per_run, pack_words FROM plans WHERE code = 'pro'").first();
  const pack = await env.DB.prepare("SELECT code, monthly_words, words_per_run, pack_words FROM plans WHERE code = 'pack-25k'").first();
  const remaining = await remainingForUser(env, user.id);
  const read = (value) => Number(value) || 0;
  const cloud = read(remaining && (remaining.cloud ?? remaining.cloudLeft ?? remaining.remaining));
  const packLeft = read(remaining && (remaining.pack ?? remaining.packLeft));
  return json({
    tier: user.tier || "free",
    cloud_words_per_month: read(pro && pro.monthly_words),
    cloud_words_per_run: read(pro && pro.words_per_run),
    pack_words: read(pack && pack.pack_words),
    remaining: { cloud, pack: packLeft },
  });
}

// --- checkout ---------------------------------------------------------------

const checkoutHits = new Map();
function allowCheckout(ip) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const stamps = (checkoutHits.get(ip) || []).filter((t) => t > windowStart);
  if (stamps.length >= 10) {
    checkoutHits.set(ip, stamps);
    return false;
  }
  stamps.push(now);
  checkoutHits.set(ip, stamps);
  if (checkoutHits.size > 5000) {
    for (const [key, list] of checkoutHits) if (!list.some((t) => t > windowStart)) checkoutHits.delete(key);
  }
  return true;
}

export async function payCheckout(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const e = payEnvOf(env);
  if (!env.DB || !keysBound(e)) return json({ error: "waffo_not_connected" }, 503);
  const plan = (new URL(request.url).searchParams.get("plan") || "").trim();
  if (!plan) return json({ error: "missing_plan" }, 400);
  if (!allowCheckout(ipPrefix(request))) return json({ error: "rate_limited" }, 429);
  const row = await env.DB
    .prepare("SELECT code, price_cents, currency, billing_period, provider_product_id FROM plans WHERE code = ?")
    .bind(plan)
    .first();
  if (!row || row.code === "free") return json({ error: "unknown_plan" }, 404);
  if (!row.provider_product_id) return json({ error: "waffo_not_connected" }, 503);

  const user = await sessionUser(request, env);
  const orderId = randomId("ord_");
  const guestKey = user ? "" : randomId("gst_");
  const now = new Date().toISOString();
  // The order exists, bound to this buyer or guest session, with the approved
  // amount and currency, before the buyer leaves for the provider.
  await env.DB
    .prepare(
      "INSERT INTO orders (id, user_id, plan, status, provider, amount_cents, currency, period, guest_key, mode, created_at, updated_at) VALUES (?, ?, ?, 'pending', 'waffo', ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      orderId,
      user ? user.id : null,
      plan,
      Number(row.price_cents) || 0,
      row.currency || "USD",
      row.billing_period === "none" ? null : row.billing_period,
      guestKey || null,
      payMode(env),
      now,
      now
    )
    .run();

  const metadata = {
    shipsite_project_id: String(env.SHIPSITE_PROJECT_ID || ""),
    shipsite_tier_id: plan,
    shipsite_order_id: orderId,
  };
  const successUrl = `${originOf(request, env)}/api/pay/return?order=${encodeURIComponent(orderId)}`;
  let checkoutUrl = "";
  let sessionId = null;
  try {
    const client = new WaffoPancake({ merchantId: e.merchantId, privateKey: e.privateKey });
    const result = user
      ? await client.checkout.authenticated.create({
          productId: row.provider_product_id,
          currency: row.currency || "USD",
          buyerIdentity: user.id,
          buyerEmail: user.email,
          orderMerchantExternalId: orderId,
          successUrl,
          metadata,
        })
      : await client.checkout.anonymous.create({
          productId: row.provider_product_id,
          currency: row.currency || "USD",
          orderMerchantExternalId: orderId,
          successUrl,
          metadata,
        });
    checkoutUrl = String((result && (result.checkoutUrl || result.url)) || "");
    sessionId = (result && (result.sessionId || result.id)) || null;
  } catch (error) {
    await env.DB.prepare("UPDATE orders SET status = 'failed', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), orderId).run();
    console.error(`checkout_error:${plan}: ${error && error.message ? error.message : error}`);
    return json({ error: "provider_error" }, 502);
  }
  if (!checkoutUrl) {
    await env.DB.prepare("UPDATE orders SET status = 'failed', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), orderId).run();
    return json({ error: "provider_error" }, 502);
  }
  if (sessionId) {
    await env.DB.prepare("UPDATE orders SET waffo_session_id = ?, updated_at = ? WHERE id = ?").bind(String(sessionId), now, orderId).run();
  }
  const extraHeaders = guestKey ? { "Set-Cookie": sessionCookie("aih_guest", guestKey) } : {};
  // The buyer leaves at once: a browser gets the redirect, a script the URL.
  if (isBrowserNavigation(request)) {
    return new Response(null, { status: 302, headers: { Location: checkoutUrl, "Cache-Control": "private, no-store", ...extraHeaders } });
  }
  return json({ redirect: checkoutUrl, order: orderId }, 200, extraHeaders);
}

// --- grant (shared by return + webhook) --------------------------------------

async function grantPaidOrder(env, row, providerOrderId, buyerEmail) {
  const now = new Date().toISOString();
  const claim = await env.DB
    .prepare("UPDATE orders SET status = 'paid', waffo_order_id = COALESCE(?, waffo_order_id), updated_at = ? WHERE id = ? AND status = 'pending'")
    .bind(providerOrderId || null, now, row.id)
    .run();
  if (!claim.meta || !claim.meta.changes) return row.status === "paid";
  // A guest checkout binds to the buyer's account when the email matches one.
  if (!row.user_id && buyerEmail && env.DB) {
    const bound = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(String(buyerEmail).toLowerCase()).first().catch(() => null);
    if (bound && bound.id) {
      await env.DB.prepare("UPDATE orders SET user_id = ? WHERE id = ?").bind(bound.id, row.id).run();
      if (String(row.plan).startsWith("pro")) {
        await env.DB.prepare("UPDATE users SET tier = 'pro' WHERE id = ?").bind(bound.id).run();
      }
    }
  }
  if (row.user_id && String(row.plan).startsWith("pro")) {
    await env.DB.prepare("UPDATE users SET tier = 'pro' WHERE id = ?").bind(row.user_id).run();
  }
  return true;
}

async function verifyProviderOrder(env, row) {
  const e = payEnvOf(env);
  const query = `query OrderByRef($store: ID!, $ref: String!) {
    onetimeOrders(storeId: $store, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 1) {
      id status orderMerchantExternalId buyerEmail currency priceSnapshot { total currency }
    }
    subscriptionOrders(storeId: $store, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 1) {
      id status orderMerchantExternalId buyerEmail
    }
  }`;
  const data = await waffoGraphql(env, query, { store: e.storeId, ref: row.id });
  const onetime = Array.isArray(data.onetimeOrders) ? data.onetimeOrders[0] : null;
  const subscription = Array.isArray(data.subscriptionOrders) ? data.subscriptionOrders[0] : null;
  const order = onetime || subscription;
  if (!order || order.orderMerchantExternalId !== row.id) return { ok: false, email: null };
  const completed = /completed|paid|succeeded|^active$/i.test(String(order.status || ""));
  if (!completed) return { ok: false, email: null };
  if (onetime) {
    const total = Number(onetime.priceSnapshot && onetime.priceSnapshot.total);
    const currencyOk = !onetime.currency || String(onetime.currency).toUpperCase() === String(row.currency || "USD").toUpperCase();
    // The provider reports the amount as a number; accept major or minor units.
    const amountOk = Number.isFinite(total) && (Math.round(total) === row.amount_cents || Math.round(total * 100) === row.amount_cents);
    if (!amountOk || !currencyOk) return { ok: false, email: null };
  }
  return { ok: true, email: order.buyerEmail || null, providerOrderId: order.id || null };
}

// --- return -----------------------------------------------------------------

export async function payReturn(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "db_not_connected" }, 503);
  const orderId = (new URL(request.url).searchParams.get("order") || "").trim();
  const origin = originOf(request, env);
  const back = (flag) =>
    new Response(null, { status: 302, headers: { Location: `${origin}/?payment=${flag}`, "Cache-Control": "private, no-store" } });
  const row = orderId ? await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first().catch(() => null) : null;
  if (!row) return isBrowserNavigation(request) ? back("unknown") : json({ error: "order_unknown" }, 404);
  const user = await sessionUser(request, env);
  const authorized = (user && row.user_id === user.id) || (row.guest_key && guestCookieValue(request) === row.guest_key);
  if (!authorized) return isBrowserNavigation(request) ? back("unknown") : json({ error: "order_forbidden" }, 403);

  let status = row.status;
  if (status === "pending" && keysBound(payEnvOf(env))) {
    try {
      const check = await verifyProviderOrder(env, row);
      if (check.ok) {
        await grantPaidOrder(env, row, check.providerOrderId, check.email);
        status = "paid";
      }
    } catch (error) {
      // Provider lookup hiccup: stay pending; the signed webhook still grants.
      console.error(`return_verify_error:${row.id}: ${error && error.message ? error.message : error}`);
    }
  }
  if (isBrowserNavigation(request)) return back(status === "paid" ? "received" : "pending");
  return json({ status });
}

// --- webhook ----------------------------------------------------------------

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

async function verifyWaffoWebhook(raw, signature, env) {
  const override =
    env.SHIPSITE_ENVIRONMENT === "production"
      ? String(env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY || env.PAYMENT_WEBHOOK_PUBLIC_KEY || "")
      : String(env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY || env.PAYMENT_TEST_WEBHOOK_PUBLIC_KEY || "");
  const attempts = [];
  if (override) attempts.push(() => verifyWebhook(raw, signature, override));
  attempts.push(() => verifyWebhook(raw, signature));
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const event = await attempt();
      if (event) return event;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("invalid_signature");
}

export async function payWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return new Response(null, { status: 204 });
  const raw = await request.text();
  const signature = request.headers.get("X-Waffo-Signature") || request.headers.get("x-waffo-signature") || "";
  let event;
  try {
    event = await verifyWaffoWebhook(raw, signature, env);
  } catch {
    // A bad signature never touches the database.
    return json({ error: "invalid_signature" }, 400);
  }
  const eventId =
    (event && typeof event.id === "string" && event.id) ||
    `w_${(await sha256Hex(raw)).slice(0, 32)}`;
  const inserted = await env.DB
    .prepare("INSERT OR IGNORE INTO webhook_events (id, provider, received_at) VALUES (?, 'waffo', ?)")
    .bind(eventId, new Date().toISOString())
    .run();
  if (inserted.meta && inserted.meta.changes === 0) return json({ ok: true, duplicate: true });

  const kind = String((event && (event.kind || event.type)) || "");
  const data = event && event.data && typeof event.data === "object" ? event.data : {};
  const metadata = data.orderMetadata && typeof data.orderMetadata === "object" ? data.orderMetadata : {};
  const projectId = String(metadata.shipsite_project_id || "");
  if (projectId && String(env.SHIPSITE_PROJECT_ID || "") && projectId !== String(env.SHIPSITE_PROJECT_ID)) {
    return json({ ok: true }); // another project's order: acknowledged, untouched
  }
  const ref = String(metadata.shipsites_order_id || metadata.shipsite_order_id || "");
  const orderId = ref || (typeof data.orderId === "string" ? data.orderId : "");
  const row = orderId ? await env.DB.prepare("SELECT * FROM orders WHERE id = ? OR waffo_order_id = ?").bind(orderId, orderId).first().catch(() => null) : null;
  const eventStatus = String(data.orderStatus || data.status || "");
  const charged = data.chargedAmount ?? data.amount ?? null;

  if ((kind === "order.completed" || kind === "subscription.activated" || kind === "subscription.payment_succeeded") && row) {
    if (!/completed|paid|succeeded|active|trialing/i.test(eventStatus)) return json({ ok: true });
    if (charged != null && Number.isFinite(Number(charged))) {
      const cents = Math.round(Number(charged) * (Number(charged) < 1000 ? 100 : 1));
      if (row.amount_cents && cents !== row.amount_cents) return json({ ok: true }); // mismatch never grants
    }
    await grantPaidOrder(env, row, typeof data.orderId === "string" ? data.orderId : null, data.buyerEmail || null);
    return json({ ok: true });
  }
  if (kind === "subscription.canceled" && row) {
    // Only a real end stops the entitlement; a scheduled cancel keeps the plan.
    if (!/canceled|cancelled|expired|ended/i.test(eventStatus)) return json({ ok: true });
    await env.DB.prepare("UPDATE orders SET status = 'canceled', updated_at = ? WHERE id = ? AND status IN ('paid','pending')").bind(new Date().toISOString(), row.id).run();
    const buyer = row.user_id || (data.buyerEmail ? (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(String(data.buyerEmail).toLowerCase()).first().catch(() => null))?.id : null);
    if (buyer && String(row.plan).startsWith("pro")) {
      await env.DB.prepare("UPDATE users SET tier = 'free' WHERE id = ?").bind(buyer).run();
    }
    return json({ ok: true });
  }
  if (kind === "refund.succeeded" && row) {
    await env.DB.prepare("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ? AND status != 'refunded'").bind(new Date().toISOString(), row.id).run();
    if (row.user_id && String(row.plan).startsWith("pro")) {
      await env.DB.prepare("UPDATE users SET tier = 'free' WHERE id = ? AND tier = 'pro'").bind(row.user_id).run();
    }
    return json({ ok: true });
  }
  // Unrelated or unknown kinds: acknowledged, no side effects.
  return json({ ok: true });
}

// --- portal -----------------------------------------------------------------

export async function payPortal(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "db_not_connected" }, 503);
  const e = payEnvOf(env);
  if (!keysBound(e)) return json({ error: "waffo_not_connected" }, 503);
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "sign_in_required" }, 401);
  const paid = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'paid'").bind(user.id).first();
  if ((user.tier || "free") === "free" && (!paid || !paid.n)) return json({ error: "not_entitled" }, 404);
  const data = await waffoRequest(env, "/v1/actions/auth/issue-session-token", {
    purpose: "portal",
    storeId: e.storeId,
    buyerIdentity: user.id,
  }).catch(() => null);
  const portalUrl = data && data.portalUrl;
  if (!portalUrl) return json({ error: "provider_error" }, 502);
  if (isBrowserNavigation(request)) {
    return new Response(null, { status: 302, headers: { Location: String(portalUrl), "Cache-Control": "private, no-store" } });
  }
  return json({ portal: String(portalUrl) });
}
