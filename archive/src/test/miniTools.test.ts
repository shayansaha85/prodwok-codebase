import { describe, expect, it } from 'vitest';
import {
  convertUnit,
  estimatePasswordStrength,
  evaluateExpression,
  evaluateRegexMatches,
  formatJsonText,
  formatXmlText,
  generatePassword,
  renderMarkdownToSafeHtml,
  tokenizeJson,
  tokenizeXml,
} from '@/lib/miniTools';

describe('evaluateExpression', () => {
  it('evaluates arithmetic expressions with precedence, parentheses, and percentages', () => {
    expect(evaluateExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateExpression('(2 + 3) × 4 ÷ 2')).toBe(10);
    expect(evaluateExpression('200 * 15%')).toBe(30);
    expect(evaluateExpression('0.1 + 0.2')).toBe(0.3);
  });

  it('returns null for invalid syntax or division by zero', () => {
    expect(evaluateExpression('10 / 0')).toBeNull();
    expect(evaluateExpression('2 + * 3')).toBeNull();
    expect(evaluateExpression('(1 + 2')).toBeNull();
  });
});

describe('convertUnit', () => {
  it('converts length, weight, data, and temperatures accurately', () => {
    expect(convertUnit(1, 'km', 'm', 'length')).toBe(1000);
    expect(convertUnit(100, 'C', 'F', 'temperature')).toBe(212);
    expect(convertUnit(32, 'F', 'C', 'temperature')).toBe(0);
    expect(convertUnit(1, 'GB', 'MB', 'data')).toBe(1024);
    expect(convertUnit(60, 'min', 'h', 'time')).toBe(1);
  });
});

describe('generatePassword', () => {
  it('generates passwords matching exact length and selected character classes', () => {
    const pw = generatePassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: true,
    });
    expect(pw).toHaveLength(20);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/\d/.test(pw)).toBe(true);
    expect(/[^A-Za-z0-9]/.test(pw)).toBe(true);
    expect(/[O0l1I]/.test(pw)).toBe(false);
    expect(estimatePasswordStrength(pw).entropyBits).toBeGreaterThan(80);
  });
});

describe('developer mini tools', () => {
  it('renders Markdown safely and handles partial/in-progress syntax without hanging', () => {
    const html = renderMarkdownToSafeHtml('# Title\n**Bold** <script>alert(1)</script>');
    expect(html).toContain('<h1');
    expect(html).toContain('<strong>Bold</strong>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');

    // In-progress lines typed interactively (e.g. "# ", "## ", "- ", "> ", "1. ", "```")
    expect(() => renderMarkdownToSafeHtml('# \n##   \n> \n- \n1. \n```')).not.toThrow();
  });

  it('beautifies, sorts keys, and validates JSON', () => {
    const ok = formatJsonText('{"b":1,"a":2}', { indent: 2, sortKeys: true });
    expect(ok.error).toBeNull();
    expect(ok.output).toBe('{\n  "a": 2,\n  "b": 1\n}');

    const bad = formatJsonText('{bad}');
    expect(bad.error).not.toBeNull();
  });

  it('beautifies and minifies well-formed XML', () => {
    const pretty = formatXmlText('<root><child>Hi</child></root>', { indentSize: 2 });
    expect(pretty.error).toBeNull();
    expect(pretty.output).toBe('<root>\n  <child>Hi</child>\n</root>');

    const min = formatXmlText('<root>\n  <child>Hi</child>\n</root>', { minify: true });
    expect(min.output).toBe('<root><child>Hi</child></root>');
  });

  it('evaluates regex matches, capture groups, and invalid syntax errors', () => {
    const res = evaluateRegexMatches('(\\d{4})-(\\d{2})', 'g', '2026-12 and 2027-01');
    expect(res.error).toBeNull();
    expect(res.matches).toHaveLength(2);
    expect(res.matches[0].groups).toEqual(['2026', '12']);

    const bad = evaluateRegexMatches('[unclosed', 'g', 'abc');
    expect(bad.error).not.toBeNull();
  });

  it('tokenizes JSON and XML losslessly for syntax color coding', () => {
    const jsonSample = '{\n  "app": "impstuff",\n  "ver": 2,\n  "ok": true,\n  "empty": null\n}';
    const jsonTokens = tokenizeJson(jsonSample);
    expect(jsonTokens.map((t) => t.text).join('')).toBe(jsonSample);
    expect(jsonTokens.some((t) => t.kind === 'key' && t.text === '"app"')).toBe(true);
    expect(jsonTokens.some((t) => t.kind === 'string' && t.text === '"impstuff"')).toBe(true);
    expect(jsonTokens.some((t) => t.kind === 'number' && t.text === '2')).toBe(true);
    expect(jsonTokens.some((t) => t.kind === 'boolean' && t.text === 'true')).toBe(true);
    expect(jsonTokens.some((t) => t.kind === 'null' && t.text === 'null')).toBe(true);

    const xmlSample = '<?xml version="1.0"?>\n<!-- note -->\n<task priority="high">Done</task>';
    const xmlTokens = tokenizeXml(xmlSample);
    expect(xmlTokens.map((t) => t.text).join('')).toBe(xmlSample);
    expect(xmlTokens.some((t) => t.kind === 'decl')).toBe(true);
    expect(xmlTokens.some((t) => t.kind === 'comment')).toBe(true);
    expect(xmlTokens.some((t) => t.kind === 'tag' && t.text === 'task')).toBe(true);
    expect(xmlTokens.some((t) => t.kind === 'attrName' && t.text === 'priority')).toBe(true);
    expect(xmlTokens.some((t) => t.kind === 'attrValue' && t.text === '"high"')).toBe(true);
  });
});
