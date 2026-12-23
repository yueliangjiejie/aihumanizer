// The contact form's storage route. The form on /contact/ posts here; the
// message lands in the site's own D1 table, five messages per address per
// hour, and the answer is always a plain JSON verdict the form's status line
// can quote. A missing database is answered honestly, never stored nowhere.
import { json, ipPrefix, randomId } from "./db.mjs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WINDOW_MS = 60 * 60 * 1000;
const WINDOW_LIMIT = 5;

export async function siteContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const topic = String(body.topic || "").trim();
  const email = String(body.email || "").trim();
  const message = String(body.message || "").trim();
  const fields = {};
  if (!topic || topic.length > 120) fields.topic = true;
  if (!EMAIL.test(email) || email.length > 254) fields.email = true;
  if (message.length < 5 || message.length > 20000) fields.message = true;
  if (Object.keys(fields).length) return json({ error: "invalid_fields", fields }, 400);

  const ip = ipPrefix(request);
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const recent = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip_prefix = ? AND created_at > ?")
    .bind(ip, since)
    .first();
  if (recent && recent.n >= WINDOW_LIMIT) return json({ error: "rate_limited" }, 429);

  await env.DB
    .prepare(
      "INSERT INTO shipsite_contact_messages (id, topic, email, message, ip_prefix, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(randomId("msg_"), topic.slice(0, 120), email, message, ip, new Date().toISOString())
    .run();
  return json({ ok: true });
}
