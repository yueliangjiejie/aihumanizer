// The free humanizer: a deterministic, on-device rewrite pass that removes the
// tell-tale patterns of AI drafting — stiff connectors, inflated vocabulary,
// missing contractions, uniform sentence rhythm, redundancy — while keeping
// the meaning of every sentence. Pure functions: no DOM, no network. The
// client tool calls humanizeDraft() for the rewrite, then diffWords() to find
// exactly which words changed so the result can carry red revision marks.

export type RewriteResult = { output: string; edits: number };
export type MarkedToken = { text: string; changed: boolean };

export const MIN_WORDS = 5;
export const MAX_WORDS = 1000;

export function countWords(text: string): number {
  const matches = text.trim().match(/[\p{L}\p{N}'’_-]+/gu);
  return matches ? matches.length : 0;
}

type Rule = { from: string; to: string };

// Phrase-level rewrites, longest source first so multi-word patterns win.
// An empty target removes the phrase (its trailing comma/space travels with it).
const PHRASES: Rule[] = [
  { from: "it is important to note that", to: "note that" },
  { from: "it is worth noting that", to: "note that" },
  { from: "due to the fact that", to: "because" },
  { from: "owing to the fact that", to: "because" },
  { from: "in spite of the fact that", to: "even though" },
  { from: "for the simple reason that", to: "because" },
  { from: "in the event that", to: "if" },
  { from: "in the absence of", to: "without" },
  { from: "for the purpose of", to: "for" },
  { from: "with regard to", to: "about" },
  { from: "in regard to", to: "about" },
  { from: "with respect to", to: "about" },
  { from: "pertaining to", to: "about" },
  { from: "in today's fast-paced world,", to: "these days," },
  { from: "in today's digital age,", to: "these days," },
  { from: "in the modern era,", to: "these days," },
  { from: "in the modern world,", to: "these days," },
  { from: "as previously mentioned, ", to: "" },
  { from: "as mentioned earlier, ", to: "" },
  { from: "as noted above, ", to: "" },
  { from: "As previously mentioned, ", to: "" },
  { from: "As mentioned earlier, ", to: "" },
  { from: "As noted above, ", to: "" },
  { from: "It goes without saying that ", to: "" },
  { from: "Needless to say, ", to: "" },
  { from: "needless to say,", to: "" },
  { from: "plays a crucial role in", to: "matters for" },
  { from: "plays a vital role in", to: "matters for" },
  { from: "plays an important role in", to: "matters for" },
  { from: "navigate the complexities of", to: "handle" },
  { from: "navigate the challenges of", to: "handle" },
  { from: "unlock the potential of", to: "get the most from" },
  { from: "harness the power of", to: "use" },
  { from: "embark on a journey", to: "set out" },
  { from: "delve into", to: "dig into" },
  { from: "delving into", to: "digging into" },
  { from: "in the realm of", to: "in" },
  { from: "in the landscape of", to: "in" },
  { from: "in the world of", to: "in" },
  { from: "a wide range of", to: "many" },
  { from: "a great deal of", to: "much" },
  { from: "a number of", to: "several" },
  { from: "a majority of", to: "most" },
  { from: "a plethora of", to: "too many" },
  { from: "a variety of", to: "various" },
  { from: "each and every", to: "every" },
  { from: "any and all", to: "all" },
  { from: "first and foremost", to: "first" },
  { from: "last but not least", to: "finally" },
  { from: "very unique", to: "unique" },
  { from: "completely eliminate", to: "eliminate" },
  { from: "absolutely essential", to: "essential" },
  { from: "basic fundamentals", to: "fundamentals" },
  { from: "end result", to: "result" },
  { from: "past history", to: "history" },
  { from: "future plans", to: "plans" },
  { from: "close proximity", to: "nearby" },
  { from: "in conclusion", to: "all in all" },
  { from: "In conclusion", to: "All in all" },
  { from: "in summary", to: "in short" },
  { from: "to summarize", to: "in short" },
  { from: "to sum up", to: "in short" },
  { from: "require assistance", to: "need help" },
  { from: "further assistance", to: "more help" },
  { from: "in my opinion", to: "I think" },
  { from: "In my opinion", to: "I think" },
  { from: "utilization", to: "use" },
  { from: "utilizing", to: "using" },
  { from: "utilized", to: "used" },
  { from: "utilize", to: "use" },
  { from: "leveraging", to: "using" },
  { from: "leverage", to: "use" },
  { from: "facilitates", to: "helps" },
  { from: "facilitate", to: "help" },
  { from: "commenced", to: "started" },
  { from: "commence", to: "start" },
  { from: "initiate", to: "start" },
  { from: "terminate", to: "end" },
  { from: "demonstrates", to: "shows" },
  { from: "demonstrate", to: "show" },
  { from: "possesses", to: "has" },
  { from: "possess", to: "have" },
  { from: "ascertain", to: "find out" },
  { from: "endeavor", to: "effort" },
  { from: "obtain", to: "get" },
  { from: "inquire", to: "ask" },
  { from: "sufficient", to: "enough" },
  { from: "numerous", to: "many" },
  { from: "myriad", to: "countless" },
  { from: "whilst", to: "while" },
  { from: "amongst", to: "among" },
  { from: "furthermore", to: "also" },
  { from: "Furthermore", to: "Also" },
  { from: "additionally", to: "also" },
  { from: "Additionally", to: "Also" },
  { from: "moreover", to: "and" },
  { from: "Moreover", to: "And" },
  { from: "nevertheless", to: "still" },
  { from: "Nevertheless", to: "Still" },
  { from: "nonetheless", to: "even so" },
  { from: "consequently", to: "so" },
  { from: "Consequently", to: "So" },
  { from: "therefore", to: "so" },
  { from: "Therefore", to: "So" },
  { from: "subsequently", to: "then" },
  { from: "hence", to: "so" },
  { from: "thus", to: "so" },
  { from: "accordingly", to: "so" },
];

// Contractions: the plainest single tell of machine-prose in English.
const CONTRACTIONS: Rule[] = [
  { from: "cannot", to: "can't" },
  { from: "do not", to: "don't" },
  { from: "does not", to: "doesn't" },
  { from: "did not", to: "didn't" },
  { from: "will not", to: "won't" },
  { from: "would not", to: "wouldn't" },
  { from: "should not", to: "shouldn't" },
  { from: "could not", to: "couldn't" },
  { from: "can not", to: "can't" },
  { from: "is not", to: "isn't" },
  { from: "are not", to: "aren't" },
  { from: "was not", to: "wasn't" },
  { from: "were not", to: "weren't" },
  { from: "has not", to: "hasn't" },
  { from: "have not", to: "haven't" },
  { from: "had not", to: "hadn't" },
  { from: "it is", to: "it's" },
  { from: "It is", to: "It's" },
  { from: "that is", to: "that's" },
  { from: "That is", to: "That's" },
  { from: "there is", to: "there's" },
  { from: "There is", to: "There's" },
  { from: "here is", to: "here's" },
  { from: "what is", to: "what's" },
  { from: "who is", to: "who's" },
  { from: "you are", to: "you're" },
  { from: "You are", to: "You're" },
  { from: "we are", to: "we're" },
  { from: "We are", to: "We're" },
  { from: "they are", to: "they're" },
  { from: "They are", to: "They're" },
  { from: "you will", to: "you'll" },
  { from: "we will", to: "we'll" },
  { from: "they will", to: "they'll" },
  { from: "it will", to: "it'll" },
  { from: "I will", to: "I'll" },
  { from: "you have", to: "you've" },
  { from: "You have", to: "You've" },
  { from: "we have", to: "we've" },
  { from: "they have", to: "they've" },
  { from: "I have", to: "I've" },
  { from: "I am", to: "I'm" },
  { from: "let us", to: "let's" },
  { from: "Let us", to: "Let's" },
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace every whole-word occurrence, keeping the original word's casing. */
function replacePhrase(text: string, from: string, to: string): { text: string; hits: number } {
  if (!from) return { text, hits: 0 };
  const flags = "g";
  let hits = 0;
  const output = text.replace(new RegExp(`(?<![\\p{L}\\p{N}'’])${escapeRegExp(from)}(?![\\p{L}\\p{N}'’])`, flags), (match: string) => {
    hits += 1;
    if (!to) return "";
    if (match === match.toUpperCase() && match.length > 1) return to.toUpperCase();
    if (match[0] === match[0].toUpperCase() && to[0] === to[0].toLowerCase()) {
      return to[0].toUpperCase() + to.slice(1);
    }
    return to;
  });
  return { text: output, hits };
}

function capitalize(text: string): string {
  return text.length ? text[0].toUpperCase() + text.slice(1) : text;
}

function splitSentences(paragraph: string): string[] {
  const parts = paragraph.split(/(?<=[.!?])\s+(?=["'(\p{Lu}])/gu);
  return parts.length ? parts : [paragraph];
}

function splitOverlong(sentence: string): string[] {
  const words = sentence.split(/\s+/).filter(Boolean);
  if (words.length <= 32) return [sentence];
  const cut = Math.max(sentence.lastIndexOf(", and "), sentence.lastIndexOf(" but "), sentence.lastIndexOf("; "));
  if (cut < sentence.length * 0.3 || cut < 0) return [sentence];
  const head = sentence.slice(0, cut).trim();
  let tail = sentence.slice(cut).replace(/^[,;]\s*(and\s+|but\s+)?/i, "").trim();
  if (!tail) return [sentence];
  tail = tail.replace(/[.!?]$/, ".");
  if (!/[.!?]$/.test(head)) head += ".";
  return [head, capitalize(tail)];
}

function humanizeParagraph(paragraph: string, count: (n: number) => void): string {
  const sentences = splitSentences(paragraph);
  const rewritten: string[] = [];
  let sameStreak = 0;
  let previousStarter = "";
  for (const sentence of sentences) {
    let current = sentence;
    for (const rule of PHRASES) {
      const applied = replacePhrase(current, rule.from, rule.to);
      if (applied.hits) {
        current = applied.text;
        count(applied.hits);
      }
    }
    for (const rule of CONTRACTIONS) {
      const applied = replacePhrase(current, rule.from, rule.to);
      if (applied.hits) {
        current = applied.text;
        count(applied.hits);
      }
    }
    // One em-dash per sentence stays; deeper ones become commas, which is how
    // people actually punctuate an aside mid-sentence.
    let dashSeen = false;
    current = current.replace(/\s+—\s+/g, () => {
      if (!dashSeen) {
        dashSeen = true;
        return " — ";
      }
      count(1);
      return ", ";
    });
    const pieces = splitOverlong(current);
    for (const piece of pieces) count(pieces.length > 1 ? 1 : 0);
    for (let i = 0; i < pieces.length; i++) {
      let piece = pieces[i];
      const starter = (piece.match(/^[^\p{L}]*([\p{L}']+)/u)?.[1] ?? "").toLowerCase();
      if (i === 0) {
        if (starter && starter === previousStarter) sameStreak += 1;
        else sameStreak = 1;
        // Three sentences opened by the same word in a row is the machine's
        // cadence; "And" resets it without touching the meaning.
        if (sameStreak >= 3 && starter !== "and" && /^[A-Z]/.test(piece)) {
          piece = "And " + piece[0].toLowerCase() + piece.slice(1);
          count(1);
          sameStreak = 1;
        }
        previousStarter = starter;
      }
      rewritten.push(piece);
    }
  }
  return rewritten.join(" ").replace(/\s{2,}/g, " ").trim();
}

/** The on-device rewrite: same meaning, fewer machine tells. Deterministic. */
export function humanizeDraft(input: string): RewriteResult {
  let edits = 0;
  const bump = (n: number) => {
    edits += n;
  };
  const paragraphs = input.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  const done = paragraphs.map((paragraph) => {
    if (!paragraph.trim()) return paragraph;
    const flat = paragraph.replace(/([^\n])[^\S\n]+\n[^\S\n]/g, "$1 ");
    return humanizeParagraph(flat, bump);
  });
  return { output: done.join("\n\n"), edits };
}

type Token = { text: string; word: string | null };

function tokenize(text: string): Token[] {
  const raw = text.split(/(\s+)/);
  const tokens: Token[] = [];
  for (const part of raw) {
    if (!part) continue;
    tokens.push({ text: part, word: /^\s+$/.test(part) ? null : part });
  }
  return tokens;
}

/**
 * Word-level diff (LCS) between the draft and the rewrite, with whitespace
 * tokens passed through unmarked. Used to draw the red revision marks.
 */
export function diffWords(original: string, rewritten: string): MarkedToken[] {
  const a = tokenize(original);
  const b = tokenize(rewritten);
  const wa = a.map((token) => token.word).filter((word): word is string => word !== null);
  const wb = b.map((token) => token.word).filter((word): word is string => word !== null);
  const n = wa.length;
  const m = wb.length;
  const marks: boolean[] = new Array(b.length).fill(false);
  if (n === 0 && m === 0) return b.map((token) => ({ text: token.text, changed: false }));

  // LCS table. A 1,000-word run keeps this under ~8 MB transiently; longer
  // inputs are refused before the rewrite, so the cap below never trips.
  if (n * m > 4_000_000) {
    return b.map((token) => ({ text: token.text, changed: token.word !== null }));
  }
  const table = new Int32Array((n + 1) * (m + 1));
  const at = (row: number, col: number) => row * (m + 1) + col;
  const norm = (word: string) => word.toLowerCase().replace(/[.,;:!?"'’()\[\]]+$/g, "");
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[at(i, j)] = norm(wa[i]) === norm(wb[j])
        ? table[at(i + 1, j + 1)] + 1
        : Math.max(table[at(i + 1, j)], table[at(i, j + 1)]);
    }
  }
  // Walk the table and mark which rewrite word-tokens survived unchanged.
  let i = 0;
  let j = 0;
  const bWordIndex: number[] = [];
  b.forEach((token, index) => {
    if (token.word !== null) bWordIndex.push(index);
  });
  while (i < n && j < m) {
    if (norm(wa[i]) === norm(wb[j])) {
      i += 1;
      j += 1;
    } else if (table[at(i + 1, j)] >= table[at(i, j + 1)]) {
      i += 1;
    } else {
      marks[bWordIndex[j]] = true;
      j += 1;
    }
  }
  while (j < m) {
    marks[bWordIndex[j]] = true;
    j += 1;
  }
  return b.map((token, index) => ({ text: token.text, changed: token.word !== null && marks[index] }));
}
