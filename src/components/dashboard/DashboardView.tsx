import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  FileText,
  Flame,
  Hourglass,
  Pause,
  Play,
  Timer,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  addDaysToDateKey,
  cn,
  formatMinutesLabel,
  formatSecondsClock,
  formatShortDate,
  PRIORITY_META,
  toLocalDateKey,
} from '@/lib/utils';
import { computeRemainingMs } from '@/lib/timerEngine';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { computeCountdownBreakdown } from '@/components/countdowns/CountdownsView';

export function DashboardView() {
  const tasks = useAppStore((s) => s.tasks);
  const notes = useAppStore((s) => s.notes);
  const plans = useAppStore((s) => s.plans);
  const habits = useAppStore((s) => s.habits);
  const countdowns = useAppStore((s) => s.countdowns);
  const sessions = useAppStore((s) => s.sessions);
  const timer = useAppStore((s) => s.timer);

  const setRoute = useAppStore((s) => s.setRoute);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const setActiveNoteId = useAppStore((s) => s.setActiveNoteId);
  const toggleTaskComplete = useAppStore((s) => s.toggleTaskComplete);
  const toggleHabitDate = useAppStore((s) => s.toggleHabitDate);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);

  const todayKey = toLocalDateKey();
  const nextWeekKey = addDaysToDateKey(todayKey, 7);

  const todaysTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey && !t.completed),
    [tasks, todayKey],
  );

  const upcomingDeadlines = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed && t.dueDate && t.dueDate <= nextWeekKey)
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
        .slice(0, 6),
    [tasks, nextWeekKey],
  );

  const recentNotes = useMemo(
    () => [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4),
    [notes],
  );

  const upcomingPlans = useMemo(
    () =>
      plans
        .filter((p) => p.date >= todayKey)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 4),
    [plans, todayKey],
  );

  const pinnedCountdowns = useMemo(
    () =>
      countdowns
        .filter((c) => c.pinned)
        .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
        .slice(0, 4),
    [countdowns],
  );

  // Last 7 days productivity metrics (tasks completed & focus minutes)
  const sevenDayData = useMemo(() => {
    const days: Array<{
      dateKey: string;
      label: string;
      tasksCompleted: number;
      focusMinutes: number;
    }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const key = addDaysToDateKey(todayKey, -offset);
      const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const label = dt.toLocaleDateString(undefined, { weekday: 'short' });

      const completedCount = tasks.filter(
        (t) => t.completed && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === key,
      ).length;

      const focusSecs = sessions
        .filter((s) => s.phase === 'focus' && toLocalDateKey(new Date(s.startedAt)) === key)
        .reduce((acc, s) => acc + s.actualSeconds, 0);

      days.push({
        dateKey: key,
        label,
        tasksCompleted: completedCount,
        focusMinutes: Math.round(focusSecs / 60),
      });
    }
    return days;
  }, [tasks, sessions, todayKey]);

  const maxMinutes = Math.max(30, ...sevenDayData.map((d) => d.focusMinutes));
  const maxTasks = Math.max(3, ...sevenDayData.map((d) => d.tasksCompleted));
  const [liveRemainingSec, setLiveRemainingSec] = useState(() =>
    Math.ceil(computeRemainingMs(timer) / 1000),
  );

  useEffect(() => {
    setLiveRemainingSec(Math.ceil(computeRemainingMs(timer) / 1000));
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      setLiveRemainingSec(Math.ceil(computeRemainingMs(useAppStore.getState().timer) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [timer]);

  const remainingSec = liveRemainingSec;
  const linkedTask = timer.linkedTaskId
    ? tasks.find((t) => t.id === timer.linkedTaskId)
    : null;

  const totalTodayFocusSecs = sessions
    .filter((s) => s.phase === 'focus' && toLocalDateKey(new Date(s.startedAt)) === todayKey)
    .reduce((acc, s) => acc + s.actualSeconds, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Flame className="h-4 w-4 text-orange-500" />
          <span>
            Focus today: <strong className="text-foreground">{formatMinutesLabel(totalTodayFocusSecs)}</strong>
          </span>
        </div>
      </div>

      {/* Top Row: Active Pomodoro + Today's Tasks + Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Active Pomodoro Session Card */}
        <Card className="p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold flex items-center gap-2">
              <Timer className="h-4 w-4 text-primary" />
              Active Pomodoro
            </span>
            <Badge variant="outline" className="capitalize">
              {timer.phase.replace('_', ' ')}
            </Badge>
          </div>

          <div className="py-2">
            <div className="text-4xl font-sans font-light tracking-[-0.02em] tabular-nums">
              {formatSecondsClock(remainingSec)}
            </div>
            <p className="text-xs text-muted-foreground mt-1 truncate">
              {linkedTask ? `Linked: ${linkedTask.title}` : 'No task linked'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            {timer.status === 'running' ? (
              <Button size="sm" onClick={pauseTimer}>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </Button>
            ) : (
              <Button size="sm" onClick={startTimer}>
                <Play className="h-3.5 w-3.5" />
                <span>{timer.status === 'paused' ? 'Resume' : 'Start Focus'}</span>
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setRoute('timer')}>
              <span>Open Timer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>

        {/* Today's Tasks */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Today’s Tasks ({todaysTasks.length})</h2>
            <Button size="sm" variant="ghost" onClick={() => setRoute('todo')}>
              View All
            </Button>
          </div>
          {todaysTasks.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              All clear for today!
            </p>
          ) : (
            <div className="space-y-2">
              {todaysTasks.slice(0, 5).map((task) => (
                <div key={task.id} className="flex items-center gap-2.5 text-sm">
                  <button
                    type="button"
                    aria-label={`Complete ${task.title}`}
                    onClick={() => toggleTaskComplete(task.id)}
                    className="h-4 w-4 rounded-full border border-muted-foreground/40 hover:border-primary flex items-center justify-center shrink-0"
                  >
                    {task.completed && <Check className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTaskId(task.id)}
                    className="truncate text-left flex-1 hover:text-primary"
                  >
                    {task.title}
                  </button>
                  <span className={cn('h-2 w-2 rounded-full shrink-0', PRIORITY_META[task.priority].dotClass)} />
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Upcoming Deadlines & Plans */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Upcoming Deadlines & Plans</h2>
            <Button size="sm" variant="ghost" onClick={() => setRoute('calendar')}>
              Calendar
            </Button>
          </div>
          {upcomingDeadlines.length === 0 && upcomingPlans.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No upcoming deadlines or plans in the next 7 days.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingPlans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setRoute('calendar')}
                  className="w-full flex items-center justify-between gap-2 text-left text-sm hover:bg-accent/50 rounded-lg px-2 py-1"
                >
                  <span className="truncate flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: plan.color }}
                    />
                    <span className="truncate">{plan.title}</span>
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatShortDate(plan.date)}
                  </span>
                </button>
              ))}
              {upcomingDeadlines.map((task) => {
                const overdue = Boolean(task.dueDate && task.dueDate < todayKey);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setEditingTaskId(task.id)}
                    className="w-full flex items-center justify-between gap-2 text-left text-sm hover:bg-accent/50 rounded-lg px-2 py-1"
                  >
                    <span className="truncate">{task.title}</span>
                    <span
                      className={cn(
                        'text-xs shrink-0 inline-flex items-center gap-1',
                        overdue ? 'text-destructive font-medium' : 'text-muted-foreground',
                      )}
                    >
                      <Calendar className="h-3 w-3" />
                      {formatShortDate(task.dueDate)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Row: 7-Day Productivity Chart + Recent Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">7-Day Productivity</h2>
              <p className="text-xs text-muted-foreground">
                Focus minutes & tasks completed over the last 7 days
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                Focus min
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Tasks done
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {sevenDayData.map((day) => {
              const minHeightPct = Math.round((day.focusMinutes / maxMinutes) * 100);
              const taskHeightPct = Math.round((day.tasksCompleted / maxTasks) * 100);
              return (
                <div key={day.dateKey} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="flex items-end gap-1 h-32 w-full justify-center">
                    <div
                      title={`${day.focusMinutes} focus min`}
                      className="w-3 sm:w-4 rounded-t-md bg-primary/85 transition-all"
                      style={{ height: `${Math.max(4, minHeightPct)}%` }}
                    />
                    <div
                      title={`${day.tasksCompleted} tasks completed`}
                      className="w-3 sm:w-4 rounded-t-md bg-emerald-500/85 transition-all"
                      style={{ height: `${Math.max(4, taskHeightPct)}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] font-medium text-muted-foreground">{day.label}</p>
                    <p className="text-[10px] text-muted-foreground/80 tabular-nums">
                      {day.focusMinutes}m · {day.tasksCompleted}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Notes</h2>
            <Button size="sm" variant="ghost" onClick={() => setRoute('notes')}>
              All Notes
            </Button>
          </div>
          {recentNotes.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">No meeting notes yet.</p>
          ) : (
            <div className="space-y-2">
              {recentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    setActiveNoteId(note.id);
                    setRoute('notes');
                  }}
                  className="w-full rounded-xl bg-secondary/45 hover:bg-secondary p-3 text-left transition-colors space-y-1"
                >
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{note.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {note.plainText || 'Empty note'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Habits Today + Upcoming Countdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-amber-500" />
              <span>Habits Today</span>
            </h2>
            <Button size="sm" variant="ghost" onClick={() => setRoute('habits')}>
              All Habits
            </Button>
          </div>
          {habits.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No habits tracked yet.</p>
          ) : (
            <div className="space-y-2">
              {habits.slice(0, 5).map((h) => {
                const done = h.completedDates.includes(todayKey);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabitDate(h.id, todayKey)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-secondary/45 hover:bg-secondary px-3 py-2 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                          done ? 'text-white border-transparent' : 'border-muted-foreground/40',
                        )}
                        style={done ? { backgroundColor: h.color } : undefined}
                      >
                        {done && <Check className="h-3 w-3" />}
                      </span>
                      <span className={cn('text-sm font-medium truncate', done && 'line-through text-muted-foreground')}>
                        {h.title}
                      </span>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {done ? 'Done' : 'Check in'}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Hourglass className="h-4 w-4 text-primary" />
              <span>Countdowns</span>
            </h2>
            <Button size="sm" variant="ghost" onClick={() => setRoute('countdowns')}>
              All Countdowns
            </Button>
          </div>
          {pinnedCountdowns.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No upcoming countdowns.</p>
          ) : (
            <div className="space-y-2">
              {pinnedCountdowns.map((c) => {
                const b = computeCountdownBreakdown(c.targetDate, c.targetTime);
                const label = b.isToday
                  ? 'Today!'
                  : b.isPast
                    ? `${Math.abs(b.calendarDays)}d ago`
                    : `${b.calendarDays}d left`;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setRoute('countdowns')}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-secondary/45 hover:bg-secondary px-3 py-2 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{c.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatShortDate(c.targetDate)} · {c.category}
                      </p>
                    </div>
                    <Badge
                      className="shrink-0 text-xs tabular-nums"
                      style={{ backgroundColor: `${c.color}20`, color: c.color }}
                    >
                      {label}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
