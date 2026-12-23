// The contact page: the working form is the first thing under the title, the
// guidance sections follow in the content array's order, and the way back to
// the tool closes the page. Every word renders from the content prop.
import type { PageContent } from "../../lib/content";
import { jsonLd, md } from "../../lib/md";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import ContactForm, { type ContactStrings } from "./ContactForm";

type PageProps = { route: { path?: string }; content: PageContent; config: ChromeConfig };
type CtaSpec = { label: string; href: string; primary?: boolean };

export default function ContactPage({ content, config }: PageProps) {
  const t = uiStringsFor("en");
  const hero = content.heroText ?? "";
  const cut = hero.indexOf(". ");
  const lede = cut > 0 ? hero.slice(0, cut + 1) : hero;
  const bridge = cut > 0 ? hero.slice(cut + 2) : "";
  const cta = (Array.isArray(content.ctas) && content.ctas.length > 0 ? content.ctas[0] : null) as CtaSpec | null;
  const sections = Array.isArray(content.sections) ? content.sections : [];
  const formStrings: ContactStrings = {
    formLegend: t.formLegend,
    emailLabel: t.emailLabel,
    emailPlaceholder: t.emailPlaceholder,
    emailHint: t.emailHint,
    topicLabel: t.topicLabel,
    topicDefault: t.topicDefault,
    topicOptions: [t.topicResult, t.topicBilling, t.topicPrivacy, t.topicOther],
    messageLabel: t.messageLabel,
    messagePlaceholder: t.messagePlaceholder,
    send: t.send,
    sending: t.sending,
    sentOk: t.sentOk,
    sentFail: t.sentFail,
    errEmail: t.errEmail,
    errMessage: t.errMessage,
    errTopic: t.errTopic,
    errRate: t.errRate,
  };

  return (
    <>
      <SiteHeader currentPath="/contact/" config={config} />
      <main id="main">
        <div className="aih-container">
          <section className="aih-hero" aria-labelledby="contact-title">
            <h1 className="aih-hero-title" id="contact-title">
              {content.h1}
            </h1>
            <p className="aih-prose-intro">{lede}</p>
            {cta ? (
              <a className="aih-action aih-action--secondary aih-hero-cta" href="#write">
                {cta.label}
              </a>
            ) : null}
          </section>
          <ContactForm strings={formStrings} />
          {bridge ? <p className="aih-prose-intro aih-contact-bridge">{bridge}</p> : null}
          <div className="aih-sections">
            {sections.map((section) => (
              <section key={section.id ?? section.title} id={section.id} className="aih-block aih-span12">
                <h2>{section.title}</h2>
                <div className="aih-prose">{md(section.body)}</div>
                {Array.isArray(section.items) && section.items.length > 0 ? (
                  <ul className="aih-limits">
                    {section.items.map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}.</strong> {md(item.body)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
          <section className="aih-block aih-span12 aih-closing">
            <div className="aih-closing-actions">
              <a className="aih-action aih-action--secondary" href="/">
                {t.closingCta}
              </a>
            </div>
          </section>
        </div>
        {jsonLd(content.schema)}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
