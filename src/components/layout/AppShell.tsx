import { useEffect, useState, type ReactNode } from 'react';
import {
  Bookmark,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Flame,
  FolderOpen,
  HardDrive,
  Heart,
  HelpCircle,
  Hourglass,
  Kanban,
  LayoutDashboard,
  Menu,
  Moon,
  PenTool,
  Search,
  Settings,
  StickyNote,
  Sun,
  Timer,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { AppRoute } from '@/types/models';
import { cn, formatSecondsClock } from '@/lib/utils';
import { computeRemainingMs } from '@/lib/timerEngine';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CommandPalette } from './CommandPalette';
import { SupportDeveloperModal } from './SupportDeveloperModal';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'todo', label: 'To-Do List', icon: CheckSquare },
  { id: 'timer', label: 'Pomodoro', icon: Timer },
  { id: 'kanban', label: 'Kanban Boards', icon: Kanban },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'habits', label: 'Habits', icon: Flame },
  { id: 'countdowns', label: 'Countdowns', icon: Hourglass },
  { id: 'expenses', label: 'Expenses', icon: Wallet },
  { id: 'journal', label: 'Daily Journal', icon: BookOpen },
  { id: 'quicknotes', label: 'Notes', icon: StickyNote },
  { id: 'notes', label: 'Meeting Notes', icon: FileText },
  { id: 'bookmarks', label: 'Read Later', icon: Bookmark },
  { id: 'whiteboard', label: 'Whiteboard', icon: PenTool },
  { id: 'tools', label: 'Mini Tools', icon: Wrench },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const activeRoute = useAppStore((s) => s.activeRoute);
  const setRoute = useAppStore((s) => s.setRoute);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const shortcutsModalOpen = useAppStore((s) => s.shortcutsModalOpen);
  const setShortcutsModalOpen = useAppStore((s) => s.setShortcutsModalOpen);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);
  const setGlobalSearchQuery = useAppStore((s) => s.setGlobalSearchQuery);

  const folderName = useAppStore((s) => s.folderName);
  const workspaceMode = useAppStore((s) => s.workspaceMode);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const timer = useAppStore((s) => s.timer);
  const theme = useAppStore((s) => s.settings.theme);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const resetTimer = useAppStore((s) => s.resetTimer);
  const addQuickNote = useAppStore((s) => s.addQuickNote);
  const addNote = useAppStore((s) => s.addNote);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [liveRemainingSec, setLiveRemainingSec] = useState(() =>
    Math.ceil(computeRemainingMs(timer) / 1000),
  );

  // Live header countdown when timer runs
  useEffect(() => {
    setLiveRemainingSec(Math.ceil(computeRemainingMs(timer) / 1000));
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      setLiveRemainingSec(Math.ceil(computeRemainingMs(useAppStore.getState().timer) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [timer]);

  const cycleTheme = () => {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    updateSettings({ theme: next });
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }

      if (isEditing) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsModalOpen(!shortcutsModalOpen);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'q') {
        e.preventDefault();
        setRoute('todo');
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>('input[aria-label="Quick add task"]')?.focus();
        }, 0);
      } else if (lower === 'n') {
        e.preventDefault();
        addQuickNote('');
        setRoute('quicknotes');
      } else if (lower === 'm') {
        e.preventDefault();
        addNote({ title: 'Meeting Note', useTemplate: true });
        setRoute('notes');
      } else if (lower === 'p') {
        e.preventDefault();
        if (useAppStore.getState().timer.status === 'running') pauseTimer();
        else startTimer();
      } else if (lower === 'r') {
        e.preventDefault();
        resetTimer();
      } else if (e.shiftKey && lower === 'd') {
        e.preventDefault();
        const cur = useAppStore.getState().settings.theme;
        const next = cur === 'light' ? 'dark' : cur === 'dark' ? 'system' : 'light';
        updateSettings({ theme: next });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addNote,
    addQuickNote,
    pauseTimer,
    resetTimer,
    setCommandPaletteOpen,
    setRoute,
    setShortcutsModalOpen,
    shortcutsModalOpen,
    startTimer,
    updateSettings,
  ]);

  const renderNavContent = (onSelect?: () => void) => (
    <div className="flex h-full flex-col justify-between gap-3 p-3">
      <div className="flex min-h-0 flex-1 flex-col gap-5">
        <div className="flex items-center justify-between px-2 pt-1 shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="prodwok icon"
              className="h-8 w-8 object-contain shrink-0 mix-blend-multiply dark:invert dark:mix-blend-screen"
            />
            <img
              src="/wordmark.png"
              alt="prodwok"
              className="h-5 w-auto object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
            />
          </div>
          {mobileMenuOpen && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setRoute(item.id);
                  onSelect?.();
                }}
                className={cn(
                  'w-full flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            setSupportModalOpen(true);
            onSelect?.();
          }}
          className="w-full flex items-center gap-2.5 rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <Heart className="h-3.5 w-3.5 text-rose-500 shrink-0" />
          <span>Support Developer</span>
        </button>

        {/* Workspace Storage Pill */}
        <button
          type="button"
          onClick={() => {
            setRoute('settings');
            onSelect?.();
          }}
          className="w-full rounded-xl border border-border bg-secondary/50 p-3 text-left hover:bg-secondary transition-colors"
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            {workspaceMode !== 'browser' ? (
              <FolderOpen className="h-3.5 w-3.5 text-primary shrink-0" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            )}
            <span className="truncate">{folderName || '.prodwok'}</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {workspaceMode !== 'browser'
              ? lastSyncedAt
                ? `Saved to laptop · ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : 'Laptop folder connected'
              : 'Saved in browser IndexedDB'}
          </p>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-border bg-card/60 backdrop-blur-xl">
        <div className="sticky top-0 h-screen">{renderNavContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-card border-r border-border h-full">
            {renderNavContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b border-border bg-card/80 backdrop-blur-xl px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 max-w-md">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>

            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                onFocus={() => {
                  if (!globalSearchQuery) setCommandPaletteOpen(true);
                }}
                placeholder="Search or press Ctrl/Cmd + K…"
                aria-label="Global search"
                className="w-full h-8 rounded-lg border border-border bg-secondary/50 pl-8 pr-14 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-0.5 absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-background border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
              >
                ⌘K
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Pomodoro Status Pill */}
            <button
              type="button"
              onClick={() => setRoute('timer')}
              aria-label="Go to Pomodoro timer"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition-colors',
                timer.status === 'running'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-secondary/60 text-muted-foreground hover:text-foreground',
              )}
            >
              <Timer className="h-3.5 w-3.5" />
              <span>{formatSecondsClock(liveRemainingSec)}</span>
            </button>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={cycleTheme}
              aria-label={`Theme: ${theme}. Click to switch.`}
              title={`Theme: ${theme}`}
            >
              {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShortcutsModalOpen(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-xl flex justify-around py-1.5 px-1"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      <CommandPalette />
      <SupportDeveloperModal open={supportModalOpen} onOpenChange={setSupportModalOpen} />

      <Dialog open={shortcutsModalOpen} onOpenChange={setShortcutsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <div className="mt-3 space-y-2.5 text-sm">
            {[
              ['Ctrl / Cmd + K', 'Open Command Palette'],
              ['Q', 'Jump to To-Do & focus Quick Add'],
              ['N', 'Create new Note'],
              ['M', 'Create new Meeting Note'],
              ['P', 'Start / Pause Pomodoro timer'],
              ['R', 'Reset Pomodoro timer'],
              ['Shift + D', 'Cycle theme (Light / Dark / System)'],
              ['?', 'Toggle this shortcuts guide'],
              ['Esc', 'Close modals & menus'],
            ].map(([keys, desc]) => (
              <div key={keys} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{desc}</span>
                <kbd className="rounded bg-secondary px-2 py-0.5 text-xs font-mono shrink-0">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
