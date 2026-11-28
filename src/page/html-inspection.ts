// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";

export type HtmlInspectionSource = Readonly<{ html: string; url?: string | URL; signal?: AbortSignal }>;
type Severity = "Blocker" | "Critical" | "Major" | "Minor";
type Finding = Readonly<{
  rule: string;
  severity: Severity;
  message: string;
  line: number;
  text: string;
  url?: string;
}>;
type Report = (finding: { severity: Severity; message: string; offset: number; length?: number }) => void;
type Rule = {
  name: string;
  run(source: Readonly<{ html: string; url?: string; signal?: AbortSignal; exclude: readonly string[] }>,
    report: Report): void | Promise<void>;
};

const migration = {
  "unscoped-query": { severity: "Critical", message: "Scope the selector to the current page root." },
  "direct-value-write": { severity: "Major", message: "Write the field through its bound component or Rows." }
} as const;
type MigrationRule = keyof typeof migration;
type Options = {
  rules?: readonly (MigrationRule | Rule)[];
  exclude?: readonly string[];
  onFinding?: (finding: Finding) => void | Promise<void>;
  abortOnError?: boolean;
};

function error(code: string, message: string, detail?: Record<string, unknown>, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "createHtmlInspector", code, message, detail, cause });
}

const rawText = new Set(["iframe", "noembed", "noframes", "noscript", "script", "style", "textarea", "title", "xmp"]);
function* inlineScripts(html: string): Generator<{ text: string; offset: number }> {
  const tags = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)(?=[\t\n\f\r />])((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi;
  const endings = /<\/([a-z][\w:-]*)(?=[\t\n\f\r />])[^>]*>/gi;
  let inert = 0;
  for (let tag; (tag = tags.exec(html));) {
    const name = tag[2]?.toLowerCase();
    if (name === "template") inert = Math.max(0, inert + (tag[1] ? -1 : 1));
    if (!name || tag[1] || !rawText.has(name)) continue;
    const offset = tags.lastIndex;
    endings.lastIndex = offset;
    let end;
    while ((end = endings.exec(html)) && end[1].toLowerCase() !== name) { /* Find this raw element's end. */ }
    tags.lastIndex = end ? endings.lastIndex : html.length;
    if (name !== "script" || inert) continue;
    const attributes = new Map<string, string>();
    for (const [, key, double, single, bare] of tag[3].matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g)) {
      const lower = key.toLowerCase();
      if (!attributes.has(lower)) attributes.set(lower, double ?? single ?? bare ?? "");
    }
    const type = attributes.get("type")?.trim().toLowerCase() ?? "";
    if (!attributes.has("src") && (!type || type === "module" ||
        /^(?:text|application)\/(?:x-)?(?:javascript|ecmascript)(?:1\.[0-5])?$/.test(type))) {
      yield { text: html.slice(offset, end?.index ?? html.length), offset };
    }
  }
}

type Token = { text: string; offset: number };
function tokenize(script: string): Token[] {
  // shortcut: migration checks recognize lexical calls, use an application's JS parser rule when syntax-level coverage is needed.
  const token = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|[a-zA-Z_$][\w$]*|\?\.|./gy;
  const regex = /\/(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/iy;
  const beforeRegex = /^(?:[([{,:;=!?&|~%+\-^*]|return|throw|case|yield|await|typeof|void|delete|else|do)$/;
  const tokens: Token[] = [];
  for (let match; (match = token.exec(script));) {
    let text = match[0];
    if (/^\s|^\/[/*]/.test(text)) continue;
    if (text === "/" && (beforeRegex.test(tokens.at(-1)?.text ?? ";") ||
        tokens.at(-1)?.text === ">" && tokens.at(-2)?.text === "=")) {
      regex.lastIndex = match.index;
      const literal = regex.exec(script);
      if (literal) { text = literal[0]; token.lastIndex = regex.lastIndex; }
    }
    tokens.push({ text, offset: match.index });
  }
  return tokens;
}

function inspectLegacy(html: string): Record<MigrationRule, number[]> {
  const found = { "unscoped-query": [] as number[], "direct-value-write": [] as number[] };
  const componentMethods = /^(?:cont|comm|select|form|list|grid|pagination|tree|instance)$/;
  for (const { text, offset } of inlineScripts(html)) {
    const tokens = tokenize(text);
    const stack: { index: number; comma: boolean }[] = [];
    const calls = new Map<number, { end: number; comma: boolean }>();
    for (const [index, token] of tokens.entries()) {
      if (token.text === "(" || token.text === "[" || token.text === "{") stack.push({ index, comma: false });
      else if (token.text === ",") {
        if (stack.length && tokens[index + 1]?.text !== ")") stack.at(-1)!.comma = true;
      } else if (token.text === ")" || token.text === "]" || token.text === "}") {
        const group = stack.pop();
        if (group && tokens[group.index].text === "(" && token.text === ")") {
          calls.set(group.index, { end: index, comma: group.comma });
        }
      }
    }
    for (const [index, name] of tokens.entries()) {
      if ((name.text !== "$" && name.text !== "N") || tokens[index - 1]?.text === "." || tokens[index - 1]?.text === "?.") continue;
      const call = calls.get(index + 1);
      if (!call) continue;
      const op = tokens[call.end + 1]?.text;
      const method = op === "." || op === "?." ? tokens[call.end + 2]?.text : undefined;
      const setter = method === "val" ? calls.get(call.end + 3) : undefined;
      if (setter && setter.end > call.end + 4) found["direct-value-write"].push(offset + name.offset);
      const first = tokens[index + 2]?.text;
      if (call.comma || index + 2 === call.end || !first || !/^["']/.test(first) ||
          method && componentMethods.test(method)) continue;
      const selector = first.slice(1, -1).trim();
      if (selector.startsWith("<") || /^(?:html|body)$/.test(selector)) continue;
      found["unscoped-query"].push(offset + name.offset);
    }
  }
  return found;
}

function aborted(): DOMException {
  return new DOMException("HTML inspection aborted", "AbortError");
}

function capture(supplied: Options["rules"]): readonly (MigrationRule | Rule)[] {
  const names = new Set<string>();
  return Array.from(supplied ?? Object.keys(migration) as MigrationRule[], rule => {
    const captured = rule && typeof rule === "object" ? { name: rule.name, run: rule.run } : rule;
    const name = typeof captured === "string" ? captured : captured?.name;
    if (typeof name !== "string" || !name.trim() || (typeof captured === "string"
      ? !Object.hasOwn(migration, name) : typeof captured?.run !== "function")) {
      throw error("HTML_INSPECTION_OPTIONS", "Use a named migration rule or a custom rule with a name and run function.");
    }
    if (names.has(name)) throw error("HTML_INSPECTION_OPTIONS", "Inspection rule names must be unique.", { rule: name });
    names.add(name);
    return captured;
  });
}

export function createHtmlInspector(options: Options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("HTML_INSPECTION_OPTIONS", "Use an inspection options object.");
  }
  const { rules: supplied, exclude: exclusions, onFinding, abortOnError = false } = options;
  if (supplied !== undefined && !Array.isArray(supplied) ||
      exclusions !== undefined && (!Array.isArray(exclusions) ||
        Array.from(exclusions).some(value => typeof value !== "string" || !value)) ||
      onFinding !== undefined && typeof onFinding !== "function" || typeof abortOnError !== "boolean") {
    throw error("HTML_INSPECTION_OPTIONS", "Use rule and exclusion arrays, an optional reporter, and a boolean abortOnError.");
  }
  const rules = capture(supplied), exclude = Object.freeze([...(exclusions ?? [])]);
  return async (input: HtmlInspectionSource): Promise<readonly Finding[]> => {
    const { html, signal, url: location } = input ?? {};
    if (typeof html !== "string" || location !== undefined && typeof location !== "string" && !(location instanceof URL)) {
      throw error("HTML_INSPECTION_SOURCE", "Supply HTML text and an optional source URL.");
    }
    const url = typeof location === "string" ? location : location?.href;
    const source = Object.freeze({ html, url, signal, exclude });
    const active = () => { if (signal?.aborted) throw aborted(); };
    active();
    async function inspect(): Promise<readonly Finding[]> {
      let lines: number[] | undefined;
      let builtins: ReturnType<typeof inspectLegacy> | undefined;
      const findings: Finding[] = [];
      for (const rule of rules) {
        active();
        const name = typeof rule === "string" ? rule : rule.name;
        let reporting = true;
        const add: Report = issue => {
          if (!reporting || signal?.aborted) return;
          if (!issue || !["Blocker", "Critical", "Major", "Minor"].includes(issue.severity) ||
              typeof issue.message !== "string" || !issue.message.trim() ||
              !Number.isSafeInteger(issue.offset) || issue.offset < 0 || issue.offset > html.length ||
              issue.length !== undefined && (!Number.isSafeInteger(issue.length) || issue.length < 0 || issue.offset + issue.length > html.length)) {
            throw error("HTML_INSPECTION_RULE", "A finding needs a severity, message and offset or length within the HTML.", { rule: name, url });
          }
          lines ??= [0, ...Array.from(html.matchAll(/\r\n|\r|\n/g), match => match.index! + match[0].length)];
          let low = 0, high = lines.length;
          while (low + 1 < high) {
            const middle = (low + high) >>> 1;
            if (lines[middle] <= issue.offset) low = middle;
            else high = middle;
          }
          const text = issue.length === undefined
            ? html.slice(issue.offset, lines[low + 1] ?? html.length).replace(/[\r\n]+$/, "")
            : html.slice(issue.offset, issue.offset + issue.length);
          if (!exclude.some(fragment => text.includes(fragment))) {
            findings.push(Object.freeze({ rule: name, severity: issue.severity, message: issue.message, line: low + 1, text, url }));
          }
        };
        try {
          if (typeof rule === "string") {
            builtins ??= inspectLegacy(html);
            for (const offset of builtins[rule]) add({ ...migration[rule], offset });
          } else {
            const { run } = rule;
            await run(source, add);
          }
        } catch (cause) {
          active();
          if (cause instanceof FrameworkError && cause.api === "createHtmlInspector") throw cause;
          throw error("HTML_INSPECTION_RULE", "An HTML inspection rule failed.", { rule: name, url }, cause);
        } finally { reporting = false; }
      }
      for (const finding of findings) {
        active();
        if (onFinding) {
          try { await onFinding(finding); }
          catch (cause) {
            active();
            throw error("HTML_INSPECTION_REPORT", "An HTML inspection reporter failed.", { rule: finding.rule, url }, cause);
          }
        }
        active();
        if (abortOnError && (finding.severity === "Blocker" || finding.severity === "Critical")) {
          throw error("HTML_INSPECTION_BLOCKED", "An HTML inspection finding blocked the view.", { finding });
        }
      }
      return Object.freeze(findings);
    }
    if (!signal) return inspect();
    let abort: () => void = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(aborted());
      signal.addEventListener("abort", abort, { once: true });
    });
    try { return await Promise.race([inspect(), cancelled]); }
    finally { signal.removeEventListener("abort", abort); }
  };
}
