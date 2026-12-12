import { create } from 'zustand';
import type {
  AppRoute,
  Board,
  BookmarkItem,
  CalendarPlan,
  Column,
  CountdownItem,
  CustomFilterPreset,
  ExpenseItem,
  ExpenseType,
  HabitItem,
  JournalEntry,
  JournalMood,
  KanbanShade,
  Note,
  PomodoroPhase,
  PomodoroSession,
  Priority,
  RecurrenceRule,
  SimpleNote,
  Tag,
  Task,
  UserSettings,
  WhiteboardDoc,
  WorkspaceSnapshot,
} from '@/types/models';
import { storageRepository } from '@/storage/dexieRepository';
import {
  checkSavedWorkspace,
  configureBrowserWorkspace,
  isFileSystemAccessSupported,
  pickLaptopWorkspaceFolder,
  reconnectLaptopWorkspace,
  resetWorkspaceSelection,
  saveWorkspaceViaServer,
  selectCustomPathWorkspace,
  selectDefaultWorkspace,
  writeWorkspaceToHandle,
  type DirectoryHandleLike,
} from '@/storage/laptopWorkspace';
import { createId, TAG_PALETTE } from '@/lib/utils';
import { getNextDueDate } from '@/lib/recurrence';
import { createMeetingTemplateDoc } from '@/lib/noteMarkdown';
import { playCompletionChime } from '@/lib/sound';
import {
  computeRemainingMs,
  createInitialTimerState,
  getNextPhase,
  getPhaseDurationMs,
  pauseTimerState,
  startTimerState,
  type TimerRuntimeState,
} from '@/lib/timerEngine';

export type WorkspaceBootStatus = 'checking' | 'unconfigured' | 'needs_permission' | 'ready';

interface AppState {
  // Workspace / Persistence
  bootStatus: WorkspaceBootStatus;
  workspaceMode: 'server_folder' | 'folder' | 'browser';
  folderName: string | null;
  defaultWorkspacePath: string;
  serverAvailable: boolean;
  directoryHandle: DirectoryHandleLike | null;
  fsSupported: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;

  // Navigation & UI
  activeRoute: AppRoute;
  activeBoardId: string;
  activeNoteId: string | null;
  activeQuickNoteId: string | null;
  editingTaskId: string | null;
  commandPaletteOpen: boolean;
  shortcutsModalOpen: boolean;
  globalSearchQuery: string;

  // Domain Data
  tasks: Task[];
  boards: Board[];
  columns: Column[];
  tags: Tag[];
  sessions: PomodoroSession[];
  notes: Note[];
  quickNotes: SimpleNote[];
  plans: CalendarPlan[];
  journalEntries: JournalEntry[];
  bookmarks: BookmarkItem[];
  habits: HabitItem[];
  countdowns: CountdownItem[];
  expenses: ExpenseItem[];
  whiteboards: WhiteboardDoc[];
  settings: UserSettings;

  // Timer
  timer: TimerRuntimeState;
  timerSessionNote: string;

  // Workspace Actions
  initWorkspace: () => Promise<void>;
  useDefaultWorkspace: () => Promise<void>;
  useCustomPathWorkspace: (customPath: string) => Promise<void>;
  chooseLaptopFolder: (locationMode?: 'default' | 'custom') => Promise<void>;
  reconnectFolder: () => Promise<void>;
  useBrowserWorkspace: (name?: string) => Promise<void>;
  switchWorkspace: () => Promise<void>;
  flushLaptopSync: () => Promise<void>;

  // Navigation Actions
  setRoute: (route: AppRoute) => void;
  setActiveBoardId: (boardId: string) => void;
  setActiveNoteId: (noteId: string | null) => void;
  setActiveQuickNoteId: (noteId: string | null) => void;
  setEditingTaskId: (taskId: string | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setGlobalSearchQuery: (q: string) => void;

  // Task Actions
  addTask: (input: {
    title: string;
    description?: string;
    dueDate?: string | null;
    dueTime?: string | null;
    priority?: Priority;
    tagNames?: string[];
    tagIds?: string[];
    recurring?: RecurrenceRule;
    boardId?: string;
    columnId?: string;
    linkedNoteId?: string | null;
  }) => Task;
  updateTask: (taskId: string, patch: Partial<Task>) => void;
  toggleTaskComplete: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  moveTaskInKanban: (taskId: string, targetColumnId: string, targetIndex: number) => void;

  // Board & Column Actions
  addBoard: (name: string, description?: string, shade?: string) => Board;
  updateBoard: (boardId: string, patch: Partial<Board>) => void;
  deleteBoard: (boardId: string) => void;
  addColumn: (boardId: string, title: string, wipLimit?: number | null, shade?: KanbanShade) => Column | null;
  updateColumn: (columnId: string, patch: Partial<Column>) => void;
  deleteColumn: (columnId: string) => void;
  reorderColumns: (boardId: string, orderedColumnIds: string[]) => void;

  // Tag Actions
  ensureTagsByName: (names: string[]) => string[];
  addTag: (name: string, color?: string) => Tag;
  deleteTag: (tagId: string) => void;

  // Note Actions
  addNote: (options?: {
    title?: string;
    dateTime?: string;
    useTemplate?: boolean;
    linkedBoardId?: string | null;
  }) => Note;
  updateNote: (noteId: string, patch: Partial<Note>) => void;
  deleteNote: (noteId: string) => void;
  convertActionItemToTask: (noteId: string, title: string) => Task;

  // Simple Apple-style Notes Actions
  addQuickNote: (heading?: string) => SimpleNote;
  updateQuickNote: (noteId: string, patch: Partial<SimpleNote>) => void;
  deleteQuickNote: (noteId: string) => void;

  // Calendar Plan Actions
  addPlan: (input: {
    title: string;
    date: string;
    allDay?: boolean;
    startTime?: string | null;
    endTime?: string | null;
    notes?: string;
    color?: string;
    linkedTaskId?: string | null;
    linkedBoardId?: string | null;
    linkedNoteId?: string | null;
    linkedQuickNoteId?: string | null;
  }) => CalendarPlan;
  updatePlan: (planId: string, patch: Partial<CalendarPlan>) => void;
  deletePlan: (planId: string) => void;
  convertPlanToTask: (planId: string) => Task | null;
  createMeetingNoteFromPlan: (planId: string) => Note | null;
  importCalendarPlans: (
    items: Array<{
      title: string;
      date: string;
      allDay?: boolean;
      startTime?: string | null;
      endTime?: string | null;
      notes?: string;
      color?: string;
    }>,
  ) => CalendarPlan[];

  // Daily Journal Actions
  upsertJournalEntry: (
    date: string,
    patch: Partial<{
      mood: JournalMood;
      dailyIntention: string;
      gratitude: string;
      brainDump: string;
      highlights: string;
    }>,
  ) => JournalEntry;
  deleteJournalEntry: (entryId: string) => void;

  // Read-Later / Bookmark Actions
  addBookmark: (input: {
    url: string;
    title?: string;
    notes?: string;
    category?: string;
    tags?: string[];
  }) => BookmarkItem;
  updateBookmark: (bookmarkId: string, patch: Partial<BookmarkItem>) => void;
  deleteBookmark: (bookmarkId: string) => void;

  // Habit Tracker Actions
  addHabit: (input: {
    title: string;
    description?: string;
    color?: string;
    targetPerWeek?: number;
  }) => HabitItem;
  updateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  toggleHabitDate: (habitId: string, dateKey: string) => void;
  deleteHabit: (habitId: string) => void;

  // Countdown Actions
  addCountdown: (input: {
    title: string;
    targetDate: string;
    targetTime?: string | null;
    category?: string;
    color?: string;
    notes?: string;
    pinned?: boolean;
  }) => CountdownItem;
  updateCountdown: (countdownId: string, patch: Partial<CountdownItem>) => void;
  deleteCountdown: (countdownId: string) => void;

  // Expense & Budget Actions
  addExpense: (input: {
    title: string;
    amount: number;
    type?: ExpenseType;
    category?: string;
    date?: string;
    notes?: string;
  }) => ExpenseItem;
  updateExpense: (expenseId: string, patch: Partial<ExpenseItem>) => void;
  deleteExpense: (expenseId: string) => void;

  // Whiteboard Actions
  addWhiteboard: (title?: string) => WhiteboardDoc;
  updateWhiteboard: (boardId: string, patch: Partial<WhiteboardDoc>) => void;
  deleteWhiteboard: (boardId: string) => void;

  // Pomodoro Actions
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  logPartialAndResetTimer: () => void;
  skipTimerPhase: () => void;
  setTimerPhase: (phase: PomodoroPhase) => void;
  setLinkedTask: (taskId: string | null) => void;
  setTimerSessionNote: (note: string) => void;
  deleteSession: (sessionId: string) => void;
  tickTimer: () => void;

  // Settings & Backup Actions
  updateSettings: (patch: Partial<UserSettings>) => void;
  addCustomFilter: (preset: Omit<CustomFilterPreset, 'id'>) => void;
  deleteCustomFilter: (filterId: string) => void;
  buildSnapshot: () => WorkspaceSnapshot;
  importSnapshot: (snapshot: WorkspaceSnapshot) => Promise<void>;
}

let syncTimeout: ReturnType<typeof setTimeout> | null = null;

function scheduleLaptopSync(get: () => AppState) {
  const { workspaceMode, directoryHandle } = get();
  if (workspaceMode === 'browser') return;
  if (workspaceMode === 'folder' && !directoryHandle) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    void get().flushLaptopSync();
  }, 350);
}

const DEFAULT_SETTINGS_FALLBACK: UserSettings = {
  id: 'default',
  theme: 'system',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  soundEnabled: true,
  notificationsEnabled: false,
  autoStartBreaks: false,
  autoStartFocus: false,
  dailyFocusGoalMinutes: 100,
  monthlyBudget: 25000,
  currencySymbol: '₹',
  defaultBoardId: 'board_personal',
  workspaceName: 'My Workspace',
  customFilters: [],
};

function applySnapshotToState(snapshot: WorkspaceSnapshot): Partial<AppState> {
  const firstBoardId = snapshot.boards[0]?.id ?? snapshot.settings.defaultBoardId ?? 'board_personal';
  return {
    tasks: snapshot.tasks,
    boards: snapshot.boards,
    columns: [...snapshot.columns].sort((a, b) => a.order - b.order),
    tags: snapshot.tags,
    sessions: snapshot.sessions.filter((s) => s.id !== 'sess_seed_1'),
    notes: snapshot.notes,
    quickNotes: snapshot.quickNotes ?? [],
    plans: snapshot.plans ?? [],
    journalEntries: snapshot.journalEntries ?? [],
    bookmarks: snapshot.bookmarks ?? [],
    habits: snapshot.habits ?? [],
    countdowns: snapshot.countdowns ?? [],
    expenses: snapshot.expenses ?? [],
    whiteboards: snapshot.whiteboards ?? [],
    settings: snapshot.settings,
    activeBoardId: firstBoardId,
    activeNoteId: snapshot.notes[0]?.id ?? null,
    activeQuickNoteId: snapshot.quickNotes?.[0]?.id ?? null,
    timer: createInitialTimerState(snapshot.settings),
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  bootStatus: 'checking',
  workspaceMode: 'browser',
  folderName: null,
  defaultWorkspacePath: 'Documents/.prodwok',
  serverAvailable: false,
  directoryHandle: null,
  fsSupported: isFileSystemAccessSupported(),
  lastSyncedAt: null,
  syncError: null,

  activeRoute: 'dashboard',
  activeBoardId: 'board_personal',
  activeNoteId: null,
  activeQuickNoteId: null,
  editingTaskId: null,
  commandPaletteOpen: false,
  shortcutsModalOpen: false,
  globalSearchQuery: '',

  tasks: [],
  boards: [],
  columns: [],
  tags: [],
  sessions: [],
  notes: [],
  quickNotes: [],
  plans: [],
  journalEntries: [],
  bookmarks: [],
  habits: [],
  countdowns: [],
  expenses: [],
  whiteboards: [],
  settings: DEFAULT_SETTINGS_FALLBACK,
  timer: createInitialTimerState(DEFAULT_SETTINGS_FALLBACK),
  timerSessionNote: '',

  initWorkspace: async () => {
    const boot = await checkSavedWorkspace();
    if (boot.status === 'unconfigured') {
      set({
        bootStatus: 'unconfigured',
        fsSupported: boot.supported,
        serverAvailable: boot.serverAvailable,
        defaultWorkspacePath: boot.defaultPath,
      });
      return;
    }

    if (boot.status === 'ready_server_folder') {
      let snapshot = boot.snapshot;
      if (snapshot) {
        await storageRepository.replaceSnapshot(snapshot);
      } else {
        snapshot = await storageRepository.loadSnapshot();
        await saveWorkspaceViaServer(snapshot);
      }
      set({
        ...applySnapshotToState(snapshot),
        bootStatus: 'ready',
        workspaceMode: 'server_folder',
        folderName: boot.folderName,
        defaultWorkspacePath: boot.defaultPath,
        serverAvailable: true,
        directoryHandle: null,
        lastSyncedAt: new Date().toISOString(),
      });
      return;
    }

    if (boot.status === 'needs_permission') {
      set({
        bootStatus: 'needs_permission',
        workspaceMode: 'folder',
        folderName: boot.folderName,
        defaultWorkspacePath: boot.defaultPath,
        directoryHandle: boot.handle,
      });
      return;
    }

    if (boot.status === 'ready_folder') {
      let snapshot = boot.snapshot;
      if (snapshot) {
        await storageRepository.replaceSnapshot(snapshot);
      } else {
        snapshot = await storageRepository.loadSnapshot();
        await writeWorkspaceToHandle(boot.handle, snapshot);
      }
      set({
        ...applySnapshotToState(snapshot),
        bootStatus: 'ready',
        workspaceMode: 'folder',
        folderName: boot.folderName,
        defaultWorkspacePath: boot.defaultPath,
        directoryHandle: boot.handle,
        lastSyncedAt: new Date().toISOString(),
      });
      return;
    }

    const snapshot = await storageRepository.loadSnapshot();
    set({
      ...applySnapshotToState(snapshot),
      bootStatus: 'ready',
      workspaceMode: 'browser',
      folderName: boot.workspaceName,
      defaultWorkspacePath: boot.defaultPath,
      serverAvailable: boot.serverAvailable,
      directoryHandle: null,
    });
  },

  useDefaultWorkspace: async () => {
    const state = get();
    const currentSnapshot = state.bootStatus === 'ready' ? state.buildSnapshot() : undefined;
    const res = await selectDefaultWorkspace(currentSnapshot);
    await storageRepository.replaceSnapshot(res.snapshot);
    set({
      ...applySnapshotToState(res.snapshot),
      bootStatus: 'ready',
      workspaceMode: res.via === 'server' ? 'server_folder' : 'folder',
      folderName: res.folderName,
      directoryHandle: res.handle,
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });
  },

  useCustomPathWorkspace: async (customPath) => {
    const state = get();
    const currentSnapshot = state.bootStatus === 'ready' ? state.buildSnapshot() : undefined;
    const res = await selectCustomPathWorkspace(customPath, currentSnapshot);
    await storageRepository.replaceSnapshot(res.snapshot);
    set({
      ...applySnapshotToState(res.snapshot),
      bootStatus: 'ready',
      workspaceMode: 'server_folder',
      folderName: res.folderName,
      directoryHandle: null,
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });
  },

  chooseLaptopFolder: async (locationMode = 'custom') => {
    const state = get();
    const currentSnapshot = state.bootStatus === 'ready' ? state.buildSnapshot() : undefined;
    const { handle, folderName, snapshot } = await pickLaptopWorkspaceFolder(
      locationMode,
      currentSnapshot,
    );
    await storageRepository.replaceSnapshot(snapshot);
    set({
      ...applySnapshotToState(snapshot),
      bootStatus: 'ready',
      workspaceMode: 'folder',
      folderName,
      directoryHandle: handle,
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });
  },

  reconnectFolder: async () => {
    const { directoryHandle } = get();
    if (!directoryHandle) {
      set({ bootStatus: 'unconfigured' });
      return;
    }
    const res = await reconnectLaptopWorkspace(directoryHandle);
    if (!res.granted) return;

    let snapshot = res.snapshot;
    if (snapshot) {
      await storageRepository.replaceSnapshot(snapshot);
    } else {
      snapshot = await storageRepository.loadSnapshot();
      await writeWorkspaceToHandle(directoryHandle, snapshot);
    }

    set({
      ...applySnapshotToState(snapshot),
      bootStatus: 'ready',
      workspaceMode: 'folder',
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });
  },

  useBrowserWorkspace: async (name = 'My Workspace') => {
    await configureBrowserWorkspace(name);
    const snapshot = await storageRepository.loadSnapshot();
    const updatedSettings = { ...snapshot.settings, workspaceName: name };
    await storageRepository.saveSettings(updatedSettings);
    snapshot.settings = updatedSettings;
    snapshot.workspaceName = name;
    set({
      ...applySnapshotToState(snapshot),
      bootStatus: 'ready',
      workspaceMode: 'browser',
      folderName: name,
      directoryHandle: null,
    });
  },

  switchWorkspace: async () => {
    await resetWorkspaceSelection();
    set({
      bootStatus: 'unconfigured',
      directoryHandle: null,
      folderName: null,
    });
  },

  flushLaptopSync: async () => {
    const state = get();
    if (state.workspaceMode === 'browser') return;
    try {
      const snapshot = state.buildSnapshot();
      if (state.workspaceMode === 'server_folder') {
        await saveWorkspaceViaServer(snapshot);
      } else if (state.workspaceMode === 'folder' && state.directoryHandle) {
        await writeWorkspaceToHandle(state.directoryHandle, snapshot);
      } else {
        return;
      }
      set({ lastSyncedAt: new Date().toISOString(), syncError: null });
    } catch (err) {
      set({ syncError: err instanceof Error ? err.message : 'Failed to sync folder' });
    }
  },

  setRoute: (route) => set({ activeRoute: route }),
  setActiveBoardId: (boardId) => set({ activeBoardId: boardId }),
  setActiveNoteId: (noteId) => set({ activeNoteId: noteId }),
  setActiveQuickNoteId: (noteId) => set({ activeQuickNoteId: noteId }),
  setEditingTaskId: (taskId) => set({ editingTaskId: taskId }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  setGlobalSearchQuery: (q) => set({ globalSearchQuery: q }),

  ensureTagsByName: (names) => {
    const { tags } = get();
    const existing = [...tags];
    const ids: string[] = [];

    for (const rawName of names) {
      const clean = rawName.trim().toLowerCase();
      if (!clean) continue;
      let found = existing.find((t) => t.name.toLowerCase() === clean);
      if (!found) {
        found = {
          id: createId('tag'),
          name: clean,
          color: TAG_PALETTE[existing.length % TAG_PALETTE.length],
        };
        existing.push(found);
        void storageRepository.saveTag(found);
      }
      if (!ids.includes(found.id)) ids.push(found.id);
    }

    if (existing.length !== tags.length) {
      set({ tags: existing });
    }
    return ids;
  },

  addTag: (name, color) => {
    const clean = name.trim().toLowerCase();
    const existing = get().tags.find((t) => t.name.toLowerCase() === clean);
    if (existing) return existing;
    const tag: Tag = {
      id: createId('tag'),
      name: clean,
      color: color ?? TAG_PALETTE[get().tags.length % TAG_PALETTE.length],
    };
    set((s) => ({ tags: [...s.tags, tag] }));
    void storageRepository.saveTag(tag);
    scheduleLaptopSync(get);
    return tag;
  },

  deleteTag: (tagId) => {
    set((s) => ({
      tags: s.tags.filter((t) => t.id !== tagId),
      tasks: s.tasks.map((t) => ({ ...t, tags: t.tags.filter((id) => id !== tagId) })),
      notes: s.notes.map((n) => ({ ...n, tags: n.tags.filter((id) => id !== tagId) })),
    }));
    void storageRepository.deleteTag(tagId);
    scheduleLaptopSync(get);
  },

  addTask: (input) => {
    const state = get();
    const resolvedTagIds = [
      ...(input.tagIds ?? []),
      ...state.ensureTagsByName(input.tagNames ?? []),
    ].filter((v, i, arr) => arr.indexOf(v) === i);

    const boardId = input.boardId ?? state.activeBoardId ?? state.boards[0]?.id ?? 'board_personal';
    const boardCols = state.columns.filter((c) => c.boardId === boardId).sort((a, b) => a.order - b.order);
    const defaultCol =
      boardCols.find((c) => c.title.toLowerCase() === 'to do') ??
      boardCols.find((c) => !c.isDoneColumn) ??
      boardCols[0];
    const columnId = input.columnId ?? defaultCol?.id ?? 'col_todo';
    const colTaskCount = state.tasks.filter((t) => t.boardId === boardId && t.columnId === columnId).length;
    const isDone = Boolean(boardCols.find((c) => c.id === columnId)?.isDoneColumn);
    const now = new Date().toISOString();

    const task: Task = {
      id: createId('task'),
      title: input.title.trim(),
      description: input.description ?? '',
      completed: isDone,
      completedAt: isDone ? now : null,
      dueDate: input.dueDate ?? null,
      dueTime: input.dueTime ?? null,
      priority: input.priority ?? 'medium',
      tags: resolvedTagIds,
      subtasks: [],
      recurring: input.recurring ?? 'none',
      boardId,
      columnId,
      order: colTaskCount,
      assignee: 'You',
      attachments: [],
      comments: [],
      linkedNoteId: input.linkedNoteId ?? null,
      timeSpentSeconds: 0,
      createdAt: now,
      updatedAt: now,
    };

    set((s) => ({ tasks: [task, ...s.tasks] }));
    void storageRepository.saveTask(task);
    scheduleLaptopSync(get);
    return task;
  },

  updateTask: (taskId, patch) => {
    const now = new Date().toISOString();
    let updatedTask: Task | null = null;
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.id !== taskId) return t;
        updatedTask = { ...t, ...patch, updatedAt: now };
        return updatedTask;
      }),
    }));
    if (updatedTask) {
      void storageRepository.saveTask(updatedTask);
      scheduleLaptopSync(get);
    }
  },

  toggleTaskComplete: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    const now = new Date().toISOString();
    const nextCompleted = !target.completed;
    const boardCols = state.columns.filter((c) => c.boardId === target.boardId).sort((a, b) => a.order - b.order);
    const doneCol = boardCols.find((c) => c.isDoneColumn) ?? boardCols[boardCols.length - 1];
    const todoCol = boardCols.find((c) => c.title.toLowerCase() === 'to do') ?? boardCols[0];

    let nextColumnId = target.columnId;
    if (nextCompleted && doneCol) nextColumnId = doneCol.id;
    else if (!nextCompleted && doneCol && target.columnId === doneCol.id && todoCol) nextColumnId = todoCol.id;

    const updated: Task = {
      ...target,
      completed: nextCompleted,
      completedAt: nextCompleted ? now : null,
      columnId: nextColumnId,
      updatedAt: now,
    };

    let spawnedNext: Task | null = null;
    if (nextCompleted && target.recurring !== 'none') {
      const nextDue = getNextDueDate(target.dueDate, target.recurring);
      spawnedNext = {
        ...target,
        id: createId('task'),
        completed: false,
        completedAt: null,
        dueDate: nextDue,
        columnId: todoCol?.id ?? target.columnId,
        subtasks: target.subtasks.map((st) => ({ ...st, id: createId('sub'), completed: false })),
        timeSpentSeconds: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    set((s) => ({
      tasks: [
        ...(spawnedNext ? [spawnedNext] : []),
        ...s.tasks.map((t) => (t.id === taskId ? updated : t)),
      ],
    }));

    void storageRepository.saveTask(updated);
    if (spawnedNext) void storageRepository.saveTask(spawnedNext);
    scheduleLaptopSync(get);
  },

  deleteTask: (taskId) => {
    set((s) => ({
      tasks: s.tasks.filter((t) => t.id !== taskId),
      editingTaskId: s.editingTaskId === taskId ? null : s.editingTaskId,
      timer:
        s.timer.linkedTaskId === taskId ? { ...s.timer, linkedTaskId: null } : s.timer,
    }));
    void storageRepository.deleteTask(taskId);
    scheduleLaptopSync(get);
  },

  moveTaskInKanban: (taskId, targetColumnId, targetIndex) => {
    const state = get();
    const moving = state.tasks.find((t) => t.id === taskId);
    if (!moving) return;

    const targetCol = state.columns.find((c) => c.id === targetColumnId);
    if (!targetCol) return;

    const now = new Date().toISOString();
    const isDoneCol = Boolean(targetCol.isDoneColumn);

    const destCards = state.tasks
      .filter((t) => t.boardId === targetCol.boardId && t.columnId === targetColumnId && t.id !== taskId)
      .sort((a, b) => a.order - b.order);

    const movedTask: Task = {
      ...moving,
      boardId: targetCol.boardId,
      columnId: targetColumnId,
      completed: isDoneCol ? true : moving.columnId !== targetColumnId && moving.completed ? false : moving.completed,
      completedAt: isDoneCol ? (moving.completedAt ?? now) : moving.columnId !== targetColumnId ? null : moving.completedAt,
      updatedAt: now,
    };

    const clampedIndex = Math.max(0, Math.min(targetIndex, destCards.length));
    destCards.splice(clampedIndex, 0, movedTask);

    const orderMap = new Map<string, number>();
    destCards.forEach((c, idx) => orderMap.set(c.id, idx));

    const updatedTasks = state.tasks.map((t) => {
      if (t.id === taskId) return { ...movedTask, order: orderMap.get(t.id) ?? 0 };
      if (orderMap.has(t.id)) return { ...t, order: orderMap.get(t.id)! };
      return t;
    });

    set({ tasks: updatedTasks });
    for (const card of destCards) {
      const latest = updatedTasks.find((t) => t.id === card.id);
      if (latest) void storageRepository.saveTask(latest);
    }
    scheduleLaptopSync(get);
  },

  addBoard: (name, description = '', shade = 'neutral') => {
    const now = new Date().toISOString();
    const boardId = createId('board');
    const board: Board = {
      id: boardId,
      name: name.trim() || 'Untitled Board',
      description,
      shade,
      createdAt: now,
      updatedAt: now,
    };
    const useColDefaults = !shade || shade === 'neutral';
    const defaultCols: Column[] = [
      { id: createId('col'), boardId, title: 'Backlog', order: 0, wipLimit: null, ...(useColDefaults ? { shade: 'neutral' } : {}) },
      { id: createId('col'), boardId, title: 'To Do', order: 1, wipLimit: 6, ...(useColDefaults ? { shade: 'blue' } : {}) },
      { id: createId('col'), boardId, title: 'In Progress', order: 2, wipLimit: 3, ...(useColDefaults ? { shade: 'amber' } : {}) },
      { id: createId('col'), boardId, title: 'Review', order: 3, wipLimit: 3, ...(useColDefaults ? { shade: 'lavender' } : {}) },
      { id: createId('col'), boardId, title: 'Done', order: 4, wipLimit: null, isDoneColumn: true, ...(useColDefaults ? { shade: 'mint' } : {}) },
    ];
    set((s) => ({
      boards: [...s.boards, board],
      columns: [...s.columns, ...defaultCols],
      activeBoardId: boardId,
    }));
    void storageRepository.saveBoard(board);
    void storageRepository.saveColumns(defaultCols);
    scheduleLaptopSync(get);
    return board;
  },

  updateBoard: (boardId, patch) => {
    const now = new Date().toISOString();
    let updated: Board | null = null;
    set((s) => ({
      boards: s.boards.map((b) => {
        if (b.id !== boardId) return b;
        updated = { ...b, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveBoard(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteBoard: (boardId) => {
    const state = get();
    if (state.boards.length <= 1) return;
    const remaining = state.boards.filter((b) => b.id !== boardId);
    set({
      boards: remaining,
      columns: state.columns.filter((c) => c.boardId !== boardId),
      tasks: state.tasks.filter((t) => t.boardId !== boardId),
      activeBoardId: state.activeBoardId === boardId ? remaining[0].id : state.activeBoardId,
    });
    void storageRepository.deleteBoard(boardId);
    scheduleLaptopSync(get);
  },

  addColumn: (boardId, title, wipLimit = null, shade) => {
    const boardCols = get().columns.filter((c) => c.boardId === boardId);
    if (boardCols.length >= 5) return null;
    const col: Column = {
      id: createId('col'),
      boardId,
      title: title.trim() || 'New Column',
      order: boardCols.length,
      wipLimit,
      ...(shade ? { shade } : {}),
    };
    set((s) => ({ columns: [...s.columns, col] }));
    void storageRepository.saveColumn(col);
    scheduleLaptopSync(get);
    return col;
  },

  updateColumn: (columnId, patch) => {
    let updated: Column | null = null;
    set((s) => ({
      columns: s.columns.map((c) => {
        if (c.id !== columnId) return c;
        updated = { ...c, ...patch };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveColumn(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteColumn: (columnId) => {
    const state = get();
    const target = state.columns.find((c) => c.id === columnId);
    if (!target) return;
    const siblingCols = state.columns.filter((c) => c.boardId === target.boardId && c.id !== columnId);
    if (siblingCols.length === 0) return;
    const fallbackCol = siblingCols[0];

    set({
      columns: state.columns.filter((c) => c.id !== columnId),
      tasks: state.tasks.map((t) =>
        t.columnId === columnId ? { ...t, columnId: fallbackCol.id } : t,
      ),
    });
    void storageRepository.deleteColumn(columnId);
    scheduleLaptopSync(get);
  },

  reorderColumns: (boardId, orderedColumnIds) => {
    const orderLookup = new Map<string, number>();
    orderedColumnIds.forEach((id, index) => orderLookup.set(id, index));

    const updatedCols = get().columns.map((c) =>
      c.boardId === boardId && orderLookup.has(c.id) ? { ...c, order: orderLookup.get(c.id)! } : c,
    );
    set({ columns: [...updatedCols].sort((a, b) => a.order - b.order) });
    void storageRepository.saveColumns(updatedCols.filter((c) => c.boardId === boardId));
    scheduleLaptopSync(get);
  },

  addNote: (options) => {
    const now = new Date().toISOString();
    const useTemplate = options?.useTemplate ?? true;
    const doc = useTemplate
      ? createMeetingTemplateDoc()
      : { type: 'doc', content: [{ type: 'paragraph', content: [] }] };

    const note: Note = {
      id: createId('note'),
      title: options?.title?.trim() || 'Meeting Note',
      dateTime: options?.dateTime ?? now.slice(0, 16),
      attendees: [],
      contentJson: doc,
      plainText: useTemplate ? 'Agenda Discussion Decisions Action Items' : '',
      tags: [],
      linkedBoardId: options?.linkedBoardId ?? null,
      linkedTaskIds: [],
      createdAt: now,
      updatedAt: now,
    };

    set((s) => ({ notes: [note, ...s.notes], activeNoteId: note.id }));
    void storageRepository.saveNote(note);
    scheduleLaptopSync(get);
    return note;
  },

  updateNote: (noteId, patch) => {
    const now = new Date().toISOString();
    let updated: Note | null = null;
    set((s) => ({
      notes: s.notes.map((n) => {
        if (n.id !== noteId) return n;
        updated = { ...n, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveNote(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteNote: (noteId) => {
    const remaining = get().notes.filter((n) => n.id !== noteId);
    set((s) => ({
      notes: remaining,
      activeNoteId: s.activeNoteId === noteId ? (remaining[0]?.id ?? null) : s.activeNoteId,
    }));
    void storageRepository.deleteNote(noteId);
    scheduleLaptopSync(get);
  },

  convertActionItemToTask: (noteId, title) => {
    const note = get().notes.find((n) => n.id === noteId);
    const task = get().addTask({
      title,
      boardId: note?.linkedBoardId ?? undefined,
      linkedNoteId: noteId,
      tagIds: note?.tags ?? [],
    });
    if (note) {
      get().updateNote(noteId, {
        linkedTaskIds: [...note.linkedTaskIds, task.id],
      });
    }
    return task;
  },

  addQuickNote: (heading = '') => {
    const now = new Date().toISOString();
    const note: SimpleNote = {
      id: createId('qnote'),
      heading,
      body: '',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ quickNotes: [note, ...s.quickNotes], activeQuickNoteId: note.id }));
    void storageRepository.saveQuickNote(note);
    scheduleLaptopSync(get);
    return note;
  },

  updateQuickNote: (noteId, patch) => {
    const now = new Date().toISOString();
    let updated: SimpleNote | null = null;
    set((s) => ({
      quickNotes: s.quickNotes.map((n) => {
        if (n.id !== noteId) return n;
        updated = { ...n, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveQuickNote(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteQuickNote: (noteId) => {
    const remaining = get().quickNotes.filter((n) => n.id !== noteId);
    set((s) => ({
      quickNotes: remaining,
      activeQuickNoteId: s.activeQuickNoteId === noteId ? (remaining[0]?.id ?? null) : s.activeQuickNoteId,
    }));
    void storageRepository.deleteQuickNote(noteId);
    scheduleLaptopSync(get);
  },

  addPlan: (input) => {
    const now = new Date().toISOString();
    const plan: CalendarPlan = {
      id: createId('plan'),
      title: input.title.trim() || 'Untitled Plan',
      date: input.date,
      allDay: Boolean(input.allDay),
      startTime: input.allDay ? null : (input.startTime ?? null),
      endTime: input.allDay ? null : (input.endTime ?? null),
      notes: input.notes ?? '',
      color: input.color ?? '#E59600',
      linkedTaskId: input.linkedTaskId ?? null,
      linkedBoardId: input.linkedBoardId ?? null,
      linkedNoteId: input.linkedNoteId ?? null,
      linkedQuickNoteId: input.linkedQuickNoteId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ plans: [...s.plans, plan] }));
    void storageRepository.savePlan(plan);
    scheduleLaptopSync(get);
    return plan;
  },

  updatePlan: (planId, patch) => {
    const now = new Date().toISOString();
    let updated: CalendarPlan | null = null;
    set((s) => ({
      plans: s.plans.map((p) => {
        if (p.id !== planId) return p;
        updated = { ...p, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.savePlan(updated);
      scheduleLaptopSync(get);
    }
  },

  deletePlan: (planId) => {
    set((s) => ({ plans: s.plans.filter((p) => p.id !== planId) }));
    void storageRepository.deletePlan(planId);
    scheduleLaptopSync(get);
  },

  convertPlanToTask: (planId) => {
    const plan = get().plans.find((p) => p.id === planId);
    if (!plan) return null;
    const task = get().addTask({
      title: plan.title,
      description: plan.notes,
      dueDate: plan.date,
      dueTime: plan.startTime,
      boardId: plan.linkedBoardId ?? undefined,
      linkedNoteId: plan.linkedNoteId ?? null,
    });
    get().updatePlan(planId, { linkedTaskId: task.id });
    return task;
  },

  createMeetingNoteFromPlan: (planId) => {
    const plan = get().plans.find((p) => p.id === planId);
    if (!plan) return null;
    const note = get().addNote({
      title: plan.title,
      dateTime: `${plan.date}T${plan.startTime || '09:00'}`,
      useTemplate: true,
      linkedBoardId: plan.linkedBoardId,
    });
    get().updatePlan(planId, { linkedNoteId: note.id });
    return note;
  },

  importCalendarPlans: (items) => {
    const now = new Date().toISOString();
    const created: CalendarPlan[] = items.map((item) => ({
      id: createId('plan'),
      title: item.title.trim() || 'Imported Event',
      date: item.date,
      allDay: Boolean(item.allDay),
      startTime: item.allDay ? null : (item.startTime ?? null),
      endTime: item.allDay ? null : (item.endTime ?? null),
      notes: item.notes ?? '',
      color: item.color ?? '#E59600',
      linkedTaskId: null,
      linkedBoardId: null,
      linkedNoteId: null,
      linkedQuickNoteId: null,
      createdAt: now,
      updatedAt: now,
    }));
    if (created.length === 0) return [];
    set((s) => ({ plans: [...s.plans, ...created] }));
    for (const plan of created) {
      void storageRepository.savePlan(plan);
    }
    scheduleLaptopSync(get);
    return created;
  },

  upsertJournalEntry: (date, patch) => {
    const now = new Date().toISOString();
    const existing = get().journalEntries.find((e) => e.date === date);
    if (existing) {
      const updated: JournalEntry = { ...existing, ...patch, updatedAt: now };
      set((s) => ({
        journalEntries: s.journalEntries.map((e) => (e.id === existing.id ? updated : e)),
      }));
      void storageRepository.saveJournalEntry(updated);
      scheduleLaptopSync(get);
      return updated;
    }
    const created: JournalEntry = {
      id: createId('jrn'),
      date,
      mood: patch.mood ?? 'good',
      dailyIntention: patch.dailyIntention ?? '',
      gratitude: patch.gratitude ?? '',
      brainDump: patch.brainDump ?? '',
      highlights: patch.highlights ?? '',
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ journalEntries: [created, ...s.journalEntries] }));
    void storageRepository.saveJournalEntry(created);
    scheduleLaptopSync(get);
    return created;
  },

  deleteJournalEntry: (entryId) => {
    set((s) => ({ journalEntries: s.journalEntries.filter((e) => e.id !== entryId) }));
    void storageRepository.deleteJournalEntry(entryId);
    scheduleLaptopSync(get);
  },

  addBookmark: (input) => {
    const now = new Date().toISOString();
    const rawUrl = input.url.trim();
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let fallbackTitle = rawUrl;
    try {
      fallbackTitle = new URL(normalizedUrl).hostname.replace(/^www\./, '');
    } catch {
      // Keep raw input
    }
    const item: BookmarkItem = {
      id: createId('bm'),
      url: normalizedUrl,
      title: input.title?.trim() || fallbackTitle || 'Saved Link',
      notes: input.notes?.trim() ?? '',
      category: input.category?.trim() || 'Reading',
      tags: input.tags ?? [],
      read: false,
      favorite: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ bookmarks: [item, ...s.bookmarks] }));
    void storageRepository.saveBookmark(item);
    scheduleLaptopSync(get);
    return item;
  },

  updateBookmark: (bookmarkId, patch) => {
    const now = new Date().toISOString();
    let updated: BookmarkItem | null = null;
    set((s) => ({
      bookmarks: s.bookmarks.map((b) => {
        if (b.id !== bookmarkId) return b;
        updated = { ...b, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveBookmark(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteBookmark: (bookmarkId) => {
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== bookmarkId) }));
    void storageRepository.deleteBookmark(bookmarkId);
    scheduleLaptopSync(get);
  },

  addHabit: (input) => {
    const now = new Date().toISOString();
    const habit: HabitItem = {
      id: createId('hab'),
      title: input.title.trim() || 'New Habit',
      description: input.description?.trim() ?? '',
      color: input.color ?? '#E59600',
      targetPerWeek: Math.min(7, Math.max(1, input.targetPerWeek ?? 7)),
      completedDates: [],
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ habits: [...s.habits, habit] }));
    void storageRepository.saveHabit(habit);
    scheduleLaptopSync(get);
    return habit;
  },

  updateHabit: (habitId, patch) => {
    const now = new Date().toISOString();
    let updated: HabitItem | null = null;
    set((s) => ({
      habits: s.habits.map((h) => {
        if (h.id !== habitId) return h;
        updated = { ...h, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveHabit(updated);
      scheduleLaptopSync(get);
    }
  },

  toggleHabitDate: (habitId, dateKey) => {
    const habit = get().habits.find((h) => h.id === habitId);
    if (!habit) return;
    const exists = habit.completedDates.includes(dateKey);
    const nextDates = exists
      ? habit.completedDates.filter((d) => d !== dateKey)
      : [...habit.completedDates, dateKey].sort();
    get().updateHabit(habitId, { completedDates: nextDates });
  },

  deleteHabit: (habitId) => {
    set((s) => ({ habits: s.habits.filter((h) => h.id !== habitId) }));
    void storageRepository.deleteHabit(habitId);
    scheduleLaptopSync(get);
  },

  addCountdown: (input) => {
    const now = new Date().toISOString();
    const item: CountdownItem = {
      id: createId('cd'),
      title: input.title.trim() || 'Important Date',
      targetDate: input.targetDate,
      targetTime: input.targetTime ?? null,
      category: input.category?.trim() || 'General',
      color: input.color ?? '#E59600',
      notes: input.notes?.trim() ?? '',
      pinned: Boolean(input.pinned),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ countdowns: [...s.countdowns, item] }));
    void storageRepository.saveCountdown(item);
    scheduleLaptopSync(get);
    return item;
  },

  updateCountdown: (countdownId, patch) => {
    const now = new Date().toISOString();
    let updated: CountdownItem | null = null;
    set((s) => ({
      countdowns: s.countdowns.map((c) => {
        if (c.id !== countdownId) return c;
        updated = { ...c, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveCountdown(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteCountdown: (countdownId) => {
    set((s) => ({ countdowns: s.countdowns.filter((c) => c.id !== countdownId) }));
    void storageRepository.deleteCountdown(countdownId);
    scheduleLaptopSync(get);
  },

  addExpense: (input) => {
    const now = new Date().toISOString();
    const item: ExpenseItem = {
      id: createId('exp'),
      title: input.title.trim() || 'Transaction',
      amount: Math.max(0, Number(input.amount) || 0),
      type: input.type ?? 'expense',
      category: input.category?.trim() || (input.type === 'income' ? 'Salary' : 'General'),
      date: input.date || now.slice(0, 10),
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ expenses: [item, ...s.expenses] }));
    void storageRepository.saveExpense(item);
    scheduleLaptopSync(get);
    return item;
  },

  updateExpense: (expenseId, patch) => {
    const now = new Date().toISOString();
    let updated: ExpenseItem | null = null;
    set((s) => ({
      expenses: s.expenses.map((e) => {
        if (e.id !== expenseId) return e;
        updated = { ...e, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveExpense(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteExpense: (expenseId) => {
    set((s) => ({ expenses: s.expenses.filter((e) => e.id !== expenseId) }));
    void storageRepository.deleteExpense(expenseId);
    scheduleLaptopSync(get);
  },

  addWhiteboard: (title = 'Untitled Board') => {
    const now = new Date().toISOString();
    const doc: WhiteboardDoc = {
      id: createId('wb'),
      title: title.trim() || 'Untitled Board',
      strokes: [],
      textNotes: [],
      sideNotes: '',
      background: 'dots',
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ whiteboards: [doc, ...s.whiteboards] }));
    void storageRepository.saveWhiteboard(doc);
    scheduleLaptopSync(get);
    return doc;
  },

  updateWhiteboard: (boardId, patch) => {
    const now = new Date().toISOString();
    let updated: WhiteboardDoc | null = null;
    set((s) => ({
      whiteboards: s.whiteboards.map((w) => {
        if (w.id !== boardId) return w;
        updated = { ...w, ...patch, updatedAt: now };
        return updated;
      }),
    }));
    if (updated) {
      void storageRepository.saveWhiteboard(updated);
      scheduleLaptopSync(get);
    }
  },

  deleteWhiteboard: (boardId) => {
    set((s) => ({ whiteboards: s.whiteboards.filter((w) => w.id !== boardId) }));
    void storageRepository.deleteWhiteboard(boardId);
    scheduleLaptopSync(get);
  },

  startTimer: () => {
    set((s) => ({ timer: startTimerState(s.timer) }));
  },

  pauseTimer: () => {
    set((s) => ({ timer: pauseTimerState(s.timer) }));
  },

  resetTimer: () => {
    set((s) => {
      const totalMs = getPhaseDurationMs(s.timer.phase, s.settings);
      return {
        timer: {
          ...s.timer,
          status: 'idle',
          endTimeMs: null,
          remainingMs: totalMs,
          totalMs,
          sessionStartedAt: null,
        },
      };
    });
  },

  setTimerPhase: (phase) => {
    set((s) => {
      const totalMs = getPhaseDurationMs(phase, s.settings);
      return {
        timer: {
          ...s.timer,
          phase,
          status: 'idle',
          endTimeMs: null,
          remainingMs: totalMs,
          totalMs,
          sessionStartedAt: null,
        },
      };
    });
  },

  setLinkedTask: (taskId) => {
    set((s) => ({ timer: { ...s.timer, linkedTaskId: taskId } }));
  },

  setTimerSessionNote: (note) => {
    set({ timerSessionNote: note });
  },

  deleteSession: (sessionId) => {
    set((s) => ({ sessions: s.sessions.filter((sess) => sess.id !== sessionId) }));
    void storageRepository.deleteSession(sessionId);
    scheduleLaptopSync(get);
  },

  logPartialAndResetTimer: () => {
    const state = get();
    const remaining = computeRemainingMs(state.timer);
    const elapsedSeconds = Math.floor((state.timer.totalMs - remaining) / 1000);
    if (state.timer.phase === 'focus' && elapsedSeconds >= 60) {
      const nowIso = new Date().toISOString();
      const linkedTask = state.timer.linkedTaskId
        ? state.tasks.find((t) => t.id === state.timer.linkedTaskId)
        : null;
      const trimmedNote = state.timerSessionNote.trim();
      const session: PomodoroSession = {
        id: createId('sess'),
        taskId: linkedTask?.id ?? null,
        taskTitle: linkedTask?.title ?? null,
        phase: 'focus',
        plannedMinutes: Math.round(state.timer.totalMs / 60000),
        actualSeconds: elapsedSeconds,
        completed: false,
        startedAt: state.timer.sessionStartedAt ?? nowIso,
        endedAt: nowIso,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };

      if (linkedTask) {
        const updatedTask: Task = {
          ...linkedTask,
          timeSpentSeconds: linkedTask.timeSpentSeconds + elapsedSeconds,
          updatedAt: nowIso,
        };
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
        }));
        void storageRepository.saveTask(updatedTask);
      }

      set((s) => ({
        sessions: [session, ...s.sessions],
        timerSessionNote: '',
      }));
      void storageRepository.saveSession(session);
      scheduleLaptopSync(get);
    }
    get().resetTimer();
  },

  skipTimerPhase: () => {
    const state = get();
    const { nextPhase, nextCompletedFocusCycles } = getNextPhase(
      state.timer.phase,
      state.timer.completedFocusCycles,
      state.settings.cyclesBeforeLongBreak,
    );
    const nextTotal = getPhaseDurationMs(nextPhase, state.settings);
    set({
      timer: {
        ...state.timer,
        phase: nextPhase,
        status: 'idle',
        completedFocusCycles: nextCompletedFocusCycles,
        endTimeMs: null,
        remainingMs: nextTotal,
        totalMs: nextTotal,
        sessionStartedAt: null,
      },
    });
  },

  tickTimer: () => {
    const state = get();
    if (state.timer.status !== 'running') return;
    const remaining = computeRemainingMs(state.timer);
    if (remaining > 0) return;

    const nowIso = new Date().toISOString();
    const plannedMinutes = Math.round(state.timer.totalMs / 60000);
    const actualSeconds = Math.round(state.timer.totalMs / 1000);
    const linkedTask = state.timer.linkedTaskId
      ? state.tasks.find((t) => t.id === state.timer.linkedTaskId)
      : null;

    const trimmedNote = state.timerSessionNote.trim();
    const session: PomodoroSession = {
      id: createId('sess'),
      taskId: linkedTask?.id ?? null,
      taskTitle: linkedTask?.title ?? null,
      phase: state.timer.phase,
      plannedMinutes,
      actualSeconds,
      completed: true,
      startedAt: state.timer.sessionStartedAt ?? nowIso,
      endedAt: nowIso,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };

    if (linkedTask && state.timer.phase === 'focus') {
      const updatedTask: Task = {
        ...linkedTask,
        timeSpentSeconds: linkedTask.timeSpentSeconds + actualSeconds,
        updatedAt: nowIso,
      };
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
      }));
      void storageRepository.saveTask(updatedTask);
    }

    if (state.settings.soundEnabled) {
      playCompletionChime();
    }

    if (
      state.settings.notificationsEnabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      const label =
        state.timer.phase === 'focus'
          ? 'Focus session complete! Time for a break.'
          : 'Break finished! Ready to focus.';
      try {
        new Notification('prodwok Pomodoro', { body: label });
      } catch {
        // Ignore notification errors in restricted contexts
      }
    }

    const { nextPhase, nextCompletedFocusCycles } = getNextPhase(
      state.timer.phase,
      state.timer.completedFocusCycles,
      state.settings.cyclesBeforeLongBreak,
    );
    const nextTotal = getPhaseDurationMs(nextPhase, state.settings);
    const shouldAutoStart =
      (nextPhase !== 'focus' && Boolean(state.settings.autoStartBreaks)) ||
      (nextPhase === 'focus' && Boolean(state.settings.autoStartFocus));

    const baseNextTimer: TimerRuntimeState = {
      ...state.timer,
      phase: nextPhase,
      status: 'idle',
      completedFocusCycles: nextCompletedFocusCycles,
      endTimeMs: null,
      remainingMs: nextTotal,
      totalMs: nextTotal,
      sessionStartedAt: null,
    };

    set((s) => ({
      sessions: [session, ...s.sessions],
      timerSessionNote: state.timer.phase === 'focus' ? '' : s.timerSessionNote,
      timer: shouldAutoStart ? startTimerState(baseNextTimer) : baseNextTimer,
    }));

    void storageRepository.saveSession(session);
    scheduleLaptopSync(get);
  },

  updateSettings: (patch) => {
    const nextSettings: UserSettings = { ...get().settings, ...patch, id: 'default' };
    set((s) => {
      const nextTimer =
        s.timer.status === 'idle'
          ? {
              ...s.timer,
              totalMs: getPhaseDurationMs(s.timer.phase, nextSettings),
              remainingMs: getPhaseDurationMs(s.timer.phase, nextSettings),
            }
          : s.timer;
      return { settings: nextSettings, timer: nextTimer };
    });
    void storageRepository.saveSettings(nextSettings);
    scheduleLaptopSync(get);
  },

  addCustomFilter: (preset) => {
    const nextFilter: CustomFilterPreset = { ...preset, id: createId('filter') };
    get().updateSettings({
      customFilters: [...get().settings.customFilters, nextFilter],
    });
  },

  deleteCustomFilter: (filterId) => {
    get().updateSettings({
      customFilters: get().settings.customFilters.filter((f) => f.id !== filterId),
    });
  },

  buildSnapshot: () => {
    const s = get();
    return {
      version: 1,
      workspaceName: s.folderName ?? s.settings.workspaceName,
      exportedAt: new Date().toISOString(),
      tasks: s.tasks,
      boards: s.boards,
      columns: s.columns,
      tags: s.tags,
      sessions: s.sessions,
      notes: s.notes,
      quickNotes: s.quickNotes,
      plans: s.plans,
      journalEntries: s.journalEntries,
      bookmarks: s.bookmarks,
      habits: s.habits,
      countdowns: s.countdowns,
      expenses: s.expenses,
      whiteboards: s.whiteboards,
      settings: s.settings,
    };
  },

  importSnapshot: async (snapshot) => {
    await storageRepository.replaceSnapshot(snapshot);
    set(applySnapshotToState(snapshot));
    await get().flushLaptopSync();
  },
}));
