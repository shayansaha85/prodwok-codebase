import { beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '@/store/useAppStore';
import { createStarterSnapshot } from '@/storage/dexieRepository';

describe('Kanban, To-Do & Notes unified store', () => {
  beforeEach(async () => {
    const starter = createStarterSnapshot('Test Workspace');
    await useAppStore.getState().importSnapshot(starter);
  });

  it('keeps To-Do completion and Kanban Done column synchronized', () => {
    const store = useAppStore.getState();
    const task = store.addTask({ title: 'Ship v1.0', priority: 'high' });
    const doneCol = store.columns.find((c) => c.boardId === task.boardId && c.isDoneColumn)!;

    store.moveTaskInKanban(task.id, doneCol.id, 0);
    const updated = useAppStore.getState().tasks.find((t) => t.id === task.id)!;
    expect(updated.columnId).toBe(doneCol.id);
    expect(updated.completed).toBe(true);
    expect(updated.completedAt).not.toBeNull();
  });

  it('reorders Kanban columns cleanly', () => {
    const store = useAppStore.getState();
    const boardId = store.boards[0].id;
    const cols = store.columns.filter((c) => c.boardId === boardId).map((c) => c.id);
    const reversed = [...cols].reverse();

    store.reorderColumns(boardId, reversed);
    const updatedCols = useAppStore
      .getState()
      .columns.filter((c) => c.boardId === boardId)
      .map((c) => c.id);
    expect(updatedCols).toEqual(reversed);
  });

  it('spawns next occurrence when completing a recurring task', () => {
    const store = useAppStore.getState();
    const task = store.addTask({
      title: 'Daily standup',
      dueDate: '2026-12-08',
      recurring: 'daily',
    });

    store.toggleTaskComplete(task.id);
    const tasks = useAppStore.getState().tasks;
    const completed = tasks.find((t) => t.id === task.id)!;
    const spawned = tasks.find((t) => t.id !== task.id && t.title === 'Daily standup')!;

    expect(completed.completed).toBe(true);
    expect(spawned).toBeDefined();
    expect(spawned.completed).toBe(false);
    expect(spawned.dueDate).toBe('2026-12-09');
  });

  it('converts a note action item into a linked task', () => {
    const store = useAppStore.getState();
    const note = store.notes[0];
    const created = store.convertActionItemToTask(note.id, 'Follow up with QA');

    const updatedNote = useAppStore.getState().notes.find((n) => n.id === note.id)!;
    expect(created.linkedNoteId).toBe(note.id);
    expect(updatedNote.linkedTaskIds).toContain(created.id);
  });

  it('enforces a maximum of 5 columns per Kanban board', () => {
    const store = useAppStore.getState();
    const boardId = store.boards[0].id;
    // Starter board has 5 columns already
    expect(store.columns.filter((c) => c.boardId === boardId)).toHaveLength(5);
    const extra = store.addColumn(boardId, 'Overflow');
    expect(extra).toBeNull();
    expect(useAppStore.getState().columns.filter((c) => c.boardId === boardId)).toHaveLength(5);
  });

  it('creates, updates, and deletes simple Apple-style notes', () => {
    const store = useAppStore.getState();
    const created = store.addQuickNote('Ideas');
    expect(created.heading).toBe('Ideas');

    store.updateQuickNote(created.id, { body: 'Build clean UI', pinned: true });
    const updated = useAppStore.getState().quickNotes.find((n) => n.id === created.id)!;
    expect(updated.body).toBe('Build clean UI');
    expect(updated.pinned).toBe(true);

    store.deleteQuickNote(created.id);
    expect(useAppStore.getState().quickNotes.find((n) => n.id === created.id)).toBeUndefined();
  });

  it('stores default and custom shades per Kanban board and per column', () => {
    const store = useAppStore.getState();
    const board = store.addBoard('Design Sprint', '', 'lavender');
    expect(board.shade).toBe('lavender');

    store.updateBoard(board.id, { shade: '#34c759' });
    const updated = useAppStore.getState().boards.find((b) => b.id === board.id)!;
    expect(updated.shade).toBe('#34c759');

    const col = useAppStore.getState().columns.find((c) => c.boardId === board.id)!;
    store.updateColumn(col.id, { shade: 'rose' });
    const updatedCol = useAppStore.getState().columns.find((c) => c.id === col.id)!;
    expect(updatedCol.shade).toBe('rose');

    store.deleteColumn(col.id);
    const createdCol = store.addColumn(board.id, 'QA', 2, 'lavender');
    expect(createdCol?.shade).toBe('lavender');
  });

  it('creates calendar plans and links them to tasks and meeting notes', () => {
    const store = useAppStore.getState();
    const boardId = store.boards[0].id;
    const plan = store.addPlan({
      title: 'Q1 Roadmap Session',
      date: '2026-12-12',
      startTime: '11:00',
      endTime: '12:00',
      linkedBoardId: boardId,
    });
    expect(plan.date).toBe('2026-12-12');

    const linkedTask = store.convertPlanToTask(plan.id);
    expect(linkedTask?.dueDate).toBe('2026-12-12');
    expect(linkedTask?.dueTime).toBe('11:00');
    expect(linkedTask?.boardId).toBe(boardId);

    const linkedNote = store.createMeetingNoteFromPlan(plan.id);
    expect(linkedNote?.title).toBe('Q1 Roadmap Session');
    expect(linkedNote?.dateTime).toBe('2026-12-12T11:00');

    const refreshedPlan = useAppStore.getState().plans.find((p) => p.id === plan.id)!;
    expect(refreshedPlan.linkedTaskId).toBe(linkedTask?.id);
    expect(refreshedPlan.linkedNoteId).toBe(linkedNote?.id);

    store.deletePlan(plan.id);
    expect(useAppStore.getState().plans.find((p) => p.id === plan.id)).toBeUndefined();
  });
});
