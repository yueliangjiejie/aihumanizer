// The pricing page: h1, then the approved sections in their array order —
// the billing toggle and the three plan columns (the client PricingPlans),
// the comparison table, the payment trust note, and the billing FAQ. Every
// word renders from the content prop. Free-first launch: the paid cards
// state honestly that checkout isn't open yet instead of showing a control.
import { Fragment } from "react";
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import PricingPlans from "./PricingPlans";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };
type PlanItem = { title: string; body: string };
type CtaSpec = { label: string; href: string; product?: string; action?: string };
type TableSpec = { caption?: string; columns?: string[]; rows?: { cells: string[] }[]; lastCheckedAt?: string };

export default function PricingPage({ content, config }: PageProps) {
  const t = uiStringsFor("en");
  const sections = Array.isArray(content.sections) ? content.sections : [];
  const planItems = (() => {
    const plans = sections.find((section) => section.id === "plans");
    return plans && Array.isArray(plans.items) ? (plans.items as PlanItem[]) : [];
  })();
  const ctas = (Array.isArray(content.ctas) ? content.ctas : []) as CtaSpec[];

  return (
    <>
      <SiteHeader currentPath="/pricing/" config={config} />
      <main id="main">
        <div className="aih-container">
          <section className="aih-hero" aria-labelledby="pricing-title">
            <h1 className="aih-hero-title" id="pricing-title">
              {content.h1}
            </h1>
          </section>
          <div className="aih-sections">
            {sections.map((section) => {
              if (section.id === "plans") {
                return (
                  <PricingPlans
                    key="plans"
                    title={section.title}
                    body={section.body}
                    items={planItems}
                    ctas={ctas}
                    strings={t}
                  />
                );
              }
              if (section.id === "comparison") {
                const table = (section as unknown as { table?: TableSpec }).table;
                const columns = Array.isArray(table?.columns) ? table!.columns! : [];
                const rows = Array.isArray(table?.rows) ? table!.rows! : [];
                return (
                  <section key="comparison" id="comparison" className="aih-block aih-span12">
                    <h2>{section.title}</h2>
                    <p className="aih-prose-intro">{renderCopy(section.body)}</p>
                    <div className="ss-scroll aih-tablewrap">
                      <table className="aih-table">
                        {table?.caption ? <caption>{table.caption}</caption> : null}
                        <thead>
                          <tr>
                            <th>
                              <span className="aih-sr">{t.featureColumn}</span>
                            </th>
                            {columns.map((column) => (
                              <th key={column} scope="col">
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr key={row.cells[0]}>
                              <th scope="row">{row.cells[0]}</th>
                              <td>{row.cells[1]}</td>
                              <td colSpan={Math.max(columns.length - 1, 1)}>{row.cells[2]}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {table?.lastCheckedAt ? (
                      <p className="aih-hint aih-table-note">
                        {t.factsCheckedOn}{" "}
                        <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>.
                      </p>
                    ) : null}
                  </section>
                );
              }
              if (section.id === "faq") {
                const faq = Array.isArray(content.faq) ? content.faq : [];
                return (
                  <Fragment key="faq">
                    <section id="faq" className="aih-block aih-span12">
                      <h2>{section.title}</h2>
                      <div className="aih-prose">{md(section.body)}</div>
                    </section>
                    <section className="aih-block aih-span12">
                      <div className="aih-faq">
                        {faq.map((entry) => (
                          <details key={entry.question} className="aih-faq-item">
                            <summary>{entry.question}</summary>
                            <div className="aih-prose">{md(entry.answer)}</div>
                          </details>
                        ))}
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
