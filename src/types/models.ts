export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type RecurrenceRule = 'none' | 'daily' | 'weekly' | 'monthly';

export type ThemeMode = 'light' | 'dark' | 'system';

export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';

export type AppRoute =
  | 'dashboard'
  | 'todo'
  | 'timer'
  | 'kanban'
  | 'calendar'
  | 'habits'
  | 'countdowns'
  | 'expenses'
  | 'journal'
  | 'quicknotes'
  | 'notes'
  | 'bookmarks'
  | 'tools'
  | 'whiteboard'
  | 'settings';

export type EisenhowerQuadrant = 'do' | 'schedule' | 'delegate' | 'eliminate';

export type SwimlaneMode = 'none' | 'priority' | 'tag';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface AttachmentLink {
  id: string;
  label: string;
  url: string;
}

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

/**
 * Single source of truth shared by both To-Do List and Kanban Board views.
 */
export interface Task {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  completedAt: string | null;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  priority: Priority;
  tags: string[]; // Tag IDs or tag names normalized via Tag store
  subtasks: Subtask[];
  recurring: RecurrenceRule;
  // Kanban & collaboration fields
  boardId: string;
  columnId: string;
  order: number;
  assignee: string;
  attachments: AttachmentLink[];
  comments: TaskComment[];
  // Cross-module links & time tracking
  linkedNoteId: string | null;
  timeSpentSeconds: number;
  eisenhowerQuadrant?: EisenhowerQuadrant | null;
  createdAt: string;
  updatedAt: string;
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  order: number;
  wipLimit: number | null;
  isDoneColumn?: boolean;
  shade?: KanbanShade;
}

export type KanbanShade = 'neutral' | 'blue' | 'mint' | 'amber' | 'lavender' | 'rose' | string;

export interface Board {
  id: string;
  name: string;
  description: string;
  shade?: KanbanShade;
  createdAt: string;
  updatedAt: string;
}

export interface PomodoroSession {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  phase: PomodoroPhase;
  plannedMinutes: number;
  actualSeconds: number;
  completed: boolean;
  startedAt: string;
  endedAt: string;
  note?: string;
}

export interface Note {
  id: string;
  title: string;
  dateTime: string; // ISO string for meeting date/time
  attendees: string[];
  contentJson: Record<string, unknown>; // TipTap JSON document
  plainText: string; // Full-text search cache
  tags: string[];
  linkedBoardId: string | null;
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SimpleNote {
  id: string;
  heading: string;
  body: string;
  contentJson?: Record<string, unknown>;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarPlan {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  allDay?: boolean;
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  notes: string;
  color: string;
  linkedTaskId: string | null;
  linkedBoardId: string | null;
  linkedNoteId: string | null;
  linkedQuickNoteId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type JournalMood = 'great' | 'good' | 'neutral' | 'low' | 'stressed';

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mood: JournalMood;
  dailyIntention: string;
  gratitude: string;
  brainDump: string;
  highlights: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookmarkItem {
  id: string;
  url: string;
  title: string;
  notes: string;
  category: string;
  tags: string[];
  read: boolean;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitItem {
  id: string;
  title: string;
  description: string;
  color: string;
  targetPerWeek: number; // 1..7
  completedDates: string[]; // YYYY-MM-DD[]
  createdAt: string;
  updatedAt: string;
}

export interface CountdownItem {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
  targetTime: string | null; // HH:mm
  category: string;
  color: string;
  notes: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseType = 'expense' | 'income';

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  type: ExpenseType;
  category: string;
  date: string; // YYYY-MM-DD
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardStroke {
  id: string;
  tool: 'pen' | 'highlighter' | 'line' | 'rect' | 'circle';
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

export interface WhiteboardTextNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  bgColor: string;
}

export interface WhiteboardDoc {
  id: string;
  title: string;
  strokes: WhiteboardStroke[];
  textNotes: WhiteboardTextNote[];
  sideNotes: string;
  background?: 'dots' | 'grid' | 'blank';
  createdAt: string;
  updatedAt: string;
}

export interface CustomFilterPreset {
  id: string;
  name: string;
  priority: Priority | 'all';
  tagId: string | 'all';
  dueFilter: 'all' | 'today' | 'upcoming' | 'overdue' | 'no_date';
}

export interface UserSettings {
  id: string; // 'default'
  theme: ThemeMode;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  autoStartBreaks?: boolean;
  autoStartFocus?: boolean;
  dailyFocusGoalMinutes?: number;
  monthlyBudget?: number;
  currencySymbol?: string;
  defaultBoardId: string;
  workspaceName: string;
  customFilters: CustomFilterPreset[];
}

export interface WorkspaceSnapshot {
  version: number;
  workspaceName: string;
  exportedAt: string;
  tasks: Task[];
  boards: Board[];
  columns: Column[];
  tags: Tag[];
  sessions: PomodoroSession[];
  notes: Note[];
  quickNotes?: SimpleNote[];
  plans?: CalendarPlan[];
  journalEntries?: JournalEntry[];
  bookmarks?: BookmarkItem[];
  habits?: HabitItem[];
  countdowns?: CountdownItem[];
  expenses?: ExpenseItem[];
  whiteboards?: WhiteboardDoc[];
  settings: UserSettings;
}
