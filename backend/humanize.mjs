// The metered cloud lane (plan: backend-contract.md, POST /api/humanize).
// The free lane on the home page runs entirely in the visitor's browser; this
// route is what a signed-in paid plan uses. Every number enforced here comes
// from the plans table — the pricing contract, the pages and the database say
// the same thing (2500 words a run, 20000 words a month, 25000 in a pack).
//
// Honest states, exactly as the contract lists them:
//   401 sign_in_required   no session
//   402 upgrade_required   no cloud or pack allowance left
//   413 draft_too_long     over 2500 words
//   429 rate_limited       over 20 jobs a minute for the account
//   503 gemini_not_connected   the owner's Gemini key is not on this Worker
// A provider failure answers 502 provider_error; nothing is charged for it.
import { json, isBrowserNavigation, originOf, countWords, wordsCharged, randomId, currentPeriod } from "./db.mjs";
import { sessionUser, remainingForUser } from "./auth.mjs";
import { recordTrialTask } from "./trial-task.mjs";

const MAX_WORDS_PER_RUN = 2500;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;
const TONES = ["neutral", "casual", "formal", "confident", "friendly"];
const GEMINI_MODEL = "gemini-2.5-flash";

function promptFor(draft, tone) {
  return [
    "Rewrite the text below so it reads as written by a person, not by a machine.",
    "Keep every fact, name and number exactly true to the source, and keep the original language.",
    "Keep roughly the same length and the same paragraph structure.",
    "Vary sentence length and word choice; remove boilerplate phrasing, repetition and robotic transitions.",
    "Do not add commentary, headings, lists or markdown. Return only the rewritten text.",
    `Tone: ${tone}.`,
    "",
    "Text:",
    draft,
  ].join("\n");
}

async function callGemini(env, prompt) {
  const key = String(env.GEMINI_API_KEY || "");
  if (!key) throw Object.assign(new Error("gemini_not_connected"), { code: "gemini_not_connected" });
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(String(env.GEMINI_MODEL || GEMINI_MODEL))}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
      }),
      signal: AbortSignal.timeout(60_000),
    }
  );
  if (response.status === 429 || response.status === 503) throw Object.assign(new Error("provider_busy"), { code: "provider_busy" });
  if (!response.ok) throw Object.assign(new Error(`provider_http_${response.status}`), { code: "provider_error" });
  const data = await response.json().catch(() => null);
  const candidate = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
  const parts = candidate && candidate.content && Array.isArray(candidate.content.parts) ? candidate.content.parts : [];
  const rewritten = parts.map((part) => String(part.text || "")).join("").trim();
  if (!rewritten) throw Object.assign(new Error("provider_empty"), { code: "provider_error" });
  return rewritten;
}

export async function handleHumanize(request, env, ctx) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "db_not_connected" }, 503);
  if (!String(env.GEMINI_API_KEY || "")) return json({ error: "gemini_not_connected" }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const draft = typeof body?.draft === "string" ? body.draft : "";
  const tone = TONES.includes(body?.tone) ? body.tone : "neutral";
  const words = countWords(draft);
  if (!words) {
    return json({ error: "empty_draft" }, 400);
  }
  if (words > MAX_WORDS_PER_RUN) {
    return json({ error: "draft_too_long", max_words: MAX_WORDS_PER_RUN, got: words }, 413);
  }

  const user = await sessionUser(request, env);
  if (!user) {
    if (isBrowserNavigation(request)) {
      return new Response(null, { status: 302, headers: { Location: `${originOf(request, env)}/?signin=required`, "Cache-Control": "private, no-store" } });
    }
    return json({ error: "sign_in_required" }, 401);
  }

  // Account rate limit, durable: a job row every attempt (ok or provider
  // error), counted over a sliding minute. Validation failures never count.
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  const recent = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM humanize_jobs WHERE user_id = ? AND created_at > ?")
    .bind(user.id, since)
    .first()
    .catch(() => null);
  if (recent && Number(recent.n) >= RATE_LIMIT) return json({ error: "rate_limited" }, 429);

  const remaining = await remainingForUser(env, user.id);
  const cloudLeft = Number(remaining && remaining.cloudLeft) || 0;
  const packLeft = Number(remaining && remaining.packLeft) || 0;
  if (cloudLeft + packLeft <= 0) {
    return json({ error: "upgrade_required", detail: "The cloud lane is sold; the free lane runs in your browser." }, 402);
  }

  const jobId = randomId("job_");
  const startedAt = Date.now();
  let rewritten = "";
  let outcome = "error";
  let errorCode = "";
  try {
    rewritten = await callGemini(env, promptFor(draft, tone));
    outcome = "ok";
  } catch (error) {
    errorCode = String(error.code || error.message || "provider_error");
  }
  const latencyMs = Date.now() - startedAt;
  const now = new Date();
  const outputWords = outcome === "ok" ? countWords(rewritten) : 0;
  const charged = outcome === "ok" ? wordsCharged(outputWords) : 0;

  // Charge cloud first, then the pack; counters never exceed the plan's pool.
  const cloudCharged = outcome === "ok" ? Math.min(charged, cloudLeft) : 0;
  const packCharged = outcome === "ok" ? Math.max(0, charged - cloudLeft) : 0;
  const period = currentPeriod(now);
  await env.DB
    .prepare(
      `INSERT INTO usage_counters (user_id, period, cloud_words_used, pack_words_used)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, period) DO UPDATE SET
         cloud_words_used = MIN(cloud_words_used + excluded.cloud_words_used, (SELECT monthly_words FROM plans WHERE code = 'pro')),
         pack_words_used = MIN(pack_words_used + excluded.pack_words_used, (SELECT pack_words FROM plans WHERE code = 'pack-25k'))`
    )
    .bind(user.id, period, cloudCharged, packCharged)
    .run();
  await env.DB
    .prepare(
      "INSERT INTO humanize_jobs (id, user_id, input_text, output_text, words_in, words_out, words_charged, status, provider, created_at, purge_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'gemini', ?, ?)"
    )
    .bind(
      jobId,
      user.id,
      draft,
      outcome === "ok" ? rewritten : null,
      words,
      outputWords,
      charged,
      outcome,
      now.toISOString(),
      new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
    )
    .run();

  const after = await remainingForUser(env, user.id);
  const remainingAfter = (Number(after && after.cloudLeft) || 0) + (Number(after && after.packLeft) || 0);

  // Settlement accounting, outside the billing path, once per terminal task.
  const isProbe = request.headers.get("x-shipsite-probe") === "1" || Boolean(request.headers.get("x-shipsite-qa-visit"));
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(
      Promise.resolve()
        .then(() =>
          recordTrialTask(env.DB, {
            projectId: String(env.SHIPSITE_PROJECT_ID || ""),
            jobId,
            outcome: outcome === "ok" ? "ok" : "error",
            completedAt: now.toISOString(),
            access: "paid",
            allowance: null,
            hit: null,
            costMicros: null,
            coveredFrom: null,
            production: env.SHIPSITE_ENVIRONMENT === "production",
            realVisitor: !isProbe,
            analyticsAllowed: true,
            probe: isProbe || undefined,
          })
        )
        .catch(() => {})
    );
    // The retention rule is seven days; an occasional visitor sweeps old rows.
    if (Math.random() < 0.05) {
      ctx.waitUntil(
        env.DB.prepare("DELETE FROM humanize_jobs WHERE purge_after < ?").bind(now.toISOString()).run().catch(() => {})
      );
    }
  }

  if (outcome !== "ok") {
    console.error(`humanize_error:${jobId}: ${errorCode}`);
    if (errorCode === "gemini_not_connected") return json({ error: "gemini_not_connected" }, 503);
    if (errorCode === "provider_busy") return json({ error: "provider_busy" }, 429);
    return json({ error: "provider_error" }, 502);
  }
  return json({ rewritten, words_charged: charged, remaining: remainingAfter });
}
