// Shared helpers for the site's own Worker routes. Small and boring on
// purpose: every route module imports from here so the reply shapes, cookie
// rules and word counting stay identical across routes.
export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      ...extraHeaders,
    },
  });
}

// One rule for every account-bearing route: a browser opening the link is
// sent to sign in with a 302 whose return address is this route; a script
// calling it gets a JSON error (owner-accounts.md, sign-in).
export function isBrowserNavigation(request) {
  const mode = (request.headers.get("Sec-Fetch-Mode") || "").toLowerCase();
  if (mode === "navigate") return true;
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html");
}

export function originOf(request, env) {
  const configured = String(env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  if (/^https:\/\/[^/]+$/.test(configured)) return configured;
  const url = new URL(request.url);
  return url.origin;
}

// The same word count the tool's own UI shows: whitespace-separated runs.
export function countWords(text) {
  const matches = String(text || "").match(/[^\s]+/g);
  return matches ? matches.length : 0;
}

// Output words are charged per started hundred (minimum 100): a rewrite of
// 10 output words charges 100, of 260 charges 300.
export function wordsCharged(outputWords) {
  return Math.max(100, Math.ceil((Number(outputWords) || 0) / 100) * 100);
}

export function currentPeriod(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function randomId(prefix, bytes = 16) {
  const fill = new Uint8Array(bytes);
  crypto.getRandomValues(fill);
  return prefix + Array.from(fill, (n) => n.toString(16).padStart(2, "0")).join("");
}

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days, the session's own life

export function sessionCookie(name, value, maxAge = COOKIE_MAX_AGE) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

// A privacy-preserving stand-in for the caller's address: enough to rate
// limit an address for an hour, not enough to identify a person later.
export function ipPrefix(request) {
  const raw = request.headers.get("CF-Connecting-IP") || "";
  return raw.includes(":") ? raw.split(":").slice(0, 4).join(":") : raw.split(".").slice(0, 3).join(".");
}
