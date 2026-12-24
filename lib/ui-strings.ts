// Every word the site's own code writes for a visitor — tool labels, states,
// errors, aria-labels, the chrome's words — lives here, keyed, never inline in
// a component. Pages call uiStringsFor(language) and pass the result to their
// "use client" tools as props; a client component never imports site config.
// Copy the approved pages carry (headings, sections, answers) lives in
// content/*.json and is rendered from there, not from this file.

export const uiStrings = {
  // Chrome
  skipToContent: "Skip to content",
  menu: "Menu",

  // The rewrite desk (free humanizer)
  deskTitle: "Rewrite desk",
  draftLabel: "Paste your AI draft",
  draftPlaceholder: "Paste the AI draft you want rewritten — a paragraph or a whole page both work.",
  draftAria: "Your AI draft",
  draftHint: "Stays on your device — nothing is uploaded.",
  actionReady: "Humanize my text",
  actionNotReady: "Paste a draft first",
  actionWorking: "Rewriting…",
  workingLine: "Rewriting your draft…",
  progressLabel: "Rewriting progress",
  stripFree: "Free",
  stripDevice: "runs in your browser",
  stripPrivate: "nothing uploaded",
  stripLimit: "about 1,000 words per run",
  sampleBadge: "Sample",
  sampleInputHeading: "Original AI draft",
  sampleOutputHeading: "Rewritten by the desk",
  sampleTry: "Try a sample draft",
  sampleReplace: "Replace your draft with the sample? Your text is kept so you can restore it.",
  sampleRestore: "Restore your draft",
  sampleNote: "A real draft, rewritten by this page's own rewriter — this card shows the desk's actual output. Press “Try a sample draft” above to run it yourself.",
  originalHeading: "Your draft",
  resultHeading: "Humanized version",
  resultAria: "Humanized rewrite",
  copy: "Copy the rewrite",
  copied: "Copied",
  copyFail: "Copy failed — select the text and copy it by hand.",
  again: "Humanize it again",
  startOver: "Start over",
  wordsCounted: "words",
  errEmpty: "Paste at least a few words of your draft first.",
  errTooLong: "This draft is over the free run's about-1,000-word limit — shorten it or split it.",
  editSingular: "edit marked in red",
  editPlural: "edits marked in red",

  // Pricing states
  salesClosed: "Checkout isn't open yet — the free tool needs no account.",
  packNote: "Pay once, no subscription.",

  // Contact form
  emailLabel: "Your email",
  emailPlaceholder: "you@example.com",
  emailHint: "The reply goes to this address.",
  messageLabel: "Your message",
  messagePlaceholder: "What happened, and what should it have done?",
  send: "Send the message",
  sending: "Sending…",
  sentOk: "Message sent — the owner reads every message personally and replies by email, usually within a couple of days.",
  sentFail: "The message could not be sent just now. Try again in a minute.",
  errEmail: "Enter an email address we can reply to.",
  errMessage: "Tell us a little more so we can help.",
  formLegend: "Write to Aihumanizer",
  closingCta: "Humanize a draft now",
  faqTitle: "Questions people ask",
  errRuntime: "The rewrite stopped unexpectedly — try again.",

  // Contact form topics (labels and option list for the topic select)
  topicLabel: "What is it about?",
  topicDefault: "Choose one",
  topicResult: "A rewrite result",
  topicBilling: "Billing or my plan",
  topicPrivacy: "A privacy request",
  topicOther: "Something else",
  errTopic: "Pick what the message is about.",
  errRate: "Too many messages just now — try again in a little while.",

  // Pricing chrome (labels the page's own controls use; the plan figures
  // themselves come from the approved copy and the pricing contract)
  billingLabel: "Billing",
  billingMonthly: "Monthly",
  billingYearly: "Yearly",
  billingSave: "Save 17%",
  planRecommended: "Recommended",
  pricePerMonth: "/month",
  priceOnce: "once",
  factsCheckedOn: "Facts checked",
  featureColumn: "Feature",
} as const;

export type UiStrings = Record<keyof typeof uiStrings, string>;
export type UiStringKey = keyof UiStrings;

// Future languages override the keys they translate; everything else falls
// back to the primary strings above.
const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const primary = uiStrings as Readonly<Record<string, string>>;
  const own = translations[language] ?? {};
  return { ...primary, ...own } as UiStrings;
}
