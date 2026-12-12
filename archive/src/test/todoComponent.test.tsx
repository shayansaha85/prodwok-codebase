import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TodoView } from '@/components/todo/TodoView';
import { useAppStore } from '@/store/useAppStore';
import { createStarterSnapshot } from '@/storage/dexieRepository';

describe('TodoView UI', () => {
  beforeEach(async () => {
    await useAppStore.getState().importSnapshot(createStarterSnapshot('Test'));
  });

  it('creates a parsed task from the natural-language quick-add bar', async () => {
    const user = userEvent.setup();
    render(<TodoView />);

    const input = screen.getByLabelText('Quick add task');
    await user.type(input, 'Prepare demo today 4pm #launch !urgent');
    await user.click(screen.getByRole('button', { name: /add task/i }));

    expect(screen.getByText('Prepare demo')).toBeInTheDocument();
    expect(screen.getAllByText('#launch').length).toBeGreaterThanOrEqual(2);
  });

  it('allows setting priority and due date explicitly while creating a task', async () => {
    const user = userEvent.setup();
    render(<TodoView />);

    await user.type(screen.getByLabelText('Quick add task'), 'Quarterly review');
    await user.selectOptions(screen.getByLabelText('New task priority'), 'urgent');
    await user.type(screen.getByLabelText('New task due date'), '2026-12-25');
    await user.click(screen.getByRole('button', { name: /add task/i }));

    const created = useAppStore.getState().tasks.find((t) => t.title === 'Quarterly review');
    expect(created).toBeDefined();
    expect(created?.priority).toBe('urgent');
    expect(created?.dueDate).toBe('2026-12-25');
  });
});
