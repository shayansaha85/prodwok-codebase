import { describe, expect, it } from 'vitest';
import { computeMonthlyBudgetSummary } from '@/components/expenses/ExpensesView';
import type { ExpenseItem } from '@/types/models';

const makeTx = (overrides: Partial<ExpenseItem>): ExpenseItem => ({
  id: 'exp_1',
  title: 'Test',
  amount: 100,
  type: 'expense',
  category: 'Food & Dining',
  date: '2026-12-08',
  notes: '',
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
  ...overrides,
});

describe('computeMonthlyBudgetSummary', () => {
  it('sums spent, income, remaining budget, and category shares for the target month', () => {
    const items: ExpenseItem[] = [
      makeTx({ id: '1', amount: 1500, category: 'Groceries', date: '2026-12-02' }),
      makeTx({ id: '2', amount: 500, category: 'Food & Dining', date: '2026-12-05' }),
      makeTx({ id: '3', amount: 10000, type: 'income', category: 'Salary', date: '2026-12-01' }),
      makeTx({ id: '4', amount: 999, category: 'Other', date: '2026-11-20' }),
    ];

    const res = computeMonthlyBudgetSummary(items, '2026-12', 5000);
    expect(res.totalSpent).toBe(2000);
    expect(res.totalIncome).toBe(10000);
    expect(res.netBalance).toBe(8000);
    expect(res.remainingBudget).toBe(3000);
    expect(res.usedPercent).toBe(40);
    expect(res.categories).toEqual([
      { category: 'Groceries', amount: 1500, sharePercent: 75 },
      { category: 'Food & Dining', amount: 500, sharePercent: 25 },
    ]);
    expect(res.incomeCategories).toEqual([
      { category: 'Salary', amount: 10000, sharePercent: 100 },
    ]);
    expect(res.dailyCashflow).toHaveLength(31);
    expect(res.dailyCashflow[0]).toEqual({ dayNum: 1, date: '2026-12-01', income: 10000, expense: 0 });
    expect(res.dailyCashflow[1]).toEqual({ dayNum: 2, date: '2026-12-02', income: 0, expense: 1500 });
  });
});
