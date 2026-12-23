// The approved copy occasionally carries inline links as [text](href).
// Render exactly those; everything else stays plain text. No HTML is parsed
// and no attribute but href is read.
import { Fragment, createElement, type ReactNode } from "react";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function md(body: string): ReactNode {
  if (!body) return null;
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  LINK.lastIndex = 0;
  while ((match = LINK.exec(body)) !== null) {
    if (match.index > last) parts.push(body.slice(last, match.index));
    parts.push(createElement("a", { key: `link-${key++}`, href: match[2] }, match[1]));
    last = match.index + match[0].length;
  }
  if (last < body.length) parts.push(body.slice(last));
  return parts;
}

// The approved schema of a page (content.<key>.schema), emitted as one or more
// JSON-LD blocks. JSON.stringify guarantees valid syntax; nothing else is read.
// Structured data must carry the site's real origin, never the planning
// placeholder, so any https://site.example URL is rewritten to the origin the
// build was given (NEXT_PUBLIC_SITE_URL).
const PLACEHOLDER_ORIGIN = "https://site.example";

function siteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  const value = typeof raw === "string" ? raw.trim() : "";
  return (value && /^https?:\/\//.test(value) ? value : PLACEHOLDER_ORIGIN).replace(/\/+$/, "");
}

function withRealOrigin(value: unknown): unknown {
  if (typeof value === "string") {
    return value.startsWith(PLACEHOLDER_ORIGIN) ? siteOrigin() + value.slice(PLACEHOLDER_ORIGIN.length) : value;
  }
  if (Array.isArray(value)) return value.map(withRealOrigin);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, withRealOrigin(entry)]));
  }
  return value;
}

export function jsonLd(schema: unknown): ReactNode {
  if (!schema || typeof schema !== "object") return null;
  const blocks = Array.isArray(schema) ? schema : [schema];
  if (blocks.length === 0) return null;
  return createElement(
    Fragment,
    null,
    blocks.map((block, index) =>
      createElement("script", {
        key: `jsonld-${index}`,
        type: "application/ld+json",
        dangerouslySetInnerHTML: { __html: JSON.stringify(withRealOrigin(block)) },
      }),
    ),
  );
}
