// /refund/ — the action page of the refund story. The visitor came to do one
// thing: ask for their money back. The approved contact-form action sits
// directly under the hero (this is the page's whole point), the checklist
// that makes the request answerable follows, and the sections render in the
// content file's own order.
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };

type Item = { title: string; body: string };

export default function RefundPage({ content, config }: PageProps) {
  return (
    <>
      <SiteHeader currentPath="/refund/" config={config} />
      <main id="main">
        <div className="aih-container">
          <header className="aih-doc-hero" aria-labelledby="aih-hero-title">
            <h1 className="aih-hero-title" id="aih-hero-title">
              {content.h1}
            </h1>
            <p className="aih-doc-lede">{renderCopy(content.heroText)}</p>
          </header>
          <div className="aih-doc-close aih-doc-close-lead">
            {content.ctas.map((cta) => (
              <a key={cta.href} className={cta.primary ? "aih-action" : "aih-secondary-link"} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </div>
          <div className="aih-doc">
            {content.sections.map((section) => {
              const items = Array.isArray((section as { items?: Item[] }).items)
                ? ((section as { items?: Item[] }).items as Item[])
                : null;
              return (
                <section key={section.id} id={section.id} className="aih-doc-section">
                  <h2>{section.title}</h2>
                  <div className="aih-prose">{md(section.body)}</div>
                  {items ? (
                    <ul className="aih-checklist">
                      {items.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}</strong>
                          <span>{md(item.body)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
        {jsonLd(content.schema)}
      </main>
      <SiteFooter config={config} />
    </>
  );
}


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
