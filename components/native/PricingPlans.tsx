"use client";
// The pricing page's plan columns and the billing toggle they answer to.
// Three columns: Free, Pro (the recurring plan, whose monthly and yearly
// variants both live in the HTML — the toggle only switches which one shows,
// price, body and checkout action together), and the one-time Word Pack.
// The contract has no intro offer, so the entry offer is Pro monthly; the
// recommended card carries the accent border and the one filled button.
import { useState } from "react";

import type { UiStrings } from "../../lib/ui-strings";
import CheckoutCta from "./CheckoutCta";

type PlanItem = { title: string; body: string };
type CtaSpec = { label: string; href: string; product?: string; action?: string };

type PriceSpec = { prefix: string; figure: string; unit?: string; note?: boolean };

// Where each plan's approved body carries its price sentence, so the price
// becomes the card's big figure instead of being said twice. If the copy
// ever drifts from a prefix, the body simply renders whole.
function splitBody(body: string, spec: PriceSpec): { figure: string; unit?: string; note: string; rest: string; lead: string } {
  if (!body.startsWith(spec.prefix)) {
    return { figure: spec.figure, unit: spec.unit, note: "", rest: "", lead: body };
  }
  const tail = body.slice(spec.prefix.length);
  if (!spec.note) {
    return { figure: spec.figure, unit: spec.unit, note: "", rest: tail, lead: "" };
  }
  const cut = tail.indexOf(". ");
  if (cut < 0) {
    return { figure: spec.figure, unit: spec.unit, note: tail, rest: "", lead: "" };
  }
  return { figure: spec.figure, unit: spec.unit, note: tail.slice(0, cut), rest: tail.slice(cut + 2), lead: "" };
}

export default function PricingPlans({
  title,
  body,
  items,
  ctas,
  strings: t,
}: {
  title: string;
  body: string;
  items: PlanItem[];
  ctas: CtaSpec[];
  strings: UiStrings;
}) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [freeItem, proItem, yearlyItem, packItem] = items;

  const freeCta = ctas.find((cta) => !cta.product) ?? ctas[0];
  const proCta = ctas.find((cta) => cta.product === "pro");
  const yearlyCta = ctas.find((cta) => cta.product === "pro-annual");
  const packCta = ctas.find((cta) => cta.product === "pack-25k");

  const complete = Boolean(freeItem && proItem && yearlyItem && packItem && freeCta && proCta && yearlyCta && packCta);
  if (!complete) {
    return (
      <section id="plans" className="aih-block aih-span12">
        <h2>{title}</h2>
        <div className="aih-prose">{body}</div>
      </section>
    );
  }

  const free = splitBody(freeItem.body, { prefix: "$0. ", figure: "$0" });
  const pro = splitBody(proItem.body, { prefix: "$7 per month. ", figure: "$7", unit: t.pricePerMonth });
  const yearly = splitBody(yearlyItem.body, {
    prefix: "$5.83 per month, ",
    figure: "$5.83",
    unit: t.pricePerMonth,
    note: true,
  });
  const pack = splitBody(packItem.body, { prefix: "$15 once, ", figure: "$15", unit: t.priceOnce });

  return (
    <>
      <div className="aih-pricing-head">
        <div className="aih-billing" role="group" aria-label={t.billingLabel}>
          <button type="button" aria-pressed={billing === "monthly"} onClick={() => setBilling("monthly")}>
            {t.billingMonthly}
          </button>
          <button type="button" aria-pressed={billing === "yearly"} onClick={() => setBilling("yearly")}>
            {t.billingYearly}
            <span className="aih-billing-save">{t.billingSave}</span>
          </button>
        </div>
      </div>
      <section id="plans" className="aih-block aih-span12">
        <h2>{title}</h2>
        <p className="aih-prose-intro">{body}</p>
        <div className="aih-plans">
          <article className="aih-plan">
            <h3 className="aih-plan-name">{freeItem.title}</h3>
            <p className="aih-plan-price">
              <span className="aih-plan-figure">{free.figure}</span>
            </p>
            <p className="aih-plan-body">{free.lead || free.rest}</p>
            <div className="aih-plan-cta">
              <a className="aih-action aih-action--secondary" href={freeCta.href}>
                {freeCta.label}
              </a>
            </div>
          </article>
          <article className="aih-plan aih-plan--featured">
            <p className="aih-plan-badge">{t.planRecommended}</p>
            <div hidden={billing !== "monthly"}>
              <h3 className="aih-plan-name">{proItem.title}</h3>
              <p className="aih-plan-price">
                <span className="aih-plan-figure">{pro.figure}</span>
                {pro.unit ? <span className="aih-plan-unit">{pro.unit}</span> : null}
              </p>
              <p className="aih-plan-body">{pro.lead || pro.rest}</p>
              <div className="aih-plan-cta">
                <CheckoutCta
                  product={proCta.product ?? "pro"}
                  label={proCta.label}
                  className="aih-action"
                  strings={{ salesClosed: t.salesClosed }}
                />
              </div>
            </div>
            <div hidden={billing !== "yearly"}>
              <h3 className="aih-plan-name">{yearlyItem.title}</h3>
              <p className="aih-plan-price">
                <span className="aih-plan-figure">{yearly.figure}</span>
                {yearly.unit ? <span className="aih-plan-unit">{yearly.unit}</span> : null}
              </p>
              {yearly.note ? <p className="aih-plan-note">{yearly.note}</p> : null}
              <p className="aih-plan-body">{yearly.lead || yearly.rest}</p>
              <div className="aih-plan-cta">
                <CheckoutCta
                  product={yearlyCta.product ?? "pro-annual"}
                  label={yearlyCta.label}
                  className="aih-action"
                  strings={{ salesClosed: t.salesClosed }}
                />
              </div>
            </div>
          </article>
          <article className="aih-plan">
            <h3 className="aih-plan-name">{packItem.title}</h3>
            <p className="aih-plan-price">
              <span className="aih-plan-figure">{pack.figure}</span>
              {pack.unit ? <span className="aih-plan-unit">{pack.unit}</span> : null}
            </p>
            <p className="aih-plan-body">{pack.lead || pack.rest}</p>
            <div className="aih-plan-cta">
              <CheckoutCta
                product={packCta.product ?? "pack-25k"}
                label={packCta.label}
                className="aih-action aih-action--secondary"
                strings={{ salesClosed: t.salesClosed }}
              />
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
