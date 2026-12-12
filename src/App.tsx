import { useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { computeRemainingMs } from '@/lib/timerEngine';
import { formatSecondsClock } from '@/lib/utils';
import { AppShell } from '@/components/layout/AppShell';
import { WorkspaceGate } from '@/components/layout/WorkspaceGate';
import { DashboardView } from '@/components/dashboard/DashboardView';
import { TodoView } from '@/components/todo/TodoView';
import { PomodoroView } from '@/components/timer/PomodoroView';
import { KanbanView } from '@/components/kanban/KanbanView';
import { CalendarView } from '@/components/calendar/CalendarView';
import { HabitsView } from '@/components/habits/HabitsView';
import { CountdownsView } from '@/components/countdowns/CountdownsView';
import { ExpensesView } from '@/components/expenses/ExpensesView';
import { JournalView } from '@/components/journal/JournalView';
import { SimpleNotesView } from '@/components/quicknotes/SimpleNotesView';
import { NotesView } from '@/components/notes/NotesView';
import { BookmarksView } from '@/components/bookmarks/BookmarksView';
import { MiniToolsView } from '@/components/tools/MiniToolsView';
import { WhiteboardView } from '@/components/whiteboard/WhiteboardView';
import { SettingsView } from '@/components/settings/SettingsView';
import { TaskModal } from '@/components/todo/TaskModal';

export function App() {
  const bootStatus = useAppStore((s) => s.bootStatus);
  const activeRoute = useAppStore((s) => s.activeRoute);
  const theme = useAppStore((s) => s.settings.theme);
  const timerStatus = useAppStore((s) => s.timer.status);

  const initWorkspace = useAppStore((s) => s.initWorkspace);
  const tickTimer = useAppStore((s) => s.tickTimer);
  const flushLaptopSync = useAppStore((s) => s.flushLaptopSync);
  const baseTitleRef = useRef(
    typeof document !== 'undefined' && document.title ? document.title : 'prodwok',
  );

  // Initialize workspace (IndexedDB + saved Laptop Folder) on startup
  useEffect(() => {
    void initWorkspace();
  }, [initWorkspace]);

  // Flush pending laptop folder writes when page hides/unloads
  useEffect(() => {
    const onBeforeUnload = () => {
      void flushLaptopSync();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [flushLaptopSync]);

  // Apply light/dark/system theme class
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };
    apply();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Global background-accurate Pomodoro completion watcher & live tab title countdown
  useEffect(() => {
    const baseTitle = baseTitleRef.current;
    if (timerStatus !== 'running') {
      document.title = baseTitle;
      return;
    }

    const updateTickAndTitle = () => {
      tickTimer();
      const latest = useAppStore.getState().timer;
      if (latest.status === 'running') {
        const secs = Math.ceil(computeRemainingMs(latest) / 1000);
        const phaseLabel =
          latest.phase === 'focus'
            ? 'Focus'
            : latest.phase === 'short_break'
              ? 'Short Break'
              : 'Long Break';
        document.title = `${formatSecondsClock(secs)} · ${phaseLabel} — ${baseTitle}`;
      } else {
        document.title = baseTitle;
      }
    };

    updateTickAndTitle();
    const id = window.setInterval(updateTickAndTitle, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') updateTickAndTitle();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      document.title = baseTitle;
    };
  }, [timerStatus, tickTimer]);

  if (bootStatus !== 'ready') {
    return <WorkspaceGate />;
  }

  return (
    <AppShell>
      {activeRoute === 'dashboard' && <DashboardView />}
      {activeRoute === 'todo' && <TodoView />}
      {activeRoute === 'timer' && <PomodoroView />}
      {activeRoute === 'kanban' && <KanbanView />}
      {activeRoute === 'calendar' && <CalendarView />}
      {activeRoute === 'habits' && <HabitsView />}
      {activeRoute === 'countdowns' && <CountdownsView />}
      {activeRoute === 'expenses' && <ExpensesView />}
      {activeRoute === 'journal' && <JournalView />}
      {activeRoute === 'quicknotes' && <SimpleNotesView />}
      {activeRoute === 'notes' && <NotesView />}
      {activeRoute === 'bookmarks' && <BookmarksView />}
      {activeRoute === 'tools' && <MiniToolsView />}
      {activeRoute === 'whiteboard' && <WhiteboardView />}
      {activeRoute === 'settings' && <SettingsView />}
      <TaskModal />
    </AppShell>
  );
}

export default App;
