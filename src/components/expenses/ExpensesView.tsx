import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarPlus,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { downloadExpensesPdfReport } from '@/lib/expensePdfReport';
import type { ExpenseItem, ExpenseType } from '@/types/models';
import { cn, formatShortDate, toLocalDateKey } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Bills & Utilities',
  'Shopping',
  'Entertainment',
  'Health',
  'Education',
  'Travel',
  'Other',
];

const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Investments', 'Gift', 'Other'];
const CURRENCIES: Array<{ code: string; symbol: string }> = [
  { code: 'INR', symbol: '₹' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
];

export function computeMonthlyBudgetSummary(
  expenses: ExpenseItem[],
  monthPrefix: string, // YYYY-MM
  monthlyBudget: number,
) {
  const inMonth = expenses.filter((e) => e.date.startsWith(monthPrefix));
  let totalSpent = 0;
  let totalIncome = 0;
  const categoryTotals = new Map<string, number>();

  for (const item of inMonth) {
    if (item.type === 'income') {
      totalIncome += item.amount;
    } else {
      totalSpent += item.amount;
      categoryTotals.set(item.category, (categoryTotals.get(item.category) ?? 0) + item.amount);
    }
  }

  const incomeCategoryTotals = new Map<string, number>();
  const dailyMap = new Map<string, { income: number; expense: number }>();

  for (const item of inMonth) {
    const slot = dailyMap.get(item.date) ?? { income: 0, expense: 0 };
    if (item.type === 'income') {
      incomeCategoryTotals.set(
        item.category,
        (incomeCategoryTotals.get(item.category) ?? 0) + item.amount,
      );
      slot.income += item.amount;
    } else {
      slot.expense += item.amount;
    }
    dailyMap.set(item.date, slot);
  }

  const budget = Math.max(0, monthlyBudget);
  const remainingBudget = budget - totalSpent;
  const usedPercent = budget > 0 ? Math.round((totalSpent / budget) * 100) : 0;
  const categories = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      sharePercent: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const incomeCategories = Array.from(incomeCategoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      sharePercent: totalIncome > 0 ? Math.round((amount / totalIncome) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const [yr, mo] = monthPrefix.split('-').map(Number);
  const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 31;
  const dailyCashflow = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateKey = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
    const entry = dailyMap.get(dateKey) ?? { income: 0, expense: 0 };
    return {
      dayNum,
      date: dateKey,
      income: entry.income,
      expense: entry.expense,
    };
  });

  return {
    totalSpent,
    totalIncome,
    netBalance: totalIncome - totalSpent,
    remainingBudget,
    usedPercent,
    categories,
    incomeCategories,
    dailyCashflow,
  };
}

function formatMoney(amount: number, symbol: string): string {
  const abs = Math.abs(amount);
  const formatted = Number.isInteger(abs)
    ? abs.toLocaleString()
    : abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function ExpensesView() {
  const expenses = useAppStore((s) => s.expenses);
  const settings = useAppStore((s) => s.settings);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);

  const addExpense = useAppStore((s) => s.addExpense);
  const updateExpense = useAppStore((s) => s.updateExpense);
  const deleteExpense = useAppStore((s) => s.deleteExpense);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addTask = useAppStore((s) => s.addTask);
  const addPlan = useAppStore((s) => s.addPlan);
  const setRoute = useAppStore((s) => s.setRoute);

  const currency = settings.currencySymbol ?? '₹';
  const monthlyBudget = settings.monthlyBudget ?? 25000;
  const todayKey = toLocalDateKey();

  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Inline budget edit
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  // Quick-add transaction form
  const [txType, setTxType] = useState<ExpenseType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [txCustomCategory, setTxCustomCategory] = useState('');
  const [txDate, setTxDate] = useState(todayKey);
  const [txNotes, setTxNotes] = useState('');

  // List filters
  const [typeFilter, setTypeFilter] = useState<'all' | ExpenseType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Edit modal
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [editType, setEditType] = useState<ExpenseType>('expense');
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('Other');
  const [editCustomCategory, setEditCustomCategory] = useState('');
  const [editDate, setEditDate] = useState(todayKey);
  const [editNotes, setEditNotes] = useState('');

  // Right-click menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: ExpenseItem;
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const monthPrefix = `${cursorMonth.year}-${String(cursorMonth.month + 1).padStart(2, '0')}`;
  const monthLabel = new Date(cursorMonth.year, cursorMonth.month, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' },
  );

  const goMonth = (delta: number) => {
    setCursorMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const summary = useMemo(
    () => computeMonthlyBudgetSummary(expenses, monthPrefix, monthlyBudget),
    [expenses, monthPrefix, monthlyBudget],
  );

  const query = (search || globalSearchQuery).trim().toLowerCase();

  const monthTransactions = useMemo(() => {
    return expenses
      .filter((e) => {
        if (!e.date.startsWith(monthPrefix)) return false;
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
        if (query) {
          const hay = `${e.title} ${e.category} ${e.notes}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [expenses, monthPrefix, typeFilter, categoryFilter, query]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(txAmount);
    if (!txTitle.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    const resolvedCategory =
      txCategory === 'Other' ? txCustomCategory.trim() || 'Other' : txCategory;

    addExpense({
      title: txTitle,
      amount: numeric,
      type: txType,
      category: resolvedCategory,
      date: txDate || todayKey,
      notes: txNotes,
    });

    setTxTitle('');
    setTxAmount('');
    setTxCustomCategory('');
    setTxNotes('');
  };

  const openEdit = (item: ExpenseItem) => {
    const presets = item.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const isCustom = !presets.includes(item.category);
    setEditing(item);
    setEditType(item.type);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
    setEditCategory(isCustom ? 'Other' : item.category);
    setEditCustomCategory(isCustom ? item.category : '');
    setEditDate(item.date);
    setEditNotes(item.notes);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const numeric = Number(editAmount);
    if (!editTitle.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    const resolvedCategory =
      editCategory === 'Other' ? editCustomCategory.trim() || 'Other' : editCategory;

    updateExpense(editing.id, {
      title: editTitle.trim(),
      amount: numeric,
      type: editType,
      category: resolvedCategory,
      date: editDate || editing.date,
      notes: editNotes.trim(),
    });
    setEditing(null);
  };

  const [exportingPdf, setExportingPdf] = useState(false);

  const allMonthTransactions = useMemo(() => {
    return expenses
      .filter((e) => e.date.startsWith(monthPrefix))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [expenses, monthPrefix]);

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await downloadExpensesPdfReport({
        monthLabel,
        monthPrefix,
        monthlyBudget,
        currencySymbol: currency,
        summary,
        transactions: allMonthTransactions,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const allCategories = useMemo(() => {
    const set = new Set<string>([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]);
    for (const e of expenses) {
      if (e.category) set.add(e.category);
    }
    return Array.from(set);
  }, [expenses]);

  const availableFormCategories = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const availableEditCategories = editType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const maxDailyCashflow = useMemo(
    () =>
      Math.max(
        1,
        ...summary.dailyCashflow.map((d) => Math.max(d.income, d.expense)),
      ),
    [summary.dailyCashflow],
  );

  const totalCashflowVolume = Math.max(1, summary.totalIncome + summary.totalSpent);
  const incomingPct = Math.round((summary.totalIncome / totalCashflowVolume) * 100);
  const outgoingPct = Math.round((summary.totalSpent / totalCashflowVolume) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Expenses & Budget</h1>
          <p className="text-sm text-muted-foreground">
            Track spending, income, and your monthly budget in one local ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-card p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => goMonth(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const now = new Date();
                setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
              }}
              className="text-xs px-2.5"
            >
              {monthLabel}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => goMonth(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <select
            aria-label="Currency symbol"
            value={currency}
            onChange={(e) => updateSettings({ currencySymbol: e.target.value })}
            className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.symbol}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant="outline"
            disabled={exportingPdf}
            onClick={() => void handleExportPdf()}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingPdf ? 'Exporting…' : 'Export PDF'}</span>
          </Button>
        </div>
      </div>

      {/* Budget & Cashflow Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Monthly Budget</span>
            {!editingBudget ? (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(String(monthlyBudget));
                  setEditingBudget(true);
                }}
                className="text-primary hover:underline font-medium"
              >
                Edit ({formatMoney(monthlyBudget, currency)})
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Math.max(0, Number(budgetDraft) || 0);
                  updateSettings({ monthlyBudget: val });
                  setEditingBudget(false);
                }}
                className="flex items-center gap-1"
              >
                <Input
                  autoFocus
                  type="number"
                  min={0}
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="h-6 w-24 text-xs px-1.5"
                />
                <Button type="submit" size="sm" className="h-6 px-2 text-[11px]">
                  Save
                </Button>
              </form>
            )}
          </div>
          <p
            className={cn(
              'text-xl font-semibold tabular-nums',
              summary.remainingBudget < 0 ? 'text-destructive' : 'text-foreground',
            )}
          >
            {summary.remainingBudget >= 0
              ? `${formatMoney(summary.remainingBudget, currency)} left`
              : `${formatMoney(Math.abs(summary.remainingBudget), currency)} over`}
          </p>
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                summary.usedPercent > 100
                  ? 'bg-destructive'
                  : summary.usedPercent >= 80
                    ? 'bg-amber-500'
                    : 'bg-primary',
              )}
              style={{ width: `${Math.min(100, summary.usedPercent)}%` }}
            />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Spent ({monthLabel})</p>
            <p className="text-xl font-semibold tabular-nums mt-1">
              {formatMoney(summary.totalSpent, currency)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {summary.usedPercent}% of budget
            </p>
          </div>
          <ArrowUpRight className="h-5 w-5 text-rose-500" />
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Income ({monthLabel})</p>
            <p className="text-xl font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              {formatMoney(summary.totalIncome, currency)}
            </p>
          </div>
          <ArrowDownLeft className="h-5 w-5 text-emerald-500" />
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Net Cashflow</p>
            <p
              className={cn(
                'text-xl font-semibold tabular-nums mt-1',
                summary.netBalance >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-destructive',
              )}
            >
              {summary.netBalance >= 0 ? '+' : ''}
              {formatMoney(summary.netBalance, currency)}
            </p>
          </div>
          <Wallet className="h-5 w-5 text-primary" />
        </Card>
      </div>

      {/* Quick Add Transaction */}
      <Card className="p-4 no-print">
        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-secondary/40 p-0.5">
              {(['expense', 'income'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTxType(mode);
                    setTxCategory(
                      mode === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
                    );
                    setTxCustomCategory('');
                  }}
                  className={cn(
                    'rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors',
                    txType === mode
                      ? mode === 'expense'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'bg-emerald-600 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>

            <Input
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder={txType === 'expense' ? 'Merchant or item (e.g. Coffee, Rent)…' : 'Income source…'}
              aria-label="Transaction title"
              className="flex-1 min-w-[180px]"
              required
            />

            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder={`Amount (${currency})`}
              aria-label="Transaction amount"
              className="w-32"
              required
            />

            <select
              aria-label="Transaction category"
              value={txCategory}
              onChange={(e) => {
                setTxCategory(e.target.value);
                if (e.target.value !== 'Other') setTxCustomCategory('');
              }}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
            >
              {availableFormCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {txCategory === 'Other' && (
              <Input
                value={txCustomCategory}
                onChange={(e) => setTxCustomCategory(e.target.value)}
                placeholder="Write category…"
                aria-label="Custom transaction category"
                className="w-36"
              />
            )}

            <Input
              type="date"
              aria-label="Transaction date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="w-auto"
            />

            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </Button>
          </div>

          <Input
            value={txNotes}
            onChange={(e) => setTxNotes(e.target.value)}
            placeholder="Optional note…"
            className="h-8 text-xs"
          />
        </form>
      </Card>

      {/* Incoming vs Outgoing Visualizations (also exported to PDF) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 print-avoid-break">
        <Card className="xl:col-span-5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Incoming vs. Outgoing</h2>
            <span className="text-xs text-muted-foreground">{monthLabel}</span>
          </div>

          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Incoming ({incomingPct}%)
                </span>
                <span className="tabular-nums font-semibold">
                  {formatMoney(summary.totalIncome, currency)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${summary.totalIncome > 0 ? Math.max(4, incomingPct) : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-rose-600 dark:text-rose-400">
                  Outgoing ({outgoingPct}%)
                </span>
                <span className="tabular-nums font-semibold">
                  {formatMoney(summary.totalSpent, currency)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${summary.totalSpent > 0 ? Math.max(4, outgoingPct) : 0}%` }}
                />
              </div>
            </div>
          </div>

          {summary.totalIncome + summary.totalSpent > 0 && (
            <div className="pt-1">
              <div className="h-2 rounded-full overflow-hidden flex bg-secondary">
                <div className="bg-emerald-500 h-full" style={{ width: `${incomingPct}%` }} />
                <div className="bg-rose-500 h-full" style={{ width: `${outgoingPct}%` }} />
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                {summary.totalIncome > 0
                  ? `${Math.max(0, Math.round(((summary.totalIncome - summary.totalSpent) / summary.totalIncome) * 100))}% of monthly income retained`
                  : 'Add income entries to track savings ratio.'}
              </p>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-7 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Daily Cashflow ({monthLabel})</h2>
              <p className="text-[11px] text-muted-foreground">
                Incoming vs. outgoing amounts across every day of the month
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Incoming
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-rose-500" /> Outgoing
              </span>
            </div>
          </div>

          <div className="h-28 flex items-end gap-1 pt-2">
            {summary.dailyCashflow.map((day) => {
              const incPct =
                day.income > 0 ? Math.max(8, Math.round((day.income / maxDailyCashflow) * 100)) : 0;
              const expPct =
                day.expense > 0 ? Math.max(8, Math.round((day.expense / maxDailyCashflow) * 100)) : 0;
              return (
                <div
                  key={day.date}
                  title={`${day.date} · In: ${formatMoney(day.income, currency)} · Out: ${formatMoney(day.expense, currency)}`}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0"
                >
                  <div className="w-full h-20 flex items-end justify-center gap-[1px]">
                    {day.income > 0 && (
                      <div
                        className="flex-1 max-w-[6px] rounded-t-sm bg-emerald-500"
                        style={{ height: `${incPct}%` }}
                      />
                    )}
                    {day.expense > 0 && (
                      <div
                        className="flex-1 max-w-[6px] rounded-t-sm bg-rose-500"
                        style={{ height: `${expPct}%` }}
                      />
                    )}
                    {day.income === 0 && day.expense === 0 && (
                      <div className="w-full h-[2px] rounded bg-border/50" />
                    )}
                  </div>
                  <span className="text-[9px] text-muted-foreground tabular-nums leading-none">
                    {day.dayNum === 1 || day.dayNum % 5 === 0 ? day.dayNum : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Transactions List + Category Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['expense', 'Expenses'],
                  ['income', 'Income'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTypeFilter(id)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                    typeFilter === id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary/80 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search transactions…"
                  className="pl-8 h-8 w-44 text-xs"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
              >
                <option value="all">All Categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Card className="divide-y divide-border overflow-hidden">
            {monthTransactions.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No transactions recorded for {monthLabel}.
              </div>
            ) : (
              monthTransactions.map((item) => {
                const isIncome = item.type === 'income';
                return (
                  <div
                    key={item.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ x: e.clientX, y: e.clientY, item });
                    }}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-accent/40 transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={cn(
                          'h-9 w-9 rounded-xl flex items-center justify-center shrink-0',
                          isIncome
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
                        )}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="text-sm font-medium hover:text-primary truncate text-left"
                          >
                            {item.title}
                          </button>
                          <Badge variant="secondary" className="text-[10px]">
                            {item.category}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {formatShortDate(item.date)} ({item.date})
                          {item.notes ? ` · ${item.notes}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          'text-sm font-semibold tabular-nums',
                          isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
                        )}
                      >
                        {isIncome ? '+' : '-'}
                        {formatMoney(item.amount, currency)}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => openEdit(item)}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 h-7 w-7"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => deleteExpense(item.id)}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </Card>
        </div>

        {/* Category Breakdown (Outgoing + Incoming) */}
        <Card className="xl:col-span-4 p-4 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Outgoing by Category</h2>
              <span className="text-xs text-muted-foreground">{monthLabel}</span>
            </div>

            {summary.categories.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                No outgoing expenses this month yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.categories.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate">{cat.category}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatMoney(cat.amount, currency)} ({cat.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Incoming by Source</h2>
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                {formatMoney(summary.totalIncome, currency)}
              </span>
            </div>

            {summary.incomeCategories.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                No incoming transactions this month yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.incomeCategories.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate">{cat.category}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatMoney(cat.amount, currency)} ({cat.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Edit Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>Edit Transaction</DialogTitle>
          <form onSubmit={handleSaveEdit} className="space-y-3 mt-2">
            <div className="inline-flex rounded-xl border border-border bg-secondary/40 p-0.5">
              {(['expense', 'income'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setEditType(mode)}
                  className={cn(
                    'rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors',
                    editType === mode
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Title</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Amount ({currency})</span>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Date</span>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Category</span>
              <select
                value={editCategory}
                onChange={(e) => {
                  setEditCategory(e.target.value);
                  if (e.target.value !== 'Other') setEditCustomCategory('');
                }}
                className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                {availableEditCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            {editCategory === 'Other' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Custom Category</span>
                <Input
                  value={editCustomCategory}
                  onChange={(e) => setEditCustomCategory(e.target.value)}
                  placeholder="Write category name…"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Notes</span>
              <Textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 230),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 240),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              openEdit(contextMenu.item);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Edit Transaction</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const t = contextMenu.item;
              addExpense({
                title: t.title,
                amount: t.amount,
                type: t.type,
                category: t.category,
                date: todayKey,
                notes: t.notes,
              });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Duplicate Today</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const t = contextMenu.item;
              addTask({
                title: `${t.title} (${formatMoney(t.amount, currency)})`,
                dueDate: t.date,
                description: t.notes,
              });
              setContextMenu(null);
              setRoute('todo');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Send to To-Do List</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const t = contextMenu.item;
              addPlan({
                title: `${t.title} (${formatMoney(t.amount, currency)})`,
                date: t.date,
                allDay: true,
                notes: t.notes,
              });
              setContextMenu(null);
              setRoute('calendar');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Schedule in Calendar</span>
          </button>
          <div className="border-t border-border my-1 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                deleteExpense(contextMenu.item.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Transaction</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
