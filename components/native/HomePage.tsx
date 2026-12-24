// The home page: one compact title line, then the rewrite desk itself, then
// the approved sections in content/home.json's own order (answer beside the
// how-it-works rail, use-cases, limitations, then the questions and the
// closing that walks back up to the desk). Every word of copy renders from
// the content prop — nothing paraphrased, nothing invented.
import { Fragment } from "react";
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import HumanizeTool from "./HumanizeTool";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };

type StepItem = { title: string; body: string };

function stepsOf(section: PageContent["sections"][number]): StepItem[] {
  const withSteps = section as { steps?: StepItem[] };
  return Array.isArray(withSteps.steps) ? withSteps.steps : [];
}

export default function HomePage({ content, config }: PageProps) {
  const t = uiStringsFor("en");
  const faq = Array.isArray(content.faq) ? content.faq : [];
  const contentCta = content.ctas && content.ctas.length > 0 ? content.ctas[0] : null;
  return (
    <>
      <SiteHeader currentPath="/" config={config} />
      <main id="main">
        <div className="aih-container">
          <section className="aih-hero" aria-labelledby="aih-hero-title">
            <h1 className="aih-hero-title" id="aih-hero-title">
              {content.h1}
            </h1>
          </section>
          <HumanizeTool strings={t} />
          <div className="aih-sections">
            {content.sections.map((section) => {
              if (section.id === "answer") {
                return (
                  <section key="answer" id="answer" className="aih-block aih-span7">
                    <h2>{section.title}</h2>
                    <div className="aih-prose">{md(section.body)}</div>
                  </section>
                );
              }
              if (section.id === "how-it-works") {
                const steps = stepsOf(section);
                return (
                  <section key="how-it-works" id="how-it-works" className="aih-block aih-span5 aih-steps">
                    <h2>{section.title}</h2>
                    <p className="aih-prose-intro">{renderCopy(section.body)}</p>
                    <ol className="aih-steps-list">
                      {steps.map((step) => (
                        <li key={step.title}>
                          <strong>{step.title}</strong>
                          <span>{renderCopy(step.body)}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              }
              if (section.id === "use-cases" && Array.isArray(section.items)) {
                return (
                  <section key="use-cases" id="use-cases" className="aih-block aih-span12">
                    <h2>{section.title}</h2>
                    <p className="aih-prose-intro">{renderCopy(section.body)}</p>
                    <div className="aih-cards">
                      {section.items.map((item) => (
                        <article key={item.title} className="aih-card">
                          <h3>{item.title}</h3>
                          <p>{md(item.body)}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                );
              }
              if (section.id === "limitations" && Array.isArray(section.items)) {
                return (
                  <section key="limitations" id="limitations" className="aih-block aih-span12">
                    <h2>{section.title}</h2>
                    <p className="aih-prose-intro">{renderCopy(section.body)}</p>
                    <ul className="aih-limits">
                      {section.items.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}.</strong> {md(item.body)}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              }
              if (section.id === "closing") {
                return (
                  <Fragment key="closing">
                    {faq.length > 0 ? (
                      <section id="faq" className="aih-block aih-span12">
                        <h2>{t.faqTitle}</h2>
                        <div className="aih-faq">
                          {faq.map((entry) => (
                            <details key={entry.question} className="aih-faq-item">
                              <summary>{entry.question}</summary>
                              <div className="aih-prose">{md(entry.answer)}</div>
                            </details>
                          ))}
                        </div>
                      </section>
                    ) : null}
                    <section id="closing" className="aih-block aih-span12 aih-closing">
                      <h2>{section.title}</h2>
                      <p className="aih-prose-intro">{renderCopy(section.body)}</p>
                      <div className="aih-closing-actions">
                        <a className="aih-action" href="#desk">
                          {t.closingCta}
                        </a>
                        {contentCta ? (
                          <a className="aih-secondary-link" href={contentCta.href}>
                            {contentCta.label}
                          </a>
                        ) : null}
                      </div>
                    </section>
                  </Fragment>
                );
              }
              return (
                <section key={section.id ?? section.title} id={section.id} className="aih-block aih-span12">
                  <h2>{section.title}</h2>
                  <div className="aih-prose">{md(section.body)}</div>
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
