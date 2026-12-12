import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  aesDecrypt,
  aesEncrypt,
  CATEGORY_INFO,
  computeHash,
  CRYPTO_METHODS,
  formatIntegerInBase,
  parseIntegerInBase,
  runEncoding,
  type EncodingMethod,
  type HashMethod,
  type ToolCategory,
  type TransformMethod,
} from '@/lib/textCrypto';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

/* -------------------------------------------------------------------------- */
/* 10. Text Encoder / Decoder / Encryptor / Hasher                            */
/* -------------------------------------------------------------------------- */
export function TextEncoderTool() {
  const [category, setCategory] = useState<ToolCategory>('encoding');
  const [method, setMethod] = useState<TransformMethod>('base64');
  const [direction, setDirection] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('Hello World');
  const [shift, setShift] = useState(3);
  const [passphrase, setPassphrase] = useState('my-secret-key');
  const [showKey, setShowKey] = useState(false);
  const [asyncOutput, setAsyncOutput] = useState('');
  const [asyncError, setAsyncError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const methodsInCategory = useMemo(
    () => CRYPTO_METHODS.filter((m) => m.category === category),
    [category],
  );
  const activeDescriptor =
    CRYPTO_METHODS.find((m) => m.id === method) ?? methodsInCategory[0];

  const handleSelectCategory = (nextCat: ToolCategory) => {
    setCategory(nextCat);
    const first = CRYPTO_METHODS.find((m) => m.category === nextCat);
    if (first) {
      setMethod(first.id);
      setDirection('encode');
    }
  };

  const handleSelectMethod = (nextId: TransformMethod) => {
    setMethod(nextId);
  };

  // Synchronous calculation for encoding methods
  const syncResult = useMemo(() => {
    if (category !== 'encoding') return null;
    try {
      const value = runEncoding(method as EncodingMethod, direction, input, shift);
      return { value, error: null as string | null };
    } catch (err) {
      return {
        value: '',
        error: err instanceof Error ? err.message : 'Invalid input for selected encoding.',
      };
    }
  }, [category, method, direction, input, shift]);

  // Async Web Crypto / hash pipeline for encryption and hashing
  useEffect(() => {
    if (category === 'encoding') return;
    let cancelled = false;

    const run = async () => {
      try {
        let out = '';
        if (category === 'hashing') {
          out = await computeHash(method as HashMethod, input);
        } else if (!input && direction === 'decode') {
          out = '';
        } else if (direction === 'encode') {
          out = await aesEncrypt(input, passphrase);
        } else {
          out = await aesDecrypt(input, passphrase);
        }
        if (!cancelled) {
          setAsyncOutput(out);
          setAsyncError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setAsyncOutput('');
          setAsyncError(err instanceof Error ? err.message : 'Transformation failed.');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [category, method, direction, input, passphrase]);

  const output = category === 'encoding' ? (syncResult?.value ?? '') : asyncOutput;
  const error = category === 'encoding' ? (syncResult?.error ?? null) : asyncError;
  const info = CATEGORY_INFO[category];

  const handleCopy = () => {
    if (!output) return;
    void navigator.clipboard?.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleSwap = () => {
    if (category === 'hashing' || error) return;
    setInput(output);
    setDirection((d) => (d === 'encode' ? 'decode' : 'encode'));
  };

  return (
    <div className="space-y-4">
      {/* Category Switch + Clear Distinction Banner */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Transformation category"
            className="inline-flex rounded-xl border border-border bg-secondary/40 p-1"
          >
            {(['encoding', 'encryption', 'hashing'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectCategory(cat)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                  category === cat
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {CATEGORY_INFO[cat].title}
              </button>
            ))}
          </div>

          <Badge variant="secondary" className="text-[11px] gap-1.5">
            {category === 'encryption' ? (
              <KeyRound className="h-3 w-3" />
            ) : category === 'hashing' ? (
              <ShieldCheck className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3 opacity-60" />
            )}
            <span>{info.badge}</span>
          </Badge>
        </div>

        <p className="text-xs text-muted-foreground rounded-lg border border-border/70 bg-secondary/25 px-3 py-2">
          <strong className="text-foreground">{info.title}:</strong> {info.description}
        </p>

        {/* Format Pills */}
        <div className="flex flex-wrap gap-1.5">
          {methodsInCategory.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleSelectMethod(m.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                method === m.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent/40',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Direction / Key / Shift Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            {category !== 'hashing' && (
              <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDirection('encode')}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    direction === 'encode'
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {category === 'encryption' ? 'Encrypt' : 'Encode'}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('decode')}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    direction === 'decode'
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {category === 'encryption' ? 'Decrypt' : 'Decode'}
                </button>
              </div>
            )}

            {category === 'hashing' && (
              <Badge variant="outline" className="text-[11px]">
                One-Way Hash (Cannot Decode)
              </Badge>
            )}

            {activeDescriptor.hasShift && (
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>Shift:</span>
                <Input
                  type="number"
                  aria-label="Caesar cipher shift"
                  min={1}
                  max={25}
                  value={shift}
                  onChange={(e) => setShift(Math.max(1, Math.min(25, Number(e.target.value) || 1)))}
                  className="h-7 w-16 text-xs"
                />
              </label>
            )}

            {activeDescriptor.requiresKey && (
              <div className="relative flex items-center">
                <Input
                  type={showKey ? 'text' : 'password'}
                  aria-label="AES encryption passphrase"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter secret passphrase…"
                  className="h-8 w-52 pr-8 text-xs"
                />
                <button
                  type="button"
                  aria-label={showKey ? 'Hide passphrase' : 'Show passphrase'}
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2 text-muted-foreground hover:text-foreground"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            )}

            <span className="text-[11px] text-muted-foreground">{activeDescriptor.hint}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {category !== 'hashing' && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                onClick={handleSwap}
                disabled={!output || Boolean(error)}
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Swap</span>
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setInput('Hello World')}
            >
              Sample
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setInput('')}
            >
              Clear
            </Button>
          </div>
        </div>
      </Card>

      {/* Input / Output Boxes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Input</span>
            <span className="tabular-nums">{input.length} chars</span>
          </div>
          <Textarea
            rows={10}
            aria-label="Text encoder input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter text or encoded payload…"
            className="font-mono text-xs leading-relaxed resize-y"
          />
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {activeDescriptor.label} Output
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!output}
              className="h-7 px-2.5 text-xs"
              onClick={handleCopy}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>

          {error ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </div>
          ) : (
            <Textarea
              rows={10}
              readOnly
              aria-label="Text encoder output"
              value={output}
              placeholder="Result will appear here…"
              className="font-mono text-xs leading-relaxed resize-y bg-secondary/35"
            />
          )}
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. Number Base Converter (Decimal <-> Binary, Octal, Hex, Custom Base)    */
/* -------------------------------------------------------------------------- */
export function NumberBaseTool() {
  const [decValue, setDecValue] = useState('255');
  const [activeBase, setActiveBase] = useState<number>(10);
  const [drafts, setDrafts] = useState<Record<number, string>>({
    10: '255',
    2: '11111111',
    8: '377',
    16: 'FF',
  });
  const [customBase, setCustomBase] = useState(32);
  const [customDraft, setCustomDraft] = useState('7V');
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const applyFromBigInt = (n: bigint, sourceBase: number, rawSource: string) => {
    const next: Record<number, string> = {
      10: formatIntegerInBase(n, 10),
      2: formatIntegerInBase(n, 2),
      8: formatIntegerInBase(n, 8),
      16: formatIntegerInBase(n, 16),
    };
    if (sourceBase in next) next[sourceBase] = rawSource;
    setDecValue(next[10]);
    setDrafts(next);
    setCustomDraft(sourceBase === customBase ? rawSource : formatIntegerInBase(n, customBase));
    setError(null);
  };

  const handleEditBase = (base: number, raw: string) => {
    setActiveBase(base);
    if (base === customBase && ![2, 8, 10, 16].includes(base)) {
      setCustomDraft(raw);
    } else {
      setDrafts((prev) => ({ ...prev, [base]: raw }));
    }

    if (!raw.trim()) {
      setError(null);
      return;
    }

    try {
      const parsed = parseIntegerInBase(raw, base);
      applyFromBigInt(parsed, base, raw);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid digit.');
    }
  };

  const handleCustomBaseChange = (nextBase: number) => {
    const clamped = Math.max(2, Math.min(36, nextBase || 2));
    setCustomBase(clamped);
    try {
      const current = parseIntegerInBase(decValue || '0', 10);
      setCustomDraft(formatIntegerInBase(current, clamped));
      setError(null);
    } catch {
      // Keep current draft if invalid
    }
  };

  const groupedBinary = useMemo(() => {
    const raw = drafts[2] || '';
    const clean = raw.replace(/^-/, '');
    if (!/^[01]+$/.test(clean)) return '';
    const padLen = Math.ceil(clean.length / 4) * 4;
    const padded = clean.padStart(padLen, '0');
    const groups = padded.match(/.{1,4}/g)?.join(' ') ?? '';
    return `${raw.startsWith('-') ? '-' : ''}${groups} (${clean.length} bits)`;
  }, [drafts]);

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const standardBases: Array<{ base: number; label: string; prefix?: string }> = [
    { base: 10, label: 'Decimal (Base 10)' },
    { base: 2, label: 'Binary (Base 2)', prefix: '0b' },
    { base: 8, label: 'Octal (Base 8)', prefix: '0o' },
    { base: 16, label: 'Hexadecimal (Base 16)', prefix: '0x' },
  ];

  return (
    <Card className="max-w-3xl p-5 space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Number Base Converter</h2>
        <p className="text-xs text-muted-foreground">
          Arbitrary-precision signed integer conversion across Binary, Octal, Decimal, Hex & custom bases (2–36).
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3">
        {standardBases.map((item) => {
          const val = drafts[item.base] ?? '';
          return (
            <div key={item.base} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`base-${item.base}`}
                  className={cn(
                    'font-medium',
                    activeBase === item.base ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {item.label}
                </label>
                {item.base === 2 && groupedBinary && (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {groupedBinary}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id={`base-${item.base}`}
                  value={val}
                  onChange={(e) => handleEditBase(item.base, e.target.value)}
                  className="font-mono text-sm"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(String(item.base), (item.prefix ?? '') + val)}
                  disabled={!val}
                >
                  {copiedKey === String(item.base) ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
          );
        })}

        {/* Custom Base (2..36) */}
        <div className="pt-2 border-t border-border/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="custom-base-input" className="font-medium text-muted-foreground">
              Custom Base (2–36)
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Base:</span>
              <Input
                type="number"
                aria-label="Custom radix base"
                min={2}
                max={36}
                value={customBase}
                onChange={(e) => handleCustomBaseChange(Number(e.target.value))}
                className="h-7 w-16 text-xs font-mono"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="custom-base-input"
              value={customDraft}
              onChange={(e) => {
                setCustomDraft(e.target.value);
                setActiveBase(customBase);
                if (!e.target.value.trim()) {
                  setError(null);
                  return;
                }
                try {
                  const parsed = parseIntegerInBase(e.target.value, customBase);
                  applyFromBigInt(parsed, customBase, e.target.value);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Invalid digit.');
                }
              }}
              className="font-mono text-sm"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText('custom', customDraft)}
              disabled={!customDraft}
            >
              {copiedKey === 'custom' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
