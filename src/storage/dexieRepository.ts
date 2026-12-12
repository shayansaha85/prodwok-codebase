import { db } from './db';
import type { StorageRepository } from './repository';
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
import { addDaysToDateKey, toLocalDateKey } from '@/lib/utils';

export function createDefaultSettings(defaultBoardId = 'board_personal', workspaceName = 'My Workspace'): UserSettings {
  return {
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
    defaultBoardId,
    workspaceName,
    customFilters: [
      {
        id: 'filter_high_focus',
        name: 'High Priority',
        priority: 'high',
        tagId: 'all',
        dueFilter: 'all',
      },
    ],
  };
}

export function createStarterSnapshot(workspaceName = 'My Workspace'): WorkspaceSnapshot {
  const now = new Date().toISOString();
  const today = toLocalDateKey();
  const tomorrow = addDaysToDateKey(today, 1);

  const defaultBoard: Board = {
    id: 'board_personal',
    name: 'Product & Focus',
    description: 'Primary workspace board synced with your To-Do list',
    createdAt: now,
    updatedAt: now,
  };

  const columns: Column[] = [
    { id: 'col_backlog', boardId: defaultBoard.id, title: 'Backlog', order: 0, wipLimit: null, shade: 'neutral' },
    { id: 'col_todo', boardId: defaultBoard.id, title: 'To Do', order: 1, wipLimit: 6, shade: 'blue' },
    { id: 'col_inprogress', boardId: defaultBoard.id, title: 'In Progress', order: 2, wipLimit: 3, shade: 'amber' },
    { id: 'col_review', boardId: defaultBoard.id, title: 'Review', order: 3, wipLimit: 3, shade: 'lavender' },
    { id: 'col_done', boardId: defaultBoard.id, title: 'Done', order: 4, wipLimit: null, isDoneColumn: true, shade: 'mint' },
  ];

  const tags: Tag[] = [
    { id: 'tag_work', name: 'work', color: '#E59600' },
    { id: 'tag_deep', name: 'deep-work', color: '#5856D6' },
    { id: 'tag_planning', name: 'planning', color: '#34C759' },
  ];

  const tasks: Task[] = [
    {
      id: 'task_welcome_1',
      title: 'Plan today’s top 3 priorities',
      description: 'Review your schedule and pick the most important deliverables.',
      completed: false,
      completedAt: null,
      dueDate: today,
      dueTime: '10:00',
      priority: 'high',
      tags: ['tag_planning'],
      subtasks: [
        { id: 'sub_1', title: 'Check overdue items', completed: true },
        { id: 'sub_2', title: 'Block 25m focus sprint', completed: false },
      ],
      recurring: 'daily',
      boardId: defaultBoard.id,
      columnId: 'col_todo',
      order: 0,
      assignee: 'You',
      attachments: [],
      comments: [],
      linkedNoteId: 'note_kickoff',
      timeSpentSeconds: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_welcome_2',
      title: 'Run a 25-minute deep focus Pomodoro',
      description: 'Link this task in the Pomodoro Timer to log focus time automatically.',
      completed: false,
      completedAt: null,
      dueDate: today,
      dueTime: '14:00',
      priority: 'medium',
      tags: ['tag_deep'],
      subtasks: [],
      recurring: 'none',
      boardId: defaultBoard.id,
      columnId: 'col_inprogress',
      order: 0,
      assignee: 'You',
      attachments: [],
      comments: [],
      linkedNoteId: null,
      timeSpentSeconds: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task_welcome_3',
      title: 'Prepare weekly sync agenda',
      description: 'Outline blockers, decisions needed, and next steps.',
      completed: false,
      completedAt: null,
      dueDate: tomorrow,
      dueTime: '16:00',
      priority: 'low',
      tags: ['tag_work'],
      subtasks: [],
      recurring: 'weekly',
      boardId: defaultBoard.id,
      columnId: 'col_backlog',
      order: 0,
      assignee: 'You',
      attachments: [],
      comments: [],
      linkedNoteId: null,
      timeSpentSeconds: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const sessions: PomodoroSession[] = [];

  const notes: Note[] = [
    {
      id: 'note_kickoff',
      title: 'Weekly Focus Kickoff',
      dateTime: now.slice(0, 16),
      attendees: ['You', 'Design', 'Engineering'],
      contentJson: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Agenda' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Align on weekly deliverables and focus blocks' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Review Kanban WIP limits' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Discussion' }] },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Keep In Progress limited to 3 items to reduce context switching.' }],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Decisions' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Use 25m focus sprints before checking messages' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action Items' }] },
          {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Share sprint summary by Friday 4pm' }] }],
              },
            ],
          },
        ],
      },
      plainText:
        'Agenda Align on weekly deliverables and focus blocks Review Kanban WIP limits Discussion Keep In Progress limited to 3 items to reduce context switching. Decisions Use 25m focus sprints before checking messages Action Items Share sprint summary by Friday 4pm',
      tags: ['tag_planning'],
      linkedBoardId: defaultBoard.id,
      linkedTaskIds: ['task_welcome_1'],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const quickNotes: SimpleNote[] = [
    {
      id: 'qnote_welcome',
      heading: 'Quick Scratchpad',
      body: 'Jot down thoughts, ideas, or daily reminders here — everything saves straight to your workspace.',
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const plans: CalendarPlan[] = [
    {
      id: 'plan_seed_1',
      title: 'Deep Focus & Weekly Review',
      date: today,
      startTime: '10:00',
      endTime: '11:30',
      notes: 'Review Kanban priorities and run two Pomodoro focus sprints.',
      color: '#E59600',
      linkedTaskId: 'task_welcome_1',
      linkedBoardId: defaultBoard.id,
      linkedNoteId: 'note_kickoff',
      linkedQuickNoteId: 'qnote_welcome',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const journalEntries: JournalEntry[] = [
    {
      id: 'journal_seed_today',
      date: today,
      mood: 'good',
      dailyIntention: 'Finish top priorities calmly with focused blocks and fewer context switches.',
      gratitude: 'Quiet morning desk time and clear momentum.',
      brainDump: 'Capture stray thoughts here so they do not interrupt deep focus...',
      highlights: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const bookmarks: BookmarkItem[] = [
    {
      id: 'bm_seed_1',
      url: 'https://pomofocus.io',
      title: 'Pomodoro Technique Guide',
      notes: 'Quick reference for structured 25/5 deep-work intervals.',
      category: 'Focus',
      tags: ['productivity', 'deep-work'],
      read: false,
      favorite: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const habits: HabitItem[] = [
    {
      id: 'habit_seed_1',
      title: '25m Deep Focus',
      description: 'Complete at least one distraction-free focus sprint.',
      color: '#E59600',
      targetPerWeek: 5,
      completedDates: [today],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_seed_2',
      title: 'Evening Walk / Stretch',
      description: 'Move for 20 minutes away from screens.',
      color: '#34C759',
      targetPerWeek: 7,
      completedDates: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const nextMonthKey = addDaysToDateKey(today, 14);
  const countdowns: CountdownItem[] = [
    {
      id: 'cd_seed_1',
      title: 'Sprint Milestone Review',
      targetDate: nextMonthKey,
      targetTime: '17:00',
      category: 'Deadline',
      color: '#E59600',
      notes: 'Keep priorities tight and ship clean.',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const expenses: ExpenseItem[] = [
    {
      id: 'exp_seed_1',
      title: 'Weekly Groceries',
      amount: 1450,
      type: 'expense',
      category: 'Groceries',
      date: today,
      notes: 'Fresh produce and pantry staples',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'exp_seed_2',
      title: 'Coffee & Workspace',
      amount: 280,
      type: 'expense',
      category: 'Food & Dining',
      date: today,
      notes: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const whiteboards: WhiteboardDoc[] = [
    {
      id: 'wb_seed_1',
      title: 'Quick Sketchpad',
      strokes: [],
      textNotes: [
        {
          id: 'wbn_seed_1',
          x: 60,
          y: 60,
          text: 'Draw ideas with your mouse or double-click to edit notes!',
          color: '#1e293b',
          bgColor: '#fef3c7',
        },
      ],
      sideNotes: '',
      background: 'dots',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    version: 1,
    workspaceName,
    exportedAt: now,
    tasks,
    boards: [defaultBoard],
    columns,
    tags,
    sessions,
    notes,
    quickNotes,
    plans,
    journalEntries,
    bookmarks,
    habits,
    countdowns,
    expenses,
    whiteboards,
    settings: createDefaultSettings(defaultBoard.id, workspaceName),
  };
}

export class DexieStorageRepository implements StorageRepository {
  async loadSnapshot(): Promise<WorkspaceSnapshot> {
    const [tasks, boards, columns, tags, sessions, notes, quickNotes, plans, journalEntries, bookmarks, habits, countdowns, expenses, whiteboards, settingsList] =
      await Promise.all([
        db.tasks.toArray(),
        db.boards.toArray(),
        db.columns.toArray(),
        db.tags.toArray(),
        db.sessions.toArray(),
        db.notes.toArray(),
        db.quickNotes.toArray(),
        db.plans.toArray(),
        db.journalEntries.toArray(),
        db.bookmarks.toArray(),
        db.habits.toArray(),
        db.countdowns.toArray(),
        db.expenses.toArray(),
        db.whiteboards.toArray(),
        db.settings.toArray(),
      ]);

    if (boards.length === 0 && tasks.length === 0 && notes.length === 0 && settingsList.length === 0) {
      const starter = createStarterSnapshot();
      await this.replaceSnapshot(starter);
      return starter;
    }

    const hadFakeSeed = sessions.some((s) => s.id === 'sess_seed_1');
    if (hadFakeSeed) {
      await db.sessions.delete('sess_seed_1');
    }

    const defaultBoardId = boards[0]?.id ?? 'board_personal';
    const settings = settingsList[0] ?? createDefaultSettings(defaultBoardId);

    return {
      version: 1,
      workspaceName: settings.workspaceName || 'My Workspace',
      exportedAt: new Date().toISOString(),
      tasks,
      boards,
      columns: columns.sort((a, b) => a.order - b.order),
      tags,
      sessions: hadFakeSeed ? sessions.filter((s) => s.id !== 'sess_seed_1') : sessions,
      notes,
      quickNotes,
      plans,
      journalEntries,
      bookmarks,
      habits,
      countdowns,
      expenses,
      whiteboards,
      settings,
    };
  }

  async replaceSnapshot(snapshot: WorkspaceSnapshot): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.tasks,
        db.boards,
        db.columns,
        db.tags,
        db.sessions,
        db.notes,
        db.quickNotes,
        db.plans,
        db.journalEntries,
        db.bookmarks,
        db.habits,
        db.countdowns,
        db.expenses,
        db.whiteboards,
        db.settings,
      ],
      async () => {
        await Promise.all([
          db.tasks.clear(),
          db.boards.clear(),
          db.columns.clear(),
          db.tags.clear(),
          db.sessions.clear(),
          db.notes.clear(),
          db.quickNotes.clear(),
          db.plans.clear(),
          db.journalEntries.clear(),
          db.bookmarks.clear(),
          db.habits.clear(),
          db.countdowns.clear(),
          db.expenses.clear(),
          db.whiteboards.clear(),
          db.settings.clear(),
        ]);
        if (snapshot.tasks.length) await db.tasks.bulkPut(snapshot.tasks);
        if (snapshot.boards.length) await db.boards.bulkPut(snapshot.boards);
        if (snapshot.columns.length) await db.columns.bulkPut(snapshot.columns);
        if (snapshot.tags.length) await db.tags.bulkPut(snapshot.tags);
        if (snapshot.sessions.length) await db.sessions.bulkPut(snapshot.sessions);
        if (snapshot.notes.length) await db.notes.bulkPut(snapshot.notes);
        if (snapshot.quickNotes?.length) await db.quickNotes.bulkPut(snapshot.quickNotes);
        if (snapshot.plans?.length) await db.plans.bulkPut(snapshot.plans);
        if (snapshot.journalEntries?.length) await db.journalEntries.bulkPut(snapshot.journalEntries);
        if (snapshot.bookmarks?.length) await db.bookmarks.bulkPut(snapshot.bookmarks);
        if (snapshot.habits?.length) await db.habits.bulkPut(snapshot.habits);
        if (snapshot.countdowns?.length) await db.countdowns.bulkPut(snapshot.countdowns);
        if (snapshot.expenses?.length) await db.expenses.bulkPut(snapshot.expenses);
        if (snapshot.whiteboards?.length) await db.whiteboards.bulkPut(snapshot.whiteboards);
        await db.settings.put({ ...snapshot.settings, id: 'default' });
      },
    );
  }

  async saveTask(task: Task): Promise<void> {
    await db.tasks.put(task);
  }

  async deleteTask(taskId: string): Promise<void> {
    await db.tasks.delete(taskId);
  }

  async saveBoard(board: Board): Promise<void> {
    await db.boards.put(board);
  }

  async deleteBoard(boardId: string): Promise<void> {
    await db.transaction('rw', [db.boards, db.columns, db.tasks], async () => {
      await db.boards.delete(boardId);
      await db.columns.where('boardId').equals(boardId).delete();
      await db.tasks.where('boardId').equals(boardId).delete();
    });
  }

  async saveColumn(column: Column): Promise<void> {
    await db.columns.put(column);
  }

  async saveColumns(columns: Column[]): Promise<void> {
    await db.columns.bulkPut(columns);
  }

  async deleteColumn(columnId: string): Promise<void> {
    await db.columns.delete(columnId);
  }

  async saveTag(tag: Tag): Promise<void> {
    await db.tags.put(tag);
  }

  async deleteTag(tagId: string): Promise<void> {
    await db.tags.delete(tagId);
  }

  async saveSession(session: PomodoroSession): Promise<void> {
    await db.sessions.put(session);
  }

  async deleteSession(sessionId: string): Promise<void> {
    await db.sessions.delete(sessionId);
  }

  async saveNote(note: Note): Promise<void> {
    await db.notes.put(note);
  }

  async deleteNote(noteId: string): Promise<void> {
    await db.notes.delete(noteId);
  }

  async saveQuickNote(note: SimpleNote): Promise<void> {
    await db.quickNotes.put(note);
  }

  async deleteQuickNote(noteId: string): Promise<void> {
    await db.quickNotes.delete(noteId);
  }

  async savePlan(plan: CalendarPlan): Promise<void> {
    await db.plans.put(plan);
  }

  async deletePlan(planId: string): Promise<void> {
    await db.plans.delete(planId);
  }

  async saveJournalEntry(entry: JournalEntry): Promise<void> {
    await db.journalEntries.put(entry);
  }

  async deleteJournalEntry(entryId: string): Promise<void> {
    await db.journalEntries.delete(entryId);
  }

  async saveBookmark(bookmark: BookmarkItem): Promise<void> {
    await db.bookmarks.put(bookmark);
  }

  async deleteBookmark(bookmarkId: string): Promise<void> {
    await db.bookmarks.delete(bookmarkId);
  }

  async saveHabit(habit: HabitItem): Promise<void> {
    await db.habits.put(habit);
  }

  async deleteHabit(habitId: string): Promise<void> {
    await db.habits.delete(habitId);
  }

  async saveCountdown(countdown: CountdownItem): Promise<void> {
    await db.countdowns.put(countdown);
  }

  async deleteCountdown(countdownId: string): Promise<void> {
    await db.countdowns.delete(countdownId);
  }

  async saveExpense(expense: ExpenseItem): Promise<void> {
    await db.expenses.put(expense);
  }

  async deleteExpense(expenseId: string): Promise<void> {
    await db.expenses.delete(expenseId);
  }

  async saveWhiteboard(board: WhiteboardDoc): Promise<void> {
    await db.whiteboards.put(board);
  }

  async deleteWhiteboard(boardId: string): Promise<void> {
    await db.whiteboards.delete(boardId);
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await db.settings.put({ ...settings, id: 'default' });
  }
}

export const storageRepository = new DexieStorageRepository();
