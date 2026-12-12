import type {
  Board,
  BookmarkItem,
  CalendarPlan,
  Column,
  CountdownItem,
  ExpenseItem,
  HabitItem,
  JournalEntry,
  Note,
  PomodoroSession,
  SimpleNote,
  Tag,
  Task,
  UserSettings,
  WhiteboardDoc,
  WorkspaceSnapshot,
} from '@/types/models';

/**
 * Clean backend-agnostic persistence contract.
 * Implemented locally via DexieStorageRepository (IndexedDB + Laptop folder sync)
 * and easily swappable with an HTTP/PostgreSQL or Supabase adapter later.
 */
export interface StorageRepository {
  loadSnapshot(): Promise<WorkspaceSnapshot>;
  replaceSnapshot(snapshot: WorkspaceSnapshot): Promise<void>;

  saveTask(task: Task): Promise<void>;
  deleteTask(taskId: string): Promise<void>;

  saveBoard(board: Board): Promise<void>;
  deleteBoard(boardId: string): Promise<void>;

  saveColumn(column: Column): Promise<void>;
  saveColumns(columns: Column[]): Promise<void>;
  deleteColumn(columnId: string): Promise<void>;

  saveTag(tag: Tag): Promise<void>;
  deleteTag(tagId: string): Promise<void>;

  saveSession(session: PomodoroSession): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;

  saveNote(note: Note): Promise<void>;
  deleteNote(noteId: string): Promise<void>;

  saveQuickNote(note: SimpleNote): Promise<void>;
  deleteQuickNote(noteId: string): Promise<void>;

  savePlan(plan: CalendarPlan): Promise<void>;
  deletePlan(planId: string): Promise<void>;

  saveJournalEntry(entry: JournalEntry): Promise<void>;
  deleteJournalEntry(entryId: string): Promise<void>;

  saveBookmark(bookmark: BookmarkItem): Promise<void>;
  deleteBookmark(bookmarkId: string): Promise<void>;

  saveHabit(habit: HabitItem): Promise<void>;
  deleteHabit(habitId: string): Promise<void>;

  saveCountdown(countdown: CountdownItem): Promise<void>;
  deleteCountdown(countdownId: string): Promise<void>;

  saveExpense(expense: ExpenseItem): Promise<void>;
  deleteExpense(expenseId: string): Promise<void>;

  saveWhiteboard(board: WhiteboardDoc): Promise<void>;
  deleteWhiteboard(boardId: string): Promise<void>;

  saveSettings(settings: UserSettings): Promise<void>;
}
