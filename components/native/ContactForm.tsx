"use client";
// The contact form: the one way a visitor reaches the owner. It posts to this
// site's own Worker route, which stores the message in the site's D1 table.
// All missing or invalid fields are listed at once, each error beside its own
// field, and the status line says plainly whether the message was stored.
import { useId, useRef, useState, type FormEvent } from "react";

export type ContactStrings = {
  formLegend: string;
  emailLabel: string;
  emailPlaceholder: string;
  emailHint: string;
  topicLabel: string;
  topicDefault: string;
  topicOptions: string[];
  messageLabel: string;
  messagePlaceholder: string;
  send: string;
  sending: string;
  sentOk: string;
  sentFail: string;
  errEmail: string;
  errMessage: string;
  errTopic: string;
  errRate: string;
};

type Errors = { topic?: string; email?: string; message?: string };
type Status = { kind: "idle" | "ok" | "error"; text: string };

export default function ContactForm({ strings: t }: { strings: ContactStrings }) {
  const [topic, setTopic] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });

  const legendId = useId();
  const topicId = useId();
  const emailId = useId();
  const messageId = useId();
  const topicRef = useRef<HTMLSelectElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {};
    if (!topic) next.topic = t.errTopic;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t.errEmail;
    if (message.trim().length < 5) next.message = t.errMessage;
    setErrors(next);
    const firstRef = next.topic ? topicRef : next.email ? emailRef : next.message ? messageRef : null;
    if (next.topic || next.email || next.message) {
      firstRef?.current?.focus();
      return;
    }
    setBusy(true);
    setStatus({ kind: "idle", text: "" });
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, email: email.trim(), message: message.trim() }),
      });
      if (response.ok) {
        setStatus({ kind: "ok", text: t.sentOk });
        setTopic("");
        setEmail("");
        setMessage("");
        setErrors({});
      } else if (response.status === 429) {
        setStatus({ kind: "error", text: t.errRate });
      } else {
        setStatus({ kind: "error", text: t.sentFail });
      }
    } catch {
      setStatus({ kind: "error", text: t.sentFail });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="write" className="aih-form-panel" aria-labelledby={legendId}>
      <h2 className="aih-form-title" id={legendId}>
        {t.formLegend}
      </h2>
      <form data-shipsite-contact onSubmit={onSubmit} noValidate>
        <div className="aih-field">
          <label htmlFor={topicId}>{t.topicLabel}</label>
          <select
            id={topicId}
            name="topic"
            ref={topicRef}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            aria-invalid={errors.topic ? true : undefined}
            aria-describedby={errors.topic ? `${topicId}-error` : undefined}
            className="aih-select"
          >
            <option value="">{t.topicDefault}</option>
            {t.topicOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {errors.topic ? (
            <p className="aih-field-error" id={`${topicId}-error`}>
              {errors.topic}
            </p>
          ) : null}
        </div>
        <div className="aih-field">
          <label htmlFor={emailId}>{t.emailLabel}</label>
          <input
            id={emailId}
            name="email"
            type="email"
            ref={emailRef}
            value={email}
            placeholder={t.emailPlaceholder}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${emailId}-error` : `${emailId}-hint`}
            className="aih-input"
          />
          <p className="aih-hint" id={`${emailId}-hint`}>
            {t.emailHint}
          </p>
          {errors.email ? (
            <p className="aih-field-error" id={`${emailId}-error`}>
              {errors.email}
            </p>
          ) : null}
        </div>
        <div className="aih-field">
          <label htmlFor={messageId}>{t.messageLabel}</label>
          <textarea
            id={messageId}
            name="message"
            ref={messageRef}
            value={message}
            placeholder={t.messagePlaceholder}
            onChange={(event) => setMessage(event.target.value)}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={errors.message ? `${messageId}-error` : undefined}
            className="aih-form-textarea"
          />
          {errors.message ? (
            <p className="aih-field-error" id={`${messageId}-error`}>
              {errors.message}
            </p>
          ) : null}
        </div>
        <div className="aih-form-actions">
          <button type="submit" className="aih-action" disabled={busy} aria-busy={busy}>
            {busy ? t.sending : t.send}
          </button>
          <p className="aih-status" data-shipsite-status role="status" aria-live="polite" data-kind={status.kind}>
            {status.text}
          </p>
        </div>
      </form>
    </section>
  );
}
