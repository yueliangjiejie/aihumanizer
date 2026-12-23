"use client";
// The buy control on this site. While the owner's payment keys are absent,
// /api/pay/status answers keysBound:false, ready:false and the link renders
// closed: same shape and hue, lowered contrast, aria-disabled — a press
// reveals the honest note instead of starting a checkout that cannot exist
// (P36). The moment keys land, this same component flips itself open and the
// click goes straight to that plan's hosted checkout.
import { useEffect, useId, useState } from "react";

export type CheckoutStrings = { salesClosed: string };

export default function CheckoutCta({
  product,
  label,
  className = "aih-action aih-action--secondary",
  moment = "page",
  strings,
}: {
  product: string;
  label: string;
  className?: string;
  moment?: string;
  strings: CheckoutStrings;
}) {
  const [open, setOpen] = useState<boolean | null>(null);
  const [showNote, setShowNote] = useState(false);
  const noteId = useId();
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status", { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (alive) {
          setOpen(Boolean(data && data.keysBound === true && data.ready !== false && data.mode !== "setup"));
        }
      })
      .catch(() => {
        if (alive) setOpen(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const closed = open !== true;
  return (
    <span className="aih-checkout">
      <a
        href={`/api/pay/checkout?plan=${encodeURIComponent(product)}`}
        data-shipsite-checkout=""
        data-product={product}
        data-shipsite-cta=""
        data-shipsite-moment={moment}
        className={className}
        aria-disabled={closed ? "true" : undefined}
        aria-describedby={showNote && closed ? noteId : undefined}
        onClick={(event) => {
          if (closed) {
            event.preventDefault();
            setShowNote(true);
          }
        }}
      >
        {label}
      </a>
      {showNote && closed ? (
        <span id={noteId} className="aih-checkout-note" role="status">
          {strings.salesClosed}
        </span>
      ) : null}
    </span>
  );
}
