import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  Binary,
  Braces,
  Calculator,
  Check,
  Code2,
  Copy,
  Delete,
  Download,
  FileText,
  Globe,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Regex,
  Ruler,
  Search,
  Trash2,
} from 'lucide-react';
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
  UNIT_CATEGORIES,
  type CodeTokenKind,
  type UnitCategory,
} from '@/lib/miniTools';
import {
  buildSolarTerminator,
  getAllTimezones,
  getZoneMapPoint,
} from '@/lib/worldClock';
import { WORLD_COUNTRY_PATHS } from '@/lib/worldMapPaths';
import { NumberBaseTool, TextEncoderTool } from '@/components/tools/ExtraMiniTools';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

type MiniToolTab =
  | 'calculator'
  | 'clock'
  | 'qr'
  | 'password'
  | 'units'
  | 'base'
  | 'markdown'
  | 'json'
  | 'xml'
  | 'regex'
  | 'encoder';

const TOOL_TABS: Array<{ id: MiniToolTab; label: string; icon: typeof Calculator }> = [
  { id: 'calculator', label: 'Calculator', icon: Calculator },
  { id: 'clock', label: 'World Clock', icon: Globe },
  { id: 'qr', label: 'QR Code', icon: QrCode },
  { id: 'password', label: 'Password', icon: KeyRound },
  { id: 'units', label: 'Units', icon: Ruler },
  { id: 'base', label: 'Number Base', icon: Binary },
  { id: 'markdown', label: 'Markdown', icon: FileText },
  { id: 'json', label: 'JSON', icon: Braces },
  { id: 'xml', label: 'XML', icon: Code2 },
  { id: 'regex', label: 'Regex', icon: Regex },
  { id: 'encoder', label: 'Encoder / Crypto', icon: Lock },
];

const CLOCKS_STORAGE_KEY = 'prodwok-world-clocks';

export function MiniToolsView() {
  const [activeTab, setActiveTab] = useState<MiniToolTab>('calculator');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Mini Tools</h1>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1">
          {TOOL_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'calculator' && <CalculatorTool />}
      {activeTab === 'clock' && <WorldClockTool />}
      {activeTab === 'qr' && <QrCodeTool />}
      {activeTab === 'password' && <PasswordTool />}
      {activeTab === 'units' && <UnitConverterTool />}
      {activeTab === 'base' && <NumberBaseTool />}
      {activeTab === 'markdown' && <MarkdownPreviewTool />}
      {activeTab === 'json' && <CodeBeautifierTool key="json" mode="json" />}
      {activeTab === 'xml' && <CodeBeautifierTool key="xml" mode="xml" />}
      {activeTab === 'regex' && <RegexTesterTool />}
      {activeTab === 'encoder' && <TextEncoderTool />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Calculator                                                              */
/* -------------------------------------------------------------------------- */
function CalculatorTool() {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState<Array<{ expr: string; result: string }>>([]);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const exprRef = useRef(expr);
  exprRef.current = expr;

  const livePreview = useMemo(() => evaluateExpression(expr), [expr]);

  const appendToken = useCallback((token: string) => {
    setExpr((prev) => `${prev}${token}`);
  }, []);

  const handleEquals = useCallback(() => {
    const current = exprRef.current;
    const val = evaluateExpression(current);
    if (val === null) return;
    const resStr = String(val);
    if (current.trim() !== resStr) {
      setHistory((prev) => [{ expr: current, result: resStr }, ...prev].slice(0, 12));
    }
    setExpr(resStr);
  }, []);

  // Direct Numpad & keyboard support even when expression input is not focused
  useEffect(() => {
    const numpadMap: Record<string, string> = {
      Numpad0: '0',
      Numpad1: '1',
      Numpad2: '2',
      Numpad3: '3',
      Numpad4: '4',
      Numpad5: '5',
      Numpad6: '6',
      Numpad7: '7',
      Numpad8: '8',
      Numpad9: '9',
      NumpadDecimal: '.',
      NumpadAdd: '+',
      NumpadSubtract: '-',
      NumpadMultiply: '×',
      NumpadDivide: '÷',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target === inputRef.current) return; // Handled directly by <input>
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'NumpadEnter' || e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        setExpr((prev) => prev.slice(0, -1));
        return;
      }
      if (e.key === 'Escape' || e.key === 'Delete') {
        e.preventDefault();
        setExpr('');
        return;
      }

      const mappedNumpad = numpadMap[e.code];
      if (mappedNumpad) {
        e.preventDefault();
        appendToken(mappedNumpad);
        return;
      }

      if (/^[0-9.%()+\-*/]$/.test(e.key)) {
        e.preventDefault();
        const tok = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
        appendToken(tok);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendToken, handleEquals]);

  const handleCopy = () => {
    const text = livePreview !== null ? String(livePreview) : expr;
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const buttons: Array<{ label: string; value?: string; kind?: 'op' | 'eq' | 'clear' | 'back' }> = [
    { label: 'C', kind: 'clear' },
    { label: '(', value: '(' },
    { label: ')', value: ')' },
    { label: '÷', value: '÷', kind: 'op' },
    { label: '7', value: '7' },
    { label: '8', value: '8' },
    { label: '9', value: '9' },
    { label: '×', value: '×', kind: 'op' },
    { label: '4', value: '4' },
    { label: '5', value: '5' },
    { label: '6', value: '6' },
    { label: '-', value: '-', kind: 'op' },
    { label: '1', value: '1' },
    { label: '2', value: '2' },
    { label: '3', value: '3' },
    { label: '+', value: '+', kind: 'op' },
    { label: '0', value: '0' },
    { label: '.', value: '.' },
    { label: '%', value: '%' },
    { label: '=', kind: 'eq' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <Card className="lg:col-span-7 p-5 space-y-4">
        <div className="rounded-2xl border border-border bg-secondary/35 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Expression
            </span>
            <div className="flex items-center gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Backspace"
                onClick={() => setExpr((p) => p.slice(0, -1))}
              >
                <Delete className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={handleCopy}
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </Button>
            </div>
          </div>

          <input
            ref={inputRef}
            aria-label="Calculator expression"
            value={expr}
            onChange={(e) =>
              setExpr(e.target.value.replace(/\*/g, '×').replace(/\//g, '÷'))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.code === 'NumpadEnter' || e.key === '=') {
                e.preventDefault();
                handleEquals();
              } else if (e.key === 'Escape') {
                setExpr('');
              }
            }}
            placeholder="0"
            className="w-full bg-transparent text-right text-2xl sm:text-3xl font-semibold tabular-nums outline-none"
          />

          <div className="text-right text-sm text-muted-foreground tabular-nums min-h-[20px]">
            {livePreview !== null && expr.trim() !== String(livePreview) ? `= ${livePreview}` : ''}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {buttons.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => {
                if (b.kind === 'clear') setExpr('');
                else if (b.kind === 'eq') handleEquals();
                else if (b.value) appendToken(b.value);
              }}
              className={cn(
                'h-12 rounded-xl text-base font-medium transition-colors active:scale-[0.98]',
                b.kind === 'eq'
                  ? 'bg-primary text-primary-foreground hover:opacity-95 shadow-sm'
                  : b.kind === 'op'
                    ? 'bg-primary/12 text-primary hover:bg-primary/20'
                    : b.kind === 'clear'
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20'
                      : 'bg-secondary/60 hover:bg-secondary text-foreground',
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="lg:col-span-5 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">History</h2>
          {history.length > 0 && (
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setHistory([])}>
              Clear
            </Button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-muted-foreground py-8 text-center">
            Press <kbd className="rounded bg-secondary px-1.5 py-0.5">=</kbd> or <kbd className="rounded bg-secondary px-1.5 py-0.5">Enter</kbd> to save calculations here.
          </p>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
            {history.map((item, idx) => (
              <button
                key={`${item.expr}-${idx}`}
                type="button"
                onClick={() => setExpr(item.result)}
                className="w-full px-3 py-2 text-left hover:bg-accent/40 flex items-center justify-between gap-2 text-xs transition-colors"
              >
                <span className="text-muted-foreground truncate">{item.expr}</span>
                <span className="font-semibold tabular-nums shrink-0">= {item.result}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. World Clock                                                             */
/* -------------------------------------------------------------------------- */
const CLOCK_MODE_STORAGE_KEY = 'prodwok-world-clock-mode-v1';

function AnalogueClockFace({
  hour,
  minute,
  second,
  isDaytime,
  sizeClassName = 'h-14 w-14',
}: {
  hour: number;
  minute: number;
  second: number;
  isDaytime: boolean;
  sizeClassName?: string;
}) {
  const secondAngle = second * 6;
  const minuteAngle = minute * 6 + second * 0.1;
  const hourAngle = (hour % 12) * 30 + minute * 0.5;

  return (
    <svg
      viewBox="0 0 100 100"
      aria-label="Analogue clock face"
      className={cn('shrink-0 select-none drop-shadow-sm', sizeClassName)}
    >
      <circle
        cx={50}
        cy={50}
        r={46}
        fill={isDaytime ? '#f8fafc' : '#0f172a'}
        stroke={isDaytime ? '#cbd5e1' : '#334155'}
        strokeWidth={2.2}
      />

      {Array.from({ length: 12 }, (_, idx) => {
        const angle = idx * 30;
        const isMajor = idx % 3 === 0;
        return (
          <line
            key={idx}
            x1={50}
            y1={isMajor ? 9.5 : 10.5}
            x2={50}
            y2={isMajor ? 16 : 14}
            stroke={isDaytime ? '#475569' : '#94a3b8'}
            strokeWidth={isMajor ? 2 : 1.1}
            strokeLinecap="round"
            transform={`rotate(${angle} 50 50)`}
          />
        );
      })}

      {/* Hour hand */}
      <line
        x1={50}
        y1={55}
        x2={50}
        y2={27}
        stroke={isDaytime ? '#0f172a' : '#f8fafc'}
        strokeWidth={3.2}
        strokeLinecap="round"
        transform={`rotate(${hourAngle} 50 50)`}
      />
      {/* Minute hand */}
      <line
        x1={50}
        y1={56}
        x2={50}
        y2={17}
        stroke={isDaytime ? '#1e293b' : '#e2e8f0'}
        strokeWidth={2.1}
        strokeLinecap="round"
        transform={`rotate(${minuteAngle} 50 50)`}
      />
      {/* Second hand */}
      <line
        x1={50}
        y1={59}
        x2={50}
        y2={14}
        stroke={isDaytime ? '#ea580c' : '#fbbf24'}
        strokeWidth={1.15}
        strokeLinecap="round"
        transform={`rotate(${secondAngle} 50 50)`}
      />
      <circle cx={50} cy={50} r={2.8} fill={isDaytime ? '#ea580c' : '#fbbf24'} />
    </svg>
  );
}

function WorldClockTool() {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [zones, setZones] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CLOCKS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return Array.from(new Set([localZone, 'America/New_York', 'Europe/London', 'Asia/Tokyo']));
  });
  const [clockMode, setClockMode] = useState<'digital' | 'analog'>(() => {
    try {
      const saved = localStorage.getItem(CLOCK_MODE_STORAGE_KEY);
      if (saved === 'analog' || saved === 'digital') return saved;
    } catch {
      // Ignore
    }
    return 'digital';
  });
  const [tzFilter, setTzFilter] = useState('');
  const [selectedAddZone, setSelectedAddZone] = useState('Asia/Dubai');
  const [now, setNow] = useState(() => new Date());
  const [customMinuteOffset, setCustomMinuteOffset] = useState<number | null>(null);
  const mapDragRef = useRef<{
    startX: number;
    startMinutes: number;
    width: number;
  } | null>(null);
  const mapSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CLOCKS_STORAGE_KEY, JSON.stringify(zones));
    } catch {
      // Ignore
    }
  }, [zones]);

  useEffect(() => {
    try {
      localStorage.setItem(CLOCK_MODE_STORAGE_KEY, clockMode);
    } catch {
      // Ignore
    }
  }, [clockMode]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const allTimezones = useMemo(() => getAllTimezones(now), [now.getUTCDate()]);

  const availableToAdd = useMemo(() => {
    const q = tzFilter.trim().toLowerCase();
    return allTimezones.filter(
      (z) => !q || z.zone.toLowerCase().includes(q) || z.label.toLowerCase().includes(q),
    );
  }, [allTimezones, tzFilter]);

  const effectiveAddZone =
    availableToAdd.some((z) => z.zone === selectedAddZone && !zones.includes(z.zone))
      ? selectedAddZone
      : (availableToAdd.find((z) => !zones.includes(z.zone))?.zone ?? availableToAdd[0]?.zone ?? '');
  const isAddAlreadyPinned = Boolean(effectiveAddZone && zones.includes(effectiveAddZone));

  const localTotalMinutes = now.getHours() * 60 + now.getMinutes();

  const displayDate = useMemo(() => {
    if (customMinuteOffset === null) return now;
    const base = new Date(now);
    base.setHours(0, 0, 0, 0);
    return new Date(base.getTime() + customMinuteOffset * 60_000);
  }, [now, customMinuteOffset]);

  // Drag horizontally on world map to scrub time across all clocks
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = mapDragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      // Full map width = 24h (1440 mins); dragging right moves time forward
      const deltaMinutes = Math.round((dx / Math.max(200, drag.width)) * 1440);
      const wrapped = (((drag.startMinutes + deltaMinutes) % 1440) + 1440) % 1440;
      setCustomMinuteOffset(wrapped);
    };
    const onUp = () => {
      mapDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const { nightPath, sunX } = useMemo(() => buildSolarTerminator(displayDate), [displayDate]);

  return (
    <div className="space-y-4">
      {/* Slim Unified Top Controls Bar */}
      <Card className="p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={tzFilter}
              onChange={(e) => setTzFilter(e.target.value)}
              placeholder="Filter timezones…"
              aria-label="Filter timezones"
              className="pl-8 h-8 w-40 sm:w-44 text-xs"
            />
          </div>

          <select
            aria-label="Select timezone to add"
            value={effectiveAddZone}
            onChange={(e) => setSelectedAddZone(e.target.value)}
            className="h-8 w-52 sm:w-64 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
          >
            {availableToAdd.length === 0 ? (
              <option value="">No matching timezones</option>
            ) : (
              availableToAdd.map((z) => {
                const isAdded = zones.includes(z.zone);
                return (
                  <option
                    key={z.zone}
                    value={z.zone}
                    disabled={isAdded}
                    className={isAdded ? 'text-muted-foreground/50' : undefined}
                  >
                    {z.label}
                  </option>
                );
              })
            )}
          </select>

          <Button
            size="sm"
            className="h-8"
            disabled={!effectiveAddZone || isAddAlreadyPinned}
            onClick={() => {
              if (effectiveAddZone && !zones.includes(effectiveAddZone)) {
                setZones((prev) => [...prev, effectiveAddZone]);
              }
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {customMinuteOffset === null ? 'Live Time' : 'Scrubbed'}
            </span>
            <input
              type="range"
              aria-label="Scrub local time across timezones"
              min={0}
              max={1425}
              step={15}
              value={customMinuteOffset ?? Math.floor(localTotalMinutes / 15) * 15}
              onChange={(e) => setCustomMinuteOffset(Number(e.target.value))}
              className="w-28 sm:w-32 accent-primary"
            />
            {customMinuteOffset !== null && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                onClick={() => setCustomMinuteOffset(null)}
              >
                Reset
              </Button>
            )}
          </div>

          <div
            role="group"
            aria-label="Clock display mode"
            className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={clockMode === 'digital'}
              onClick={() => setClockMode('digital')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium transition-colors',
                clockMode === 'digital'
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Digital
            </button>
            <button
              type="button"
              aria-pressed={clockMode === 'analog'}
              onClick={() => setClockMode('analog')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium transition-colors',
                clockMode === 'analog'
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Analogue
            </button>
          </div>
        </div>
      </Card>

      {/* Main Content: Map on Left, Clocks List on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Interactive Draggable World Map */}
        <Card className="lg:col-span-7 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" />
              <span className="font-semibold">World Map</span>
              <span className="text-muted-foreground hidden sm:inline">
                · Drag horizontally to scrub time
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Solar Noon
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-slate-700 dark:bg-slate-900" /> Night
              </span>
            </div>
          </div>

          <div className="w-full rounded-xl border border-border overflow-hidden bg-gradient-to-b from-sky-100/90 via-sky-50/90 to-blue-100/80 dark:from-[#071529] dark:via-[#0a1c36] dark:to-[#0d2444] select-none shadow-inner">
            <svg
              ref={mapSvgRef}
              viewBox="0 12 720 284"
              preserveAspectRatio="xMidYMid meet"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect();
                mapDragRef.current = {
                  startX: e.clientX,
                  startMinutes: customMinuteOffset ?? localTotalMinutes,
                  width: rect.width,
                };
              }}
              className="w-full h-auto block cursor-grab active:cursor-grabbing touch-none"
            >
              {/* Latitude / Longitude Graticule */}
              {[60, 120, 180, 240].map((yPos) => (
                <line
                  key={`lat-${yPos}`}
                  x1={0}
                  y1={yPos}
                  x2={720}
                  y2={yPos}
                  stroke="currentColor"
                  strokeOpacity={yPos === 180 ? 0.16 : 0.06}
                  strokeDasharray={yPos === 180 ? undefined : '3 4'}
                  strokeWidth={0.8}
                />
              ))}
              {[60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660].map((xPos) => (
                <line
                  key={`lon-${xPos}`}
                  x1={xPos}
                  y1={12}
                  x2={xPos}
                  y2={296}
                  stroke="currentColor"
                  strokeOpacity={xPos === 360 ? 0.16 : 0.06}
                  strokeDasharray={xPos === 360 ? undefined : '3 4'}
                  strokeWidth={0.8}
                />
              ))}

              {/* Real Natural Earth Country Outlines */}
              <g className="fill-[#f1f5f9] dark:fill-[#1e334d] stroke-slate-400/60 dark:stroke-sky-200/20">
                {WORLD_COUNTRY_PATHS.map((country) => (
                  <path
                    key={country.id}
                    d={country.d}
                    strokeWidth={0.55}
                    strokeLinejoin="round"
                    className="transition-colors hover:fill-emerald-200/70 dark:hover:fill-sky-700/60"
                  >
                    <title>{country.name}</title>
                  </path>
                ))}
              </g>

              {/* Night Shadow Terminator */}
              <path d={nightPath} fill="rgba(10, 20, 44, 0.34)" pointerEvents="none" />

              {/* Solar Noon Meridian & Sun Marker */}
              <line
                x1={sunX}
                y1={12}
                x2={sunX}
                y2={296}
                stroke="#f59e0b"
                strokeOpacity={0.5}
                strokeWidth={1.3}
                strokeDasharray="4 4"
                pointerEvents="none"
              />
              <circle cx={sunX} cy={26} r={11} fill="#fbbf24" fillOpacity={0.2} pointerEvents="none" />
              <circle cx={sunX} cy={26} r={5} fill="#fbbf24" stroke="#ffffff" strokeWidth={1.4} pointerEvents="none" />

              {/* Pinned City Markers */}
              {zones.map((zone) => {
                const pt = getZoneMapPoint(zone, displayDate);
                const clampedY = Math.max(24, Math.min(284, pt.y));
                const city = zone.split('/').pop()?.replace(/_/g, ' ') ?? zone;
                const shortTime = new Intl.DateTimeFormat(undefined, {
                  timeZone: zone,
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                }).format(displayDate);
                const labelText = `${city} · ${shortTime}`;
                const pillWidth = Math.max(72, labelText.length * 5.3 + 14);
                const flipLeft = pt.x + pillWidth + 12 > 714;
                const pillX = flipLeft ? -(pillWidth + 7) : 7;
                const isLocal = zone === localZone;

                return (
                  <g key={`pin-${zone}`} transform={`translate(${pt.x}, ${clampedY})`} pointerEvents="none">
                    <circle
                      r={isLocal ? 9 : 7}
                      className={isLocal ? 'fill-primary/25' : 'fill-emerald-500/20'}
                    />
                    <circle
                      r={isLocal ? 4.8 : 3.8}
                      className={isLocal ? 'fill-primary' : 'fill-emerald-500'}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <rect
                      x={pillX}
                      y={-9.5}
                      width={pillWidth}
                      height={17}
                      rx={4.5}
                      className="fill-white/95 dark:fill-slate-900/95 stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth={0.75}
                    />
                    <text
                      x={pillX + 6}
                      y={-1}
                      dominantBaseline="central"
                      fontSize={9}
                      fontWeight={600}
                      className="fill-slate-800 dark:fill-slate-100"
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </Card>

        {/* Pinned World Clocks */}
        <div className="lg:col-span-5 space-y-2.5">
          {zones.map((zone) => {
            const cityName = zone.split('/').pop()?.replace(/_/g, ' ') ?? zone;
            const timeStr = new Intl.DateTimeFormat(undefined, {
              timeZone: zone,
              hour: '2-digit',
              minute: '2-digit',
              second: customMinuteOffset === null ? '2-digit' : undefined,
              hour12: true,
            }).format(displayDate);
            const dateStr = new Intl.DateTimeFormat(undefined, {
              timeZone: zone,
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            }).format(displayDate);
            const tzName = (
              new Intl.DateTimeFormat(undefined, {
                timeZone: zone,
                timeZoneName: 'shortOffset',
              })
                .formatToParts(displayDate)
                .find((p) => p.type === 'timeZoneName')?.value ?? ''
            ).replace(/^GMT/, 'UTC');
            const dialParts = new Intl.DateTimeFormat('en-US', {
              timeZone: zone,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            }).formatToParts(displayDate);
            const dialNum = (type: string) =>
              Number(dialParts.find((p) => p.type === type)?.value ?? 0);
            const hour24 = dialNum('hour') % 24;
            const minute = dialNum('minute');
            const second = customMinuteOffset === null ? dialNum('second') : 0;
            const isDaytime = hour24 >= 6 && hour24 < 19;

            return (
              <Card
                key={zone}
                className="px-4 py-3 flex items-center justify-between gap-3 group"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-semibold truncate">{cityName}</h3>
                    {zone === localZone && (
                      <Badge variant="secondary" className="text-[10px] shrink-0">
                        Local
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {zone} · {tzName}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {dateStr} · {isDaytime ? '☀️ Daytime' : '🌙 Night'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {clockMode === 'analog' ? (
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                        {timeStr}
                      </span>
                      <AnalogueClockFace
                        hour={hour24}
                        minute={minute}
                        second={second}
                        isDaytime={isDaytime}
                      />
                    </div>
                  ) : (
                    <span className="text-lg sm:text-xl font-semibold tabular-nums tracking-tight">
                      {timeStr}
                    </span>
                  )}

                  {zones.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${cityName}`}
                      onClick={() => setZones((prev) => prev.filter((z) => z !== zone))}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. QR Code Generator                                                       */
/* -------------------------------------------------------------------------- */
function QrCodeTool() {
  const [text, setText] = useState('https://github.com');
  const [fgColor, setFgColor] = useState('#111827');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [size, setSize] = useState(256);
  const [level, setLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [dataUrl, setDataUrl] = useState<string>('');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const content = text.trim();
    if (!content) {
      setDataUrl('');
      setSvgMarkup('');
      setError(null);
      return;
    }

    let cancelled = false;
    void Promise.all([
      QRCode.toDataURL(content, {
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark: fgColor, light: bgColor },
      }),
      QRCode.toString(content, {
        type: 'svg',
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark: fgColor, light: bgColor },
      }),
    ])
      .then(([pngUrl, svg]) => {
        if (!cancelled) {
          setDataUrl(pngUrl);
          setSvgMarkup(svg);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not encode this content into a QR code.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [text, fgColor, bgColor, size, level]);

  const downloadFile = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.click();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <Card className="lg:col-span-7 p-5 space-y-4">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            URL, Text, Email, or Wi-Fi String
          </span>
          <Textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste a URL or type text to generate a QR code…"
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setText('WIFI:T:WPA;S:MyNetwork;P:MyPassword;;')}
            >
              Wi-Fi Template
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setText('mailto:hello@example.com')}
            >
              Email Template
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Foreground</span>
            <input
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-card p-1 cursor-pointer"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Background</span>
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-card p-1 cursor-pointer"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Size (px)</span>
            <select
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-input bg-card px-2 text-xs"
            >
              <option value={200}>200 × 200</option>
              <option value={256}>256 × 256</option>
              <option value={320}>320 × 320</option>
              <option value={400}>400 × 400</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Error Correction</span>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="w-full h-9 rounded-lg border border-input bg-card px-2 text-xs"
            >
              <option value="L">Low (7%)</option>
              <option value="M">Medium (15%)</option>
              <option value="Q">Quartile (25%)</option>
              <option value="H">High (30%)</option>
            </select>
          </label>
        </div>
      </Card>

      <Card className="lg:col-span-5 p-5 flex flex-col items-center justify-center gap-4">
        {error ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : dataUrl ? (
          <>
            <div className="rounded-2xl border border-border bg-white p-3 shadow-sm">
              <img src={dataUrl} alt="Generated QR code" className="h-52 w-52 object-contain" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => downloadFile(dataUrl, 'prodwok-qr.png')}>
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!svgMarkup}
                onClick={() => {
                  const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
                  const url = URL.createObjectURL(blob);
                  downloadFile(url, 'prodwok-qr.svg');
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>SVG</span>
              </Button>
            </div>
          </>
        ) : (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Enter text or a URL to preview the QR code.
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Password Generator                                                      */
/* -------------------------------------------------------------------------- */
function PasswordTool() {
  const [length, setLength] = useState(16);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);

  const [password, setPassword] = useState(() =>
    generatePassword({
      length: 16,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: false,
    }),
  );
  const [copied, setCopied] = useState(false);

  const regenerate = (override?: Partial<{
    length: number;
    uppercase: boolean;
    lowercase: boolean;
    numbers: boolean;
    symbols: boolean;
    excludeAmbiguous: boolean;
  }>) => {
    const next = generatePassword({
      length: override?.length ?? length,
      uppercase: override?.uppercase ?? uppercase,
      lowercase: override?.lowercase ?? lowercase,
      numbers: override?.numbers ?? numbers,
      symbols: override?.symbols ?? symbols,
      excludeAmbiguous: override?.excludeAmbiguous ?? excludeAmbiguous,
    });
    setPassword(next);
  };

  const strength = estimatePasswordStrength(password);

  return (
    <Card className="p-5 max-w-2xl space-y-5">
      <div className="rounded-2xl border border-border bg-secondary/35 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <code className="font-mono text-base sm:text-lg font-semibold break-all select-all">
            {password}
          </code>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="icon-sm" variant="outline" aria-label="Regenerate password" onClick={() => regenerate()}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(password);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className={cn('font-semibold', strength.color)}>{strength.label}</span>
            <span className="text-muted-foreground tabular-nums">~{strength.entropyBits} bits entropy</span>
          </div>
          <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${strength.pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <label className="block space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Password Length</span>
            <span className="tabular-nums font-semibold">{length} characters</span>
          </div>
          <input
            type="range"
            min={8}
            max={64}
            value={length}
            onChange={(e) => {
              const nextLen = Number(e.target.value);
              setLength(nextLen);
              regenerate({ length: nextLen });
            }}
            className="w-full accent-primary"
          />
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          {(
            [
              ['Uppercase (A-Z)', uppercase, (v: boolean) => { setUppercase(v); regenerate({ uppercase: v }); }],
              ['Lowercase (a-z)', lowercase, (v: boolean) => { setLowercase(v); regenerate({ lowercase: v }); }],
              ['Numbers (0-9)', numbers, (v: boolean) => { setNumbers(v); regenerate({ numbers: v }); }],
              ['Symbols (!@#$)', symbols, (v: boolean) => { setSymbols(v); regenerate({ symbols: v }); }],
              ['No ambiguous (O/0, l/1)', excludeAmbiguous, (v: boolean) => { setExcludeAmbiguous(v); regenerate({ excludeAmbiguous: v }); }],
            ] as const
          ).map(([label, checked, onChange]) => (
            <label
              key={label}
              className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 cursor-pointer hover:bg-accent/40 select-none"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="rounded border-border"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Unit Converter                                                          */
/* -------------------------------------------------------------------------- */
function UnitConverterTool() {
  const [category, setCategory] = useState<UnitCategory>('length');
  const [valueInput, setValueInput] = useState('1');
  const [fromUnit, setFromUnit] = useState('km');
  const [toUnit, setToUnit] = useState('mi');
  const [copied, setCopied] = useState(false);

  const units = UNIT_CATEGORIES[category].units;
  const numericVal = Number(valueInput);
  const converted = Number.isFinite(numericVal)
    ? convertUnit(numericVal, fromUnit, toUnit, category)
    : 0;

  const handleCategoryChange = (nextCat: UnitCategory) => {
    setCategory(nextCat);
    const list = UNIT_CATEGORIES[nextCat].units;
    setFromUnit(list[0].id);
    setToUnit(list[1]?.id ?? list[0].id);
  };

  const handleSwap = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(UNIT_CATEGORIES) as UnitCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
              category === cat
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary/80 text-muted-foreground hover:text-foreground',
            )}
          >
            {UNIT_CATEGORIES[cat].label}
          </button>
        ))}
      </div>

      <Card className="p-5 space-y-4 max-w-3xl">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">From</span>
            <div className="flex gap-2">
              <Input
                type="number"
                step="any"
                aria-label="Unit input value"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                className="flex-1 tabular-nums"
              />
              <select
                aria-label="From unit"
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.short})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Swap units"
            onClick={handleSwap}
            className="mx-auto"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">To</span>
            <div className="flex gap-2">
              <div className="flex-1 h-9 rounded-lg border border-input bg-secondary/40 px-3 flex items-center justify-between text-sm font-semibold tabular-nums">
                <span className="truncate">{converted}</span>
                <button
                  type="button"
                  aria-label="Copy converted value"
                  onClick={() => {
                    void navigator.clipboard?.writeText(String(converted));
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1400);
                  }}
                  className="text-muted-foreground hover:text-foreground ml-2"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <select
                aria-label="To unit"
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.short})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* All equivalents glance */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border/70">
          {units.map((u) => {
            const val = Number.isFinite(numericVal)
              ? convertUnit(numericVal, fromUnit, u.id, category)
              : 0;
            return (
              <div key={u.id} className="rounded-xl bg-secondary/35 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{u.label}</p>
                <p className="text-sm font-semibold tabular-nums truncate">
                  {val} <span className="text-xs font-normal text-muted-foreground">{u.short}</span>
                </p>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Markdown Previewer                                                      */
/* -------------------------------------------------------------------------- */
const SAMPLE_MARKDOWN = `# Project Brief

Write clean **bold**, *italic*, ~~strikethrough~~, or \`inline code\`.

> Focus is about saying no to good ideas so you can say yes to great ones.

## Action Items
- Draft specifications
- Review pull requests
- Ship v1 release

\`\`\`ts
const greet = (name: string) => \`Hello, \${name}!\`;
\`\`\``;

function MarkdownPreviewTool() {
  const [markdown, setMarkdown] = useState(SAMPLE_MARKDOWN);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const safeHtml = useMemo(() => renderMarkdownToSafeHtml(markdown), [markdown]);
  const wordCount = useMemo(
    () => (markdown.trim() ? markdown.trim().split(/\s+/).length : 0),
    [markdown],
  );

  const handleDownloadMd = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prodwok-markdown.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <Card className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{wordCount} words</span>
          <span>{markdown.length} chars</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setMarkdown(SAMPLE_MARKDOWN)}>
            Sample
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setMarkdown('')}>
            Clear
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              void navigator.clipboard?.writeText(safeHtml);
              setCopiedHtml(true);
              window.setTimeout(() => setCopiedHtml(false), 1500);
            }}
          >
            {copiedHtml ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedHtml ? 'Copied HTML' : 'Copy HTML'}</span>
          </Button>
          <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={handleDownloadMd}>
            <Download className="h-3.5 w-3.5" />
            <span>.md</span>
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2">
          <span className="text-xs font-medium text-muted-foreground">Markdown Source</span>
          <Textarea
            rows={18}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder="Write Markdown here…"
            className="font-mono text-xs leading-relaxed resize-y"
          />
        </Card>

        <Card className="p-4 space-y-2 overflow-auto max-h-[520px]">
          <span className="text-xs font-medium text-muted-foreground block border-b border-border pb-2">
            Live Preview
          </span>
          {markdown.trim() ? (
            <div
              className="prose-sm text-foreground"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          ) : (
            <p className="text-xs text-muted-foreground py-12 text-center">
              Start typing Markdown on the left to preview rendered output.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7 & 8. Shared JSON / XML Beautifier                                        */
/* -------------------------------------------------------------------------- */
const SAMPLE_JSON = `{"app":"prodwok","version":2,"features":["tasks","pomodoro","whiteboard"],"meta":{"offline":true,"theme":"system"}}`;
const SAMPLE_XML = `<workspace name="prodwok"><tasks><task priority="high">Review roadmap</task><task priority="medium">Update docs</task></tasks><settings offline="true"/></workspace>`;

const CODE_TOKEN_CLASSES: Record<CodeTokenKind, string> = {
  key: 'text-sky-700 dark:text-sky-300 font-medium',
  string: 'text-emerald-700 dark:text-emerald-300',
  number: 'text-amber-700 dark:text-amber-300',
  boolean: 'text-purple-700 dark:text-purple-300 font-medium',
  null: 'text-rose-600 dark:text-rose-400 italic',
  tag: 'text-sky-700 dark:text-sky-300 font-medium',
  attrName: 'text-amber-700 dark:text-amber-300',
  attrValue: 'text-emerald-700 dark:text-emerald-300',
  comment: 'text-slate-400 dark:text-slate-500 italic',
  decl: 'text-purple-700 dark:text-purple-300',
  punct: 'text-slate-500 dark:text-slate-400',
  plain: 'text-foreground',
};

function CodeBeautifierTool({ mode }: { mode: 'json' | 'xml' }) {
  const [raw, setRaw] = useState(mode === 'json' ? SAMPLE_JSON : SAMPLE_XML);
  const [indent, setIndent] = useState<2 | 4>(2);
  const [minified, setMinified] = useState(false);
  const [sortKeys, setSortKeys] = useState(false);
  const [copied, setCopied] = useState(false);

  const formatted = useMemo(() => {
    if (mode === 'json') {
      return formatJsonText(raw, { indent, minify: minified, sortKeys });
    }
    return formatXmlText(raw, { indentSize: indent, minify: minified });
  }, [raw, mode, indent, minified, sortKeys]);

  const tokens = useMemo(() => {
    if (!formatted.output) return [];
    return mode === 'json' ? tokenizeJson(formatted.output) : tokenizeXml(formatted.output);
  }, [formatted.output, mode]);

  const handleCopy = () => {
    if (!formatted.output) return;
    void navigator.clipboard?.writeText(formatted.output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-3">
      <Card className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={!minified ? 'default' : 'outline'}
            className="h-7 px-2.5 text-xs"
            onClick={() => setMinified(false)}
          >
            Beautify
          </Button>
          <Button
            size="sm"
            variant={minified ? 'default' : 'outline'}
            className="h-7 px-2.5 text-xs"
            onClick={() => setMinified(true)}
          >
            Minify
          </Button>

          {!minified && (
            <select
              aria-label="Indentation size"
              value={indent}
              onChange={(e) => setIndent(Number(e.target.value) as 2 | 4)}
              className="h-7 rounded-lg border border-input bg-card px-2 text-xs"
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          )}

          {mode === 'json' && (
            <label className="inline-flex items-center gap-1.5 text-xs px-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sortKeys}
                onChange={(e) => setSortKeys(e.target.checked)}
                className="rounded border-border"
              />
              <span>Sort Keys</span>
            </label>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setRaw(mode === 'json' ? SAMPLE_JSON : SAMPLE_XML)}
          >
            Sample
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setRaw('')}
          >
            Clear
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!formatted.output}
            className="h-7 px-2.5 text-xs"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Output'}</span>
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Raw {mode.toUpperCase()} Input
            </span>
            {raw.trim() && (
              <Badge
                variant={formatted.error ? 'outline' : 'secondary'}
                className={cn(
                  'text-[10px]',
                  formatted.error && 'border-destructive/50 bg-destructive/10 text-destructive',
                )}
              >
                {formatted.error ? 'Invalid' : `Valid ${mode.toUpperCase()}`}
              </Badge>
            )}
          </div>
          <Textarea
            rows={17}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={`Paste raw ${mode.toUpperCase()} here…`}
            className="font-mono text-xs leading-relaxed resize-y"
          />
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {minified ? 'Minified' : 'Beautified'} Output
            </span>
            {!formatted.error && formatted.output && (
              <div className="flex items-center gap-2.5 text-[10px] text-muted-foreground">
                {mode === 'json' ? (
                  <>
                    <span className="text-sky-700 dark:text-sky-300 font-medium">Key</span>
                    <span className="text-emerald-700 dark:text-emerald-300">String</span>
                    <span className="text-amber-700 dark:text-amber-300">Number</span>
                    <span className="text-purple-700 dark:text-purple-300 font-medium">Bool</span>
                    <span className="text-rose-600 dark:text-rose-400 italic">Null</span>
                  </>
                ) : (
                  <>
                    <span className="text-sky-700 dark:text-sky-300 font-medium">Tag</span>
                    <span className="text-amber-700 dark:text-amber-300">Attr</span>
                    <span className="text-emerald-700 dark:text-emerald-300">Value</span>
                  </>
                )}
              </div>
            )}
          </div>
          {formatted.error ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive font-mono">
              {formatted.error}
            </div>
          ) : (
            <pre
              aria-label={`Color-coded ${mode.toUpperCase()} output`}
              className={cn(
                'min-h-[346px] max-h-[520px] overflow-auto rounded-lg border border-input bg-secondary/35 px-3 py-2 font-mono text-xs leading-relaxed select-text',
                minified ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
              )}
            >
              {formatted.output ? (
                tokens.map((tok, idx) => (
                  <span key={idx} className={CODE_TOKEN_CLASSES[tok.kind]}>
                    {tok.text}
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">
                  Formatted output will appear here…
                </span>
              )}
            </pre>
          )}
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. Regex Tester                                                            */
/* -------------------------------------------------------------------------- */
const REGEX_PRESETS = [
  { label: 'Email', pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}' },
  { label: 'URL', pattern: 'https?:\\/\\/[^\\s]+' },
  { label: 'Date (YYYY-MM-DD)', pattern: '(\\d{4})-(\\d{2})-(\\d{2})' },
  { label: 'Hex Color', pattern: '#[0-9a-fA-F]{3,6}\\b' },
];

function RegexTesterTool() {
  const [pattern, setPattern] = useState('(\\d{4})-(\\d{2})-(\\d{2})');
  const [flags, setFlags] = useState('g');
  const [testText, setTestText] = useState(
    'Project kickoff: 2026-12-08\nSprint review: 2026-12-15\nLaunch target: 2026-12-22',
  );

  const toggleFlag = (f: string) => {
    setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : `${prev}${f}`));
  };

  const result = useMemo(
    () => evaluateRegexMatches(pattern, flags, testText),
    [pattern, flags, testText],
  );

  const highlightedSegments = useMemo(() => {
    if (result.error || result.matches.length === 0) {
      return [{ text: testText, hit: false }];
    }
    const segs: Array<{ text: string; hit: boolean }> = [];
    let cursor = 0;
    for (const m of result.matches) {
      if (m.index > cursor) {
        segs.push({ text: testText.slice(cursor, m.index), hit: false });
      }
      if (m.length > 0) {
        segs.push({ text: testText.slice(m.index, m.index + m.length), hit: true });
        cursor = m.index + m.length;
      }
    }
    if (cursor < testText.length) {
      segs.push({ text: testText.slice(cursor), hit: false });
    }
    return segs;
  }, [result, testText]);

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[220px] flex items-center rounded-lg border border-input bg-background px-3 h-9 font-mono text-xs">
            <span className="text-muted-foreground mr-1">/</span>
            <input
              aria-label="Regular expression pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Enter regex pattern…"
              className="flex-1 bg-transparent outline-none"
            />
            <span className="text-muted-foreground ml-1">/{flags}</span>
          </div>

          <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-0.5">
            {(['g', 'i', 'm', 's'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => toggleFlag(f)}
                title={
                  f === 'g'
                    ? 'Global'
                    : f === 'i'
                      ? 'Case insensitive'
                      : f === 'm'
                        ? 'Multiline'
                        : 'Dot matches newline'
                }
                className={cn(
                  'h-7 w-7 rounded-md font-mono text-xs font-semibold transition-colors',
                  flags.includes(f)
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">Presets:</span>
          {REGEX_PRESETS.map((p) => (
            <Button
              key={p.label}
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => setPattern(p.pattern)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {result.error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive font-mono">
            {result.error}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Test String</span>
            <Textarea
              rows={7}
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              placeholder="Paste text to test against your pattern…"
              className="font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Highlighted Matches</span>
              <Badge variant="secondary" className="text-[10px]">
                {result.matches.length} match{result.matches.length === 1 ? '' : 'es'}
              </Badge>
            </div>
            <div className="rounded-xl border border-border bg-secondary/30 p-3 font-mono text-xs whitespace-pre-wrap break-words leading-relaxed min-h-[100px]">
              {highlightedSegments.map((seg, idx) =>
                seg.hit ? (
                  <mark
                    key={idx}
                    className="rounded bg-primary/25 text-foreground px-0.5 ring-1 ring-primary/40"
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={idx}>{seg.text}</span>
                ),
              )}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Match Details</h2>
            <Badge variant="outline" className="text-[10px]">
              {result.matches.length}
            </Badge>
          </div>

          {result.matches.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No matches found for this pattern.
            </p>
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-0.5">
              {result.matches.map((m, idx) => (
                <div
                  key={`${m.index}-${idx}`}
                  className="rounded-xl border border-border/80 bg-secondary/35 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-primary">Match #{idx + 1}</span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      index {m.index} · len {m.length}
                    </span>
                  </div>
                  <p className="font-mono break-all bg-card rounded px-2 py-1 border border-border/60">
                    {m.match || '(empty string)'}
                  </p>
                  {m.groups.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {m.groups.map((g, gIdx) => (
                        <Badge key={gIdx} variant="outline" className="text-[10px] font-mono">
                          ${gIdx + 1}: {g || '""'}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
