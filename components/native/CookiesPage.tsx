// /cookies/ — the shortest legal page, because the site stores almost
// nothing: one compact hero line, then the four approved sections in order.
// No call to action is approved for this page, so none is drawn.
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };

export default function CookiesPage({ content, config }: PageProps) {
  return (
    <>
      <SiteHeader currentPath="/cookies/" config={config} />
      <main id="main">
        <div className="aih-container">
          <header className="aih-doc-hero" aria-labelledby="aih-hero-title">
            <h1 className="aih-hero-title" id="aih-hero-title">
              {content.h1}
            </h1>
            <p className="aih-doc-lede">{renderCopy(content.heroText)}</p>
          </header>
          <div className="aih-doc">
            {content.sections.map((section) => (
              <section key={section.id} id={section.id} className="aih-doc-section">
                <h2>{section.title}</h2>
                <div className="aih-prose">{md(section.body)}</div>
              </section>
            ))}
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
