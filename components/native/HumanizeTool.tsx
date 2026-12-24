// The rewrite desk: the free, on-device humanizer. Everything the visitor
// does — paste, rewrite, compare, copy, start over — happens inside this one
// white card. The rewrite itself is lib/humanize.ts running in the browser;
// nothing is ever uploaded. All words come from ui-strings via props.
"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { countWords, diffWords, humanizeDraft, MAX_WORDS, MIN_WORDS } from "../../lib/humanize";
import type { UiStrings } from "../../lib/ui-strings";
import { SAMPLE_DRAFT } from "../../lib/sample-draft";

type Phase = "idle" | "working" | "success" | "error";

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// The sample card's output is the real rewriter's own result for the sample
// draft, computed once — the tool's actual outcome, never a hand-written one.
const SAMPLE_OUTPUT = humanizeDraft(SAMPLE_DRAFT);

export default function HumanizeTool({ strings: t }: { strings: UiStrings }) {
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ text: string; edits: number } | null>(null);
  const [marks, setMarks] = useState<ReactNode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<"too_short" | "too_long" | "runtime">("runtime");
  const [copied, setCopied] = useState(false);
  const [sampleSaved, setSampleSaved] = useState<string | null>(null);
  const runId = useRef(0);
  const resultBox = useRef<HTMLDivElement | null>(null);
  const draftBox = useRef<HTMLTextAreaElement | null>(null);
  const draftId = useId();

  const words = countWords(draft);
  const ready = words >= MIN_WORDS && words <= MAX_WORDS;
  // The start control is enabled whenever a draft is long enough to run at
  // all, even when it exceeds the free limit: an over-limit click must reach
  // the handler so the inline too-long error and the textarea focus appear.
  const canSubmit = words >= MIN_WORDS;

  useEffect(() => {
    if (phase !== "success") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultBox.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [phase]);

  async function run(source: string) {
    const id = ++runId.current;
    setPhase("working");
    setError(null);
    setResult(null);
    setMarks([]);
    setProgress(4);
    try {
      const paragraphs = source
        .replace(/\r\n?/g, "\n")
        .split(/\n\s*\n/)
        .filter((paragraph) => paragraph.trim().length > 0);
      const parts: string[] = [];
      let edits = 0;
      for (let i = 0; i < paragraphs.length; i++) {
        if (runId.current !== id) return;
        const piece = humanizeDraft(paragraphs[i]);
        parts.push(piece.output);
        edits += piece.edits;
        setProgress(4 + Math.round(((i + 1) / paragraphs.length) * 88));
        await sleep(paragraphs.length > 1 ? 110 : 320);
      }
      if (runId.current !== id) return;
      const text = parts.join("\n\n");
      const diff = diffWords(source, text);
      const nodes: ReactNode[] = diff.map((token, index) =>
        token.changed ? (
          <span key={index} className="rewrite-mark">
            {token.text}
          </span>
        ) : (
          <span key={index}>{token.text}</span>
        ),
      );
      setMarks(nodes);
      setProgress(100);
      setResult({ text, edits });
      setPhase("success");
    } catch {
      if (runId.current !== id) return;
      setErrorKind("runtime");
      setError(t.errRuntime);
      setPhase("error");
    }
  }

  function start() {
    if (phase === "working") return;
    if (countWords(draft) < MIN_WORDS) {
      setErrorKind("too_short");
      setError(t.errEmpty);
      draftBox.current?.focus();
      return;
    }
    if (countWords(draft) > MAX_WORDS) {
      setErrorKind("too_long");
      setError(t.errTooLong);
      draftBox.current?.focus();
      return;
    }
    void run(draft);
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t.copyFail);
    }
  }

  function again() {
    if (!result || phase === "working") return;
    const next = result.text;
    setDraft(next);
    void run(next);
  }

  function reset() {
    runId.current += 1;
    setDraft("");
    setResult(null);
    setMarks([]);
    setError(null);
    setProgress(0);
    setPhase("idle");
  }

  function clearRun() {
    runId.current += 1;
    setResult(null);
    setMarks([]);
    setError(null);
    setProgress(0);
    setPhase("idle");
  }

  function loadSample() {
    if (phase === "working") return;
    if (draft.trim().length > 0) {
      if (!window.confirm(t.sampleReplace)) return;
      setSampleSaved(draft);
    }
    clearRun();
    setDraft(SAMPLE_DRAFT);
    draftBox.current?.focus();
  }

  function restoreSaved() {
    if (sampleSaved === null) return;
    clearRun();
    setDraft(sampleSaved);
    setSampleSaved(null);
    draftBox.current?.focus();
  }

  const dataState =
    phase === "working" ? "working" : phase === "success" ? "success" : phase === "error" ? "error" : draft.trim() ? "ready" : "empty";
  const actionLabel =
    phase === "working" ? t.actionWorking : canSubmit ? t.actionReady : t.actionNotReady;
  const hint = ready ? t.draftHint : words > MAX_WORDS ? t.errTooLong : t.draftHint;

  return (
    <section id="desk" aria-label={t.deskTitle}>
      <form
        className="aih-desk"
        data-capability="humanize-free"
        data-operation="rewrite"
        data-state={dataState}
        data-task-reason={phase === "error" ? errorKind : undefined}
        aria-busy={phase === "working"}
        onSubmit={(event) => {
          event.preventDefault();
          start();
        }}
      >
        <div className="aih-desk-head">
          <label className="aih-label" htmlFor={draftId}>
            {t.draftLabel}
          </label>
          {words > 0 ? (
            <span className="aih-count" data-over={words > MAX_WORDS ? "true" : undefined}>
              {words} {t.wordsCounted}
            </span>
          ) : null}
        </div>
        <textarea
          id={draftId}
          ref={draftBox}
          className="aih-textarea"
          data-tool-input="draft"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error && errorKind !== "runtime") {
              setError(null);
            }
          }}
          placeholder={t.draftPlaceholder}
          aria-label={t.draftAria}
          rows={9}
          spellCheck={false}
        />
        <p className="aih-hint">{hint}</p>
        <div className="aih-sample-actions">
          <button type="button" className="aih-secondary-link" onClick={loadSample}>
            {t.sampleTry}
          </button>
          {sampleSaved !== null ? (
            <button type="button" className="aih-secondary-link" onClick={restoreSaved}>
              {t.sampleRestore}
            </button>
          ) : null}
        </div>
        <div className="aih-action-row">
          <button
            type="submit"
            className="aih-action"
            data-jtbd-action
            data-tool-primary
            aria-disabled={phase !== "working" && !canSubmit ? "true" : undefined}
          >
            {actionLabel}
          </button>
        </div>
        {error && phase !== "working" ? (
          <p className="aih-error" role="alert">
            {error}
          </p>
        ) : null}
        {phase === "working" ? (
          <div className="aih-working" role="status">
            <div
              className="aih-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label={t.progressLabel}
            >
              <div className="aih-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p>{t.workingLine}</p>
          </div>
        ) : null}
        {phase === "success" && result ? (
          <div
            className="aih-result"
            ref={resultBox}
            role="region"
            aria-label={t.resultAria}
            data-tool-output
            data-state="success"
          >
            <div className="aih-result-head">
              <h2 className="aih-result-title">{t.resultHeading}</h2>
              <span className="aih-result-meta" aria-live="polite">
                {result.edits} {result.edits === 1 ? t.editSingular : t.editPlural}
              </span>
            </div>
            <div className="aih-compare">
              <figure className="aih-pane aih-pane-original">
                <figcaption>{t.originalHeading}</figcaption>
                <div className="aih-pane-text">{draft}</div>
              </figure>
              <figure className="aih-pane">
                <figcaption>{t.resultHeading}</figcaption>
                <div className="aih-pane-text">{marks}</div>
              </figure>
            </div>
            <div className="aih-result-actions">
              <button type="button" className="aih-btn" onClick={() => void copyResult()}>
                {copied ? t.copied : t.copy}
              </button>
              <button type="button" className="aih-btn" onClick={again}>
                {t.again}
              </button>
              <button type="button" className="aih-btn" onClick={reset}>
                {t.startOver}
              </button>
            </div>
          </div>
        ) : null}
        <p className="aih-strip">
          <span className="aih-strip-badge">{t.stripFree}</span>{" "}
          <span>{t.stripDevice}</span>{" "}
          <span>{t.stripPrivate}</span>{" "}
          <span>{t.stripLimit}</span>
        </p>
      </form>
      <aside className="aih-sample" data-shipsite-sample aria-label={t.sampleBadge}>
        <p className="aih-sample-badge">{t.sampleBadge}</p>
        <div className="aih-cards aih-sample-panes">
          <figure className="aih-card aih-sample-pane">
            <figcaption>{t.sampleInputHeading}</figcaption>
            <p>{SAMPLE_DRAFT}</p>
          </figure>
          <figure className="aih-card aih-sample-pane">
            <figcaption>{t.sampleOutputHeading}</figcaption>
            <p>{SAMPLE_OUTPUT.output}</p>
          </figure>
        </div>
        <p className="aih-sample-note">{t.sampleNote}</p>
      </aside>
    </section>
  );
}
