// Ingestion for the measurement kit's own events (components/SiteEvents.tsx
// posts single {name, path, props, sid} rows with sendBeacon or keepalive
// fetch). Aggregate mode only: this site runs no consent-gated session
// analytics, so a caller-supplied sid is never stored. The kit's trial-task
// rows are written server-side by the settlement path, never through here.
import { json, randomId } from "./db.mjs";

export async function siteEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name : "";
  const path = typeof body?.path === "string" ? body.path : "/";
  if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(name)) return json({ error: "invalid_name" }, 400);
  if (name === "trial_task") return json({ error: "rejected_name" }, 400); // server-only rows
  if (!/^\/[^\s]{0,255}$/.test(path)) return json({ error: "invalid_path" }, 400);
  let props = body?.props;
  if (props == null) props = {};
  if (typeof props !== "object" || Array.isArray(props)) return json({ error: "invalid_props" }, 400);
  props = { ...props };
  // The platform's own probes are always recorded as probes, on production too.
  if (request.headers.get("x-shipsite-probe") === "1" || request.headers.get("x-shipsite-qa-visit")) props.probe = 1;
  let propsJson;
  try {
    propsJson = JSON.stringify(props);
  } catch {
    return json({ error: "invalid_props" }, 400);
  }
  if (propsJson.length > 4096) return json({ error: "invalid_props" }, 400);
  await env.DB
    .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, '')")
    .bind(randomId("ev_"), name, path, propsJson, new Date().toISOString())
    .run();
  return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
}
