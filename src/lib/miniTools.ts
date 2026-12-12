/**
 * Safe recursive-descent arithmetic expression evaluator (no eval).
 * Supports +, -, *, /, parentheses, unary +/-, and postfix % (percent).
 */
export function evaluateExpression(raw: string): number | null {
  const input = raw.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '').trim();
  if (!input) return null;

  let pos = 0;

  const skipSpaces = () => {
    while (pos < input.length && /\s/.test(input[pos])) pos++;
  };

  const parsePrimary = (): number | null => {
    skipSpaces();
    if (pos >= input.length) return null;

    if (input[pos] === '(') {
      pos++;
      const val = parseAddSub();
      skipSpaces();
      if (val === null || input[pos] !== ')') return null;
      pos++;
      return val;
    }

    const numMatch = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(input.slice(pos));
    if (!numMatch) return null;
    pos += numMatch[0].length;
    return Number(numMatch[0]);
  };

  const parseUnary = (): number | null => {
    skipSpaces();
    if (input[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (input[pos] === '-') {
      pos++;
      const val = parseUnary();
      return val === null ? null : -val;
    }
    let val = parsePrimary();
    if (val === null) return null;
    skipSpaces();
    while (input[pos] === '%') {
      pos++;
      val = val / 100;
      skipSpaces();
    }
    return val;
  };

  const parseMulDiv = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;
    while (true) {
      skipSpaces();
      const op = input[pos];
      if (op !== '*' && op !== '/') break;
      pos++;
      const right = parseUnary();
      if (right === null) return null;
      if (op === '*') left *= right;
      else {
        if (right === 0) return null;
        left /= right;
      }
    }
    return left;
  };

  const parseAddSub = (): number | null => {
    let left = parseMulDiv();
    if (left === null) return null;
    while (true) {
      skipSpaces();
      const op = input[pos];
      if (op !== '+' && op !== '-') break;
      pos++;
      const right = parseMulDiv();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const result = parseAddSub();
  skipSpaces();
  if (result === null || pos !== input.length || !Number.isFinite(result)) {
    return null;
  }
  return Number(result.toPrecision(12));
}

export type UnitCategory = 'length' | 'weight' | 'temperature' | 'data' | 'speed' | 'time';

export interface UnitDefinition {
  id: string;
  label: string;
  short: string;
  toBase: number; // multiplier to category base unit (ignored for temperature)
}

export const UNIT_CATEGORIES: Record<
  UnitCategory,
  { label: string; units: UnitDefinition[] }
> = {
  length: {
    label: 'Length',
    units: [
      { id: 'mm', label: 'Millimeters', short: 'mm', toBase: 0.001 },
      { id: 'cm', label: 'Centimeters', short: 'cm', toBase: 0.01 },
      { id: 'm', label: 'Meters', short: 'm', toBase: 1 },
      { id: 'km', label: 'Kilometers', short: 'km', toBase: 1000 },
      { id: 'in', label: 'Inches', short: 'in', toBase: 0.0254 },
      { id: 'ft', label: 'Feet', short: 'ft', toBase: 0.3048 },
      { id: 'yd', label: 'Yards', short: 'yd', toBase: 0.9144 },
      { id: 'mi', label: 'Miles', short: 'mi', toBase: 1609.344 },
    ],
  },
  weight: {
    label: 'Weight',
    units: [
      { id: 'mg', label: 'Milligrams', short: 'mg', toBase: 0.000001 },
      { id: 'g', label: 'Grams', short: 'g', toBase: 0.001 },
      { id: 'kg', label: 'Kilograms', short: 'kg', toBase: 1 },
      { id: 'oz', label: 'Ounces', short: 'oz', toBase: 0.028349523125 },
      { id: 'lb', label: 'Pounds', short: 'lb', toBase: 0.45359237 },
    ],
  },
  temperature: {
    label: 'Temperature',
    units: [
      { id: 'C', label: 'Celsius', short: '°C', toBase: 1 },
      { id: 'F', label: 'Fahrenheit', short: '°F', toBase: 1 },
      { id: 'K', label: 'Kelvin', short: 'K', toBase: 1 },
    ],
  },
  data: {
    label: 'Data',
    units: [
      { id: 'B', label: 'Bytes', short: 'B', toBase: 1 },
      { id: 'KB', label: 'Kilobytes', short: 'KB', toBase: 1024 },
      { id: 'MB', label: 'Megabytes', short: 'MB', toBase: 1024 ** 2 },
      { id: 'GB', label: 'Gigabytes', short: 'GB', toBase: 1024 ** 3 },
      { id: 'TB', label: 'Terabytes', short: 'TB', toBase: 1024 ** 4 },
    ],
  },
  speed: {
    label: 'Speed',
    units: [
      { id: 'ms', label: 'Meters / sec', short: 'm/s', toBase: 1 },
      { id: 'kmh', label: 'Kilometers / hr', short: 'km/h', toBase: 1 / 3.6 },
      { id: 'mph', label: 'Miles / hr', short: 'mph', toBase: 0.44704 },
      { id: 'kn', label: 'Knots', short: 'kn', toBase: 0.514444 },
    ],
  },
  time: {
    label: 'Time',
    units: [
      { id: 's', label: 'Seconds', short: 's', toBase: 1 },
      { id: 'min', label: 'Minutes', short: 'min', toBase: 60 },
      { id: 'h', label: 'Hours', short: 'hr', toBase: 3600 },
      { id: 'd', label: 'Days', short: 'day', toBase: 86400 },
      { id: 'wk', label: 'Weeks', short: 'wk', toBase: 604800 },
    ],
  },
};

export function convertUnit(
  value: number,
  fromId: string,
  toId: string,
  category: UnitCategory,
): number {
  if (!Number.isFinite(value)) return 0;
  if (fromId === toId) return value;

  if (category === 'temperature') {
    let celsius = value;
    if (fromId === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'K') celsius = value - 273.15;

    let out = celsius;
    if (toId === 'F') out = (celsius * 9) / 5 + 32;
    else if (toId === 'K') out = celsius + 273.15;
    return Number(out.toPrecision(10));
  }

  const list = UNIT_CATEGORIES[category].units;
  const fromUnit = list.find((u) => u.id === fromId);
  const toUnit = list.find((u) => u.id === toId);
  if (!fromUnit || !toUnit) return value;

  const baseVal = value * fromUnit.toBase;
  return Number((baseVal / toUnit.toBase).toPrecision(10));
}

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}|;:,.<>?';
const AMBIGUOUS = /[O0l1I]/g;

function secureRandomInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

export function generatePassword(opts: PasswordOptions): string {
  const clean = (s: string) => (opts.excludeAmbiguous ? s.replace(AMBIGUOUS, '') : s);
  const pools: string[] = [];
  if (opts.uppercase) pools.push(clean(UPPER));
  if (opts.lowercase) pools.push(clean(LOWER));
  if (opts.numbers) pools.push(clean(DIGITS));
  if (opts.symbols) pools.push(SYMBOLS);

  if (pools.length === 0) {
    pools.push(clean(LOWER));
  }

  const len = Math.max(4, Math.min(128, Math.floor(opts.length)));
  const combined = pools.join('');
  const chars: string[] = [];

  for (let i = 0; i < Math.min(pools.length, len); i++) {
    const pool = pools[i];
    chars.push(pool[secureRandomInt(pool.length)]);
  }
  while (chars.length < len) {
    chars.push(combined[secureRandomInt(combined.length)]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function estimatePasswordStrength(password: string) {
  let poolSize = 0;
  if (/[a-z]/.test(password)) poolSize += 26;
  if (/[A-Z]/.test(password)) poolSize += 26;
  if (/\d/.test(password)) poolSize += 10;
  if (/[^A-Za-z0-9]/.test(password)) poolSize += 26;

  const entropyBits =
    poolSize > 0 ? Math.round(password.length * Math.log2(poolSize)) : 0;

  if (entropyBits >= 80) return { label: 'Very Strong', color: 'text-emerald-600 dark:text-emerald-400', pct: 100, entropyBits };
  if (entropyBits >= 60) return { label: 'Strong', color: 'text-primary', pct: 75, entropyBits };
  if (entropyBits >= 40) return { label: 'Fair', color: 'text-amber-600 dark:text-amber-400', pct: 50, entropyBits };
  return { label: 'Weak', color: 'text-destructive', pct: 25, entropyBits };
}

/* -------------------------------------------------------------------------- */
/* Markdown Previewer (XSS-safe HTML renderer)                                */
/* -------------------------------------------------------------------------- */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(raw: string): string {
  // Extract inline code first so *, _, [] inside `code` aren't processed
  const codeTokens: string[] = [];
  let s = raw.replace(/`([^`]+)`/g, (_, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code class="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">${escapeHtml(code)}</code>`,
    );
    return `\u0000CODE${idx}\u0000`;
  });

  s = escapeHtml(s);
  // Links [label](url) restricted to http/https/mailto
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    const cleanUrl = url.replace(/&amp;/g, '&');
    if (!/^(https?:\/\/|mailto:)/i.test(cleanUrl)) return label;
    return `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  return s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] ?? '');
}

export function renderMarkdownToSafeHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  const isBlockStart = (l: string) =>
    l.trimStart().startsWith('```') ||
    /^(#{1,6})\s+(.*)$/.test(l) ||
    l.trimStart().startsWith('> ') ||
    /^\s*[-*•]\s+/.test(l) ||
    /^\s*\d+\.\s+/.test(l) ||
    /^---+$|^\*\*\*+$/.test(l.trim());

  while (i < lines.length) {
    const startI = i;
    const line = lines[i];

    // Fenced code blocks ```
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      out.push(
        `<pre class="rounded-xl border border-border bg-secondary/70 p-3 font-mono text-xs overflow-x-auto my-2"><code>${escapeHtml(
          codeLines.join('\n'),
        )}</code></pre>`,
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    if (/^---+$|^\*\*\*+$/.test(line.trim())) {
      out.push('<hr class="my-3 border-border" />');
      i++;
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const lvl = headingMatch[1].length;
      const cls =
        lvl === 1
          ? 'text-xl font-bold mt-4 mb-2'
          : lvl === 2
            ? 'text-lg font-semibold mt-3.5 mb-1.5'
            : 'text-base font-semibold mt-3 mb-1';
      out.push(`<h${lvl} class="${cls}">${renderInlineMarkdown(headingMatch[2])}</h${lvl}>`);
      i++;
      continue;
    }

    if (line.trimStart().startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('> ')) {
        quoteLines.push(renderInlineMarkdown(lines[i].trimStart().slice(2)));
        i++;
      }
      out.push(
        `<blockquote class="border-l-2 border-primary/50 pl-3 italic text-muted-foreground my-2">${quoteLines.join(
          '<br />',
        )}</blockquote>`,
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*•]\s+/, '');
        items.push(`<li>${renderInlineMarkdown(text)}</li>`);
        i++;
      }
      out.push(`<ul class="list-disc pl-5 my-2 space-y-1 text-sm">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li>${renderInlineMarkdown(text)}</li>`);
        i++;
      }
      out.push(`<ol class="list-decimal pl-5 my-2 space-y-1 text-sm">${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const pLines: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      pLines.push(renderInlineMarkdown(lines[i]));
      i++;
    }
    if (i === startI) {
      pLines.push(renderInlineMarkdown(lines[i]));
      i++;
    }
    out.push(`<p class="text-sm leading-relaxed my-1.5">${pLines.join('<br />')}</p>`);
  }

  return out.join('');
}

/* -------------------------------------------------------------------------- */
/* JSON Beautifier / Minifier                                                 */
/* -------------------------------------------------------------------------- */
function sortObjectKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortObjectKeysDeep);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      out[key] = sortObjectKeysDeep((val as Record<string, unknown>)[key]);
    }
    return out;
  }
  return val;
}

export function formatJsonText(
  raw: string,
  options: { indent?: number; minify?: boolean; sortKeys?: boolean } = {},
): { output: string; error: string | null } {
  if (!raw.trim()) return { output: '', error: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    const data = options.sortKeys ? sortObjectKeysDeep(parsed) : parsed;
    const output = options.minify
      ? JSON.stringify(data)
      : JSON.stringify(data, null, options.indent ?? 2);
    return { output, error: null };
  } catch (err) {
    return {
      output: '',
      error: err instanceof Error ? err.message : 'Invalid JSON',
    };
  }
}

/* -------------------------------------------------------------------------- */
/* XML Beautifier / Minifier                                                  */
/* -------------------------------------------------------------------------- */
export function formatXmlText(
  raw: string,
  options: { indentSize?: number; minify?: boolean } = {},
): { output: string; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { output: '', error: null };

  // Validate XML well-formedness when DOMParser is present
  if (typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(trimmed, 'application/xml');
    const errNode = parsed.querySelector('parsererror');
    if (errNode) {
      return {
        output: '',
        error: errNode.textContent?.trim().split('\n')[0] || 'Malformed XML document',
      };
    }
  }

  if (options.minify) {
    const minified = trimmed
      .replace(/>\s+</g, '><')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return { output: minified, error: null };
  }

  const indentUnit = ' '.repeat(options.indentSize ?? 2);
  const reg = /(>)(<)(\/*)/g;
  const spaced = trimmed.replace(/>\s+</g, '><').replace(reg, '$1\n$2$3');
  const lines = spaced.split('\n');
  let pad = 0;
  const formatted: string[] = [];

  for (const line of lines) {
    const item = line.trim();
    if (!item) continue;

    if (/^<\/\w/.test(item)) {
      pad = Math.max(0, pad - 1);
    }

    formatted.push(`${indentUnit.repeat(pad)}${item}`);

    if (
      /^<\w[^>]*[^/]>.*$/.test(item) &&
      !/^<(\w+)[^>]*>.*<\/\1>$/.test(item) &&
      !/^<[?!]/.test(item)
    ) {
      pad += 1;
    }
  }

  return { output: formatted.join('\n'), error: null };
}

export type CodeTokenKind =
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'punct'
  | 'tag'
  | 'attrName'
  | 'attrValue'
  | 'comment'
  | 'decl'
  | 'plain';

export interface CodeToken {
  kind: CodeTokenKind;
  text: string;
}

export function tokenizeJson(text: string): CodeToken[] {
  if (!text) return [];
  const tokens: CodeToken[] = [];
  const re =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\]:,])/g;

  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ kind: 'plain', text: text.slice(lastIndex, m.index) });
    }
    if (m[1] !== undefined) {
      if (m[2] !== undefined) {
        tokens.push({ kind: 'key', text: m[1] });
        tokens.push({ kind: 'punct', text: m[2] });
      } else {
        tokens.push({ kind: 'string', text: m[1] });
      }
    } else if (m[3] !== undefined) {
      tokens.push({ kind: 'boolean', text: m[3] });
    } else if (m[4] !== undefined) {
      tokens.push({ kind: 'null', text: m[4] });
    } else if (m[5] !== undefined) {
      tokens.push({ kind: 'number', text: m[5] });
    } else if (m[6] !== undefined) {
      tokens.push({ kind: 'punct', text: m[6] });
    }
    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: 'plain', text: text.slice(lastIndex) });
  }
  return tokens;
}

export function tokenizeXml(text: string): CodeToken[] {
  if (!text) return [];
  const tokens: CodeToken[] = [];
  const blockRe =
    /(<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![A-Za-z]+(?:[^>"']|"[^"]*"|'[^']*')*>|<\/?[^\s>/]+(?:[^>"']|"[^"]*"|'[^']*')*>)/g;

  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(text)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ kind: 'plain', text: text.slice(lastIndex, m.index) });
    }
    const block = m[0];
    if (block.startsWith('<!--')) {
      tokens.push({ kind: 'comment', text: block });
    } else if (block.startsWith('<?') || block.startsWith('<!')) {
      tokens.push({ kind: 'decl', text: block });
    } else {
      const tagMatch = block.match(/^(<\/?)([^\s>/]+)([\s\S]*?)(\s*\/?>)$/);
      if (!tagMatch) {
        tokens.push({ kind: 'plain', text: block });
      } else {
        tokens.push({ kind: 'punct', text: tagMatch[1] });
        tokens.push({ kind: 'tag', text: tagMatch[2] });

        const attrsStr = tagMatch[3];
        if (attrsStr) {
          const attrRe = /([^\s=/>]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'>]+)/g;
          let attrLast = 0;
          let am: RegExpExecArray | null;
          while ((am = attrRe.exec(attrsStr)) !== null) {
            if (am.index > attrLast) {
              tokens.push({ kind: 'plain', text: attrsStr.slice(attrLast, am.index) });
            }
            tokens.push({ kind: 'attrName', text: am[1] });
            tokens.push({ kind: 'punct', text: am[2] });
            tokens.push({ kind: 'attrValue', text: am[3] });
            attrLast = attrRe.lastIndex;
          }
          if (attrLast < attrsStr.length) {
            tokens.push({ kind: 'plain', text: attrsStr.slice(attrLast) });
          }
        }

        tokens.push({ kind: 'punct', text: tagMatch[4] });
      }
    }
    lastIndex = blockRe.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: 'plain', text: text.slice(lastIndex) });
  }
  return tokens;
}

/* -------------------------------------------------------------------------- */
/* Regex Tester                                                               */
/* -------------------------------------------------------------------------- */
export interface RegexMatchDetail {
  index: number;
  length: number;
  match: string;
  groups: string[];
}

export function evaluateRegexMatches(
  pattern: string,
  flags: string,
  text: string,
): { matches: RegexMatchDetail[]; error: string | null } {
  if (!pattern) return { matches: [], error: null };

  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (err) {
    return {
      matches: [],
      error: err instanceof Error ? err.message : 'Invalid regular expression',
    };
  }

  const matches: RegexMatchDetail[] = [];
  if (!regex.global) {
    const m = regex.exec(text);
    if (m) {
      matches.push({
        index: m.index,
        length: m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => g ?? ''),
      });
    }
    return { matches, error: null };
  }

  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = regex.exec(text)) !== null && guard < 1000) {
    guard++;
    matches.push({
      index: m.index,
      length: m[0].length,
      match: m[0],
      groups: m.slice(1).map((g) => g ?? ''),
    });
    if (m[0].length === 0) {
      regex.lastIndex++;
    }
  }

  return { matches, error: null };
}
