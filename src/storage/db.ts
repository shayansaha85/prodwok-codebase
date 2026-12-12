import Dexie, { type Table } from 'dexie';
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
} from '@/types/models';

export interface MetaRecord {
  key: string;
  value: unknown;
}

export class FocusHubDB extends Dexie {
  tasks!: Table<Task, string>;
  boards!: Table<Board, string>;
  columns!: Table<Column, string>;
  tags!: Table<Tag, string>;
  sessions!: Table<PomodoroSession, string>;
  notes!: Table<Note, string>;
  quickNotes!: Table<SimpleNote, string>;
  plans!: Table<CalendarPlan, string>;
  journalEntries!: Table<JournalEntry, string>;
  bookmarks!: Table<BookmarkItem, string>;
  habits!: Table<HabitItem, string>;
  countdowns!: Table<CountdownItem, string>;
  expenses!: Table<ExpenseItem, string>;
  whiteboards!: Table<WhiteboardDoc, string>;
  settings!: Table<UserSettings, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('FocusHubDB');
    this.version(1).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      settings: 'id',
      meta: 'key',
    });
    this.version(2).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      settings: 'id',
      meta: 'key',
    });
    this.version(3).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      settings: 'id',
      meta: 'key',
    });
    this.version(4).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      journalEntries: 'id, date, updatedAt',
      bookmarks: 'id, read, favorite, category, createdAt',
      mindMaps: 'id, updatedAt',
      settings: 'id',
      meta: 'key',
    });
    this.version(5).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      journalEntries: 'id, date, updatedAt',
      bookmarks: 'id, read, favorite, category, createdAt',
      mindMaps: null,
      settings: 'id',
      meta: 'key',
    });
    this.version(6).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      journalEntries: 'id, date, updatedAt',
      bookmarks: 'id, read, favorite, category, createdAt',
      habits: 'id, updatedAt',
      countdowns: 'id, targetDate, pinned',
      settings: 'id',
      meta: 'key',
    });
    this.version(7).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      journalEntries: 'id, date, updatedAt',
      bookmarks: 'id, read, favorite, category, createdAt',
      habits: 'id, updatedAt',
      countdowns: 'id, targetDate, pinned',
      expenses: 'id, date, type, category',
      settings: 'id',
      meta: 'key',
    });
    this.version(8).stores({
      tasks: 'id, completed, dueDate, priority, boardId, columnId, linkedNoteId, createdAt',
      boards: 'id, name',
      columns: 'id, boardId, order',
      tags: 'id, name',
      sessions: 'id, taskId, phase, startedAt',
      notes: 'id, dateTime, linkedBoardId, updatedAt',
      quickNotes: 'id, pinned, updatedAt',
      plans: 'id, date, linkedTaskId, linkedNoteId, linkedBoardId',
      journalEntries: 'id, date, updatedAt',
      bookmarks: 'id, read, favorite, category, createdAt',
      habits: 'id, updatedAt',
      countdowns: 'id, targetDate, pinned',
      expenses: 'id, date, type, category',
      whiteboards: 'id, updatedAt',
      settings: 'id',
      meta: 'key',
    });
  }
}

export const db = new FocusHubDB();
