// /refund-policy/ — the refund and cancellation policy. A reader arrives with
// one question (what happens to my money), so the document leads with
// cancelling, and the approved "Request a refund" action closes the page —
// the verb this page is about.
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };

export default function RefundPolicyPage({ content, config }: PageProps) {
  return (
    <>
      <SiteHeader currentPath="/refund-policy/" config={config} />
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
            {content.ctas.map((cta) => (
              <p key={cta.href} className="aih-doc-close">
                <a className={cta.primary ? "aih-action" : "aih-secondary-link"} href={cta.href}>
                  {cta.label}
                </a>
              </p>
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
