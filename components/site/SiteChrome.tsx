// The site's chrome: wordmark, nav, and footer, one look on every page.
// Free-first launch (owner-accounts.md, free_first_entry_points): no sign-in
// or checkout control anywhere yet — those appear only when the owner's
// Google client and payment keys are connected and the site's config turns
// them on. Every published page stays reachable from the nav and the footer.
import { SiteEvents } from "../SiteEvents";
import { uiStringsFor } from "../../lib/ui-strings";

export type ChromeNavEntry = { label: string; href: string };
export type ChromeFooterGroup = { title: string; links: ChromeNavEntry[] };

type ChromeConfig = {
  brandName?: string;
  brandLogo?: string;
  nav?: ChromeNavEntry[];
  footerGroups?: ChromeFooterGroup[];
  footerNote?: string;
};

function configOf(config: unknown): ChromeConfig {
  if (config && typeof config === "object") return config as ChromeConfig;
  return {};
}

export function SiteHeader({ path, config }: { path: string; config: unknown }) {
  const cfg = configOf(config);
  const t = uiStringsFor("en");
  const name = cfg.brandName ?? "Aihumanizer";
  const nav = Array.isArray(cfg.nav) ? cfg.nav : [];
  return (
    <>
      <a className="aih-skip" href="#main">{t.skipToContent}</a>
      <header className="aih-header">
        <div className="aih-container aih-header-row">
          <a className="aih-logo" href="/" aria-label={`${name} — home`}>
            {cfg.brandLogo
              ? <img src={cfg.brandLogo} alt="" width={158} height={33} />
              : <span className="aih-brand-name">{name}</span>}
          </a>
          <nav className="aih-nav" aria-label="Primary">
            {nav.map((entry) => (
              <a key={entry.href} href={entry.href} aria-current={path === entry.href ? "page" : undefined}>{entry.label}</a>
            ))}
          </nav>
          <details className="aih-menu">
            <summary><span aria-hidden="true">☰</span>{t.menu}</summary>
            <div className="aih-menu-sheet">
              {nav.map((entry) => (
                <a key={entry.href} href={entry.href} aria-current={path === entry.href ? "page" : undefined}>{entry.label}</a>
              ))}
            </div>
          </details>
        </div>
      </header>
      <SiteEvents />
    </>
  );
}

export function SiteFooter({ config }: { config: unknown }) {
  const cfg = configOf(config);
  const name = cfg.brandName ?? "Aihumanizer";
  const groups = Array.isArray(cfg.footerGroups) ? cfg.footerGroups : [];
  return (
    <footer className="aih-footer">
      <div className="aih-container aih-footer-grid">
        <div className="aih-footer-brand">
          <span className="aih-footer-name">{name}</span>
        </div>
        {groups.map((group) => (
          <nav key={group.title} className="aih-footer-group" aria-label={group.title}>
            <h2 className="aih-footer-title">{group.title}</h2>
            {group.links.map((link) => (
              <a key={link.href} href={link.href}>{link.label}</a>
            ))}
          </nav>
        ))}
      </div>
      {cfg.footerNote ? (
        <div className="aih-container aih-smallprint"><p>{cfg.footerNote}</p></div>
      ) : null}
    </footer>
  );
}
