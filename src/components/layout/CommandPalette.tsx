import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Flame,
  Hourglass,
  Kanban,
  LayoutDashboard,
  PenTool,
  Play,
  Pause,
  Plus,
  Search,
  Settings,
  StickyNote,
  SunMoon,
  Timer,
  Wallet,
  Wrench,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useAppStore } from '@/store/useAppStore';
import type { AppRoute } from '@/types/models';
import { formatShortDate } from '@/lib/utils';

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setRoute = useAppStore((s) => s.setRoute);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const setActiveNoteId = useAppStore((s) => s.setActiveNoteId);
  const setActiveQuickNoteId = useAppStore((s) => s.setActiveQuickNoteId);
  const setActiveBoardId = useAppStore((s) => s.setActiveBoardId);
  const addTask = useAppStore((s) => s.addTask);
  const addNote = useAppStore((s) => s.addNote);
  const addQuickNote = useAppStore((s) => s.addQuickNote);
  const addPlan = useAppStore((s) => s.addPlan);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const tasks = useAppStore((s) => s.tasks);
  const notes = useAppStore((s) => s.notes);
  const quickNotes = useAppStore((s) => s.quickNotes);
  const plans = useAppStore((s) => s.plans);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const habits = useAppStore((s) => s.habits);
  const countdowns = useAppStore((s) => s.countdowns);
  const expenses = useAppStore((s) => s.expenses);
  const whiteboards = useAppStore((s) => s.whiteboards);
  const boards = useAppStore((s) => s.boards);
  const timerStatus = useAppStore((s) => s.timer.status);
  const theme = useAppStore((s) => s.settings.theme);

  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const q = query.trim().toLowerCase();

  const matchedTasks = useMemo(
    () =>
      tasks
        .filter((t) => !q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
        .slice(0, 6),
    [tasks, q],
  );

  const matchedNotes = useMemo(
    () =>
      notes
        .filter((n) => !q || n.title.toLowerCase().includes(q) || n.plainText.toLowerCase().includes(q))
        .slice(0, 5),
    [notes, q],
  );

  const matchedQuickNotes = useMemo(
    () =>
      quickNotes
        .filter((n) => !q || n.heading.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
        .slice(0, 5),
    [quickNotes, q],
  );

  const matchedBoards = useMemo(
    () => boards.filter((b) => !q || b.name.toLowerCase().includes(q)).slice(0, 4),
    [boards, q],
  );

  const matchedPlans = useMemo(
    () =>
      plans
        .filter((p) => !q || p.title.toLowerCase().includes(q) || p.notes.toLowerCase().includes(q))
        .slice(0, 4),
    [plans, q],
  );

  const matchedBookmarks = useMemo(
    () =>
      bookmarks
        .filter(
          (b) =>
            !q ||
            b.title.toLowerCase().includes(q) ||
            b.url.toLowerCase().includes(q) ||
            b.category.toLowerCase().includes(q),
        )
        .slice(0, 4),
    [bookmarks, q],
  );

  const matchedHabits = useMemo(
    () => habits.filter((h) => !q || h.title.toLowerCase().includes(q)).slice(0, 4),
    [habits, q],
  );

  const matchedCountdowns = useMemo(
    () =>
      countdowns
        .filter((c) => !q || c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
        .slice(0, 4),
    [countdowns, q],
  );

  const matchedExpenses = useMemo(
    () =>
      expenses
        .filter((e) => !q || e.title.toLowerCase().includes(q) || e.category.toLowerCase().includes(q))
        .slice(0, 4),
    [expenses, q],
  );

  const matchedWhiteboards = useMemo(
    () =>
      whiteboards
        .filter((w) => !q || w.title.toLowerCase().includes(q) || w.sideNotes.toLowerCase().includes(q))
        .slice(0, 4),
    [whiteboards, q],
  );

  const go = (route: AppRoute) => {
    setRoute(route);
    setOpen(false);
  };

  const handleQuickCreateTask = () => {
    const title = query.trim() || 'New Task';
    const created = addTask({ title });
    setRoute('todo');
    setEditingTaskId(created.id);
    setOpen(false);
  };

  const handleQuickCreateNote = () => {
    addNote({ title: query.trim() || 'Meeting Note', useTemplate: true });
    setRoute('notes');
    setOpen(false);
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
    updateSettings({ theme: next });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="p-0 overflow-hidden max-w-xl" showClose={false}>
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, notes, boards or run a command…"
            aria-label="Command palette search"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim() && matchedTasks.length === 0 && matchedNotes.length === 0) {
                handleQuickCreateTask();
              }
            }}
          />
          <kbd className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Quick Actions */}
          <div>
            <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Actions
            </p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={handleQuickCreateTask}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                <Plus className="h-4 w-4 text-primary" />
                <span>{query.trim() ? `Create task “${query.trim()}”` : 'Create new task'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  addPlan({
                    title: query.trim() || 'New Plan',
                    date: new Date().toISOString().slice(0, 10),
                  });
                  setRoute('calendar');
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                <CalendarDays className="h-4 w-4 text-primary" />
                <span>{query.trim() ? `New plan “${query.trim()}”` : 'Create calendar plan for today'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  addQuickNote(query.trim());
                  setRoute('quicknotes');
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                <StickyNote className="h-4 w-4 text-primary" />
                <span>{query.trim() ? `New note “${query.trim()}”` : 'New simple note'}</span>
              </button>
              <button
                type="button"
                onClick={handleQuickCreateNote}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                <FileText className="h-4 w-4 text-primary" />
                <span>{query.trim() ? `New meeting note “${query.trim()}”` : 'New meeting note from template'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (timerStatus === 'running') pauseTimer();
                  else startTimer();
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                {timerStatus === 'running' ? (
                  <Pause className="h-4 w-4 text-amber-500" />
                ) : (
                  <Play className="h-4 w-4 text-emerald-500" />
                )}
                <span>{timerStatus === 'running' ? 'Pause Pomodoro timer' : 'Start Pomodoro timer'}</span>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
              >
                <SunMoon className="h-4 w-4 text-muted-foreground" />
                <span>Cycle theme (current: {theme})</span>
              </button>
            </div>
          </div>

          {/* Navigation */}
          {!q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Navigate
              </p>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['dashboard', 'Dashboard', LayoutDashboard],
                    ['todo', 'To-Do List', CheckSquare],
                    ['timer', 'Pomodoro Timer', Timer],
                    ['kanban', 'Kanban Boards', Kanban],
                    ['calendar', 'Calendar & Plans', CalendarDays],
                    ['habits', 'Habit Tracker', Flame],
                    ['countdowns', 'Countdowns', Hourglass],
                    ['expenses', 'Expenses & Budget', Wallet],
                    ['journal', 'Daily Journal', BookOpen],
                    ['quicknotes', 'Notes', StickyNote],
                    ['notes', 'Meeting Notes', FileText],
                    ['bookmarks', 'Read Later', Bookmark],
                    ['whiteboard', 'Whiteboard', PenTool],
                    ['tools', 'Mini Tools', Wrench],
                    ['settings', 'Settings', Settings],
                  ] as const
                ).map(([route, label, Icon]) => (
                  <button
                    key={route}
                    type="button"
                    onClick={() => go(route)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tasks */}
          {matchedTasks.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Tasks & Cards
              </p>
              <div className="space-y-0.5">
                {matchedTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRoute('todo');
                      setEditingTaskId(t.id);
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <span className={t.completed ? 'line-through text-muted-foreground truncate' : 'truncate'}>
                      {t.title}
                    </span>
                    {t.dueDate && (
                      <span className="text-xs text-muted-foreground shrink-0">
                        {formatShortDate(t.dueDate)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Simple Notes */}
          {matchedQuickNotes.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Notes
              </p>
              <div className="space-y-0.5">
                {matchedQuickNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveQuickNoteId(n.id);
                      setRoute('quicknotes');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <StickyNote className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{n.heading.trim() || 'New Note'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bookmarks */}
          {matchedBookmarks.length > 0 && q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Read Later
              </p>
              <div className="space-y-0.5">
                {matchedBookmarks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setRoute('bookmarks');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{b.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Habits */}
          {matchedHabits.length > 0 && q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Habits
              </p>
              <div className="space-y-0.5">
                {matchedHabits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setRoute('habits');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{h.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Countdowns */}
          {matchedCountdowns.length > 0 && q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Countdowns
              </p>
              <div className="space-y-0.5">
                {matchedCountdowns.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setRoute('countdowns');
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Hourglass className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{c.title}</span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatShortDate(c.targetDate)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Expenses */}
          {matchedExpenses.length > 0 && q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Expenses & Budget
              </p>
              <div className="space-y-0.5">
                {matchedExpenses.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => {
                      setRoute('expenses');
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Wallet className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{e.title}</span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {e.category} · {e.date}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Whiteboards */}
          {matchedWhiteboards.length > 0 && q && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Whiteboards
              </p>
              <div className="space-y-0.5">
                {matchedWhiteboards.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setRoute('whiteboard');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <PenTool className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{w.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {matchedNotes.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Meeting Notes
              </p>
              <div className="space-y-0.5">
                {matchedNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveNoteId(n.id);
                      setRoute('notes');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{n.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Calendar Plans */}
          {matchedPlans.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Calendar Plans
              </p>
              <div className="space-y-0.5">
                {matchedPlans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setRoute('calendar');
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">{p.title}</span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatShortDate(p.date)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Kanban Boards */}
          {matchedBoards.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Kanban Boards
              </p>
              <div className="space-y-0.5">
                {matchedBoards.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setActiveBoardId(b.id);
                      setRoute('kanban');
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Kanban className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
