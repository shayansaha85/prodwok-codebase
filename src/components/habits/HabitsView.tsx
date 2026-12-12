import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckSquare,
  Edit3,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { HabitItem } from '@/types/models';
import { addDaysToDateKey, cn, TAG_PALETTE, toLocalDateKey } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const HABIT_COLORS = TAG_PALETTE.slice(0, 6);

export function computeHabitStats(completedDates: string[], todayKey: string) {
  const dateSet = new Set(completedDates);

  // Current consecutive-day streak ending today or yesterday
  let currentStreak = 0;
  let cursor = dateSet.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
  while (dateSet.has(cursor)) {
    currentStreak++;
    cursor = addDaysToDateKey(cursor, -1);
  }

  // Best streak across sorted dates
  const sorted = Array.from(dateSet).sort();
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const prevExpected = addDaysToDateKey(sorted[i], -1);
      run = sorted[i - 1] === prevExpected ? run + 1 : 1;
    }
    if (run > bestStreak) bestStreak = run;
  }

  // Last 7 days count (including today)
  let doneThisWeek = 0;
  for (let offset = 0; offset < 7; offset++) {
    if (dateSet.has(addDaysToDateKey(todayKey, -offset))) doneThisWeek++;
  }

  return {
    currentStreak,
    bestStreak,
    doneThisWeek,
    totalCompletions: dateSet.size,
  };
}

export function HabitsView() {
  const habits = useAppStore((s) => s.habits);
  const addHabit = useAppStore((s) => s.addHabit);
  const updateHabit = useAppStore((s) => s.updateHabit);
  const toggleHabitDate = useAppStore((s) => s.toggleHabitDate);
  const deleteHabit = useAppStore((s) => s.deleteHabit);
  const addTask = useAppStore((s) => s.addTask);
  const setRoute = useAppStore((s) => s.setRoute);

  const todayKey = toLocalDateKey();
  const recentDays = useMemo(() => {
    const arr: Array<{ dateKey: string; label: string; dayNum: number }> = [];
    for (let offset = 13; offset >= 0; offset--) {
      const key = addDaysToDateKey(todayKey, -offset);
      const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      arr.push({
        dateKey: key,
        label: dt.toLocaleDateString(undefined, { weekday: 'narrow' }),
        dayNum: d,
      });
    }
    return arr;
  }, [todayKey]);

  // Create form state
  const [titleInput, setTitleInput] = useState('');
  const [targetInput, setTargetInput] = useState(7);
  const [colorInput, setColorInput] = useState(HABIT_COLORS[0]);

  // Edit modal
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTarget, setEditTarget] = useState(7);
  const [editColor, setEditColor] = useState(HABIT_COLORS[0]);

  // Right-click menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    habit: HabitItem;
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    addHabit({
      title: titleInput,
      targetPerWeek: targetInput,
      color: colorInput,
    });
    setTitleInput('');
  };

  const openEdit = (h: HabitItem) => {
    setEditing(h);
    setEditTitle(h.title);
    setEditDesc(h.description);
    setEditTarget(h.targetPerWeek);
    setEditColor(h.color);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editTitle.trim()) return;
    updateHabit(editing.id, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      targetPerWeek: editTarget,
      color: editColor,
    });
    setEditing(null);
  };

  const summary = useMemo(() => {
    const doneToday = habits.filter((h) => h.completedDates.includes(todayKey)).length;
    let maxStreak = 0;
    let weeklyCheckIns = 0;
    for (const h of habits) {
      const st = computeHabitStats(h.completedDates, todayKey);
      if (st.currentStreak > maxStreak) maxStreak = st.currentStreak;
      weeklyCheckIns += st.doneThisWeek;
    }
    return { doneToday, total: habits.length, maxStreak, weeklyCheckIns };
  }, [habits, todayKey]);

  const todayPct =
    summary.total > 0 ? Math.round((summary.doneToday / summary.total) * 100) : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Habit Tracker</h1>
        <p className="text-sm text-muted-foreground">
          Build daily consistency and track streaks over the last 14 days.
        </p>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Completed Today</span>
            <span className="font-semibold text-foreground tabular-nums">
              {summary.doneToday} / {summary.total}
            </span>
          </div>
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${todayPct}%` }}
            />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Top Active Streak</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">
              {summary.maxStreak} day{summary.maxStreak === 1 ? '' : 's'}
            </p>
          </div>
          <Flame className="h-5 w-5 text-amber-500" />
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">7-Day Check-ins</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">{summary.weeklyCheckIns}</p>
          </div>
          <Award className="h-5 w-5 text-emerald-500" />
        </Card>
      </div>

      {/* Add Habit Bar */}
      <Card className="p-4">
        <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
          <Input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="New habit (e.g. Read 20 pages, Morning stretch)…"
            aria-label="New habit title"
            className="flex-1 min-w-[200px]"
          />
          <select
            aria-label="Weekly goal"
            value={targetInput}
            onChange={(e) => setTargetInput(Number(e.target.value))}
            className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
          >
            <option value={7}>Every day (7×/wk)</option>
            <option value={6}>6× / week</option>
            <option value={5}>5× / week</option>
            <option value={4}>4× / week</option>
            <option value={3}>3× / week</option>
            <option value={2}>2× / week</option>
            <option value={1}>1× / week</option>
          </select>
          <div className="flex items-center gap-1.5 px-1">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => setColorInput(c)}
                className={cn(
                  'h-5 w-5 rounded-full transition-transform',
                  colorInput === c && 'ring-2 ring-offset-2 ring-foreground scale-110',
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <Button type="submit" size="sm">
            <Plus className="h-4 w-4" />
            <span>Add Habit</span>
          </Button>
        </form>
      </Card>

      {/* Habits List with 14-day check-in grid */}
      {habits.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Flame className="h-8 w-8 text-muted-foreground/60 mx-auto" />
          <p className="text-sm font-medium">No habits added yet</p>
          <p className="text-xs text-muted-foreground">
            Create your first daily habit above to start building streaks.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {habits.map((habit) => {
            const stats = computeHabitStats(habit.completedDates, todayKey);
            const doneToday = habit.completedDates.includes(todayKey);

            return (
              <Card
                key={habit.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({ x: e.clientX, y: e.clientY, habit });
                }}
                className="p-4 space-y-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleHabitDate(habit.id, todayKey)}
                      aria-label={`Toggle "${habit.title}" for today`}
                      style={{
                        borderColor: doneToday ? habit.color : undefined,
                        backgroundColor: doneToday ? habit.color : undefined,
                      }}
                      className={cn(
                        'mt-0.5 h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                        doneToday
                          ? 'text-white'
                          : 'border-muted-foreground/40 hover:border-primary',
                      )}
                    >
                      {doneToday && <Check className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(habit)}
                          className="text-sm font-semibold hover:text-primary text-left"
                        >
                          {habit.title}
                        </button>
                        <Badge variant="secondary" className="text-[10px]">
                          <Flame className="h-2.5 w-2.5 text-amber-500" />
                          {stats.currentStreak}d streak
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {stats.doneThisWeek}/{habit.targetPerWeek} this wk
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          Best: {stats.bestStreak}d
                        </span>
                      </div>
                      {habit.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{habit.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                    <Button
                      size="sm"
                      variant={doneToday ? 'secondary' : 'outline'}
                      className="h-8 px-2.5 text-xs"
                      onClick={() => toggleHabitDate(habit.id, todayKey)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{doneToday ? 'Done Today' : 'Check In'}</span>
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit ${habit.title}`}
                      onClick={() => openEdit(habit)}
                      className="h-8 w-8"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${habit.title}`}
                      onClick={() => deleteHabit(habit.id)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* 14-day rolling toggle strip */}
                <div className="grid grid-cols-7 sm:grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 pt-1">
                  {recentDays.map((day) => {
                    const checked = habit.completedDates.includes(day.dateKey);
                    const isToday = day.dateKey === todayKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        onClick={() => toggleHabitDate(habit.id, day.dateKey)}
                        title={`${day.dateKey}${checked ? ' (Completed)' : ''}`}
                        className={cn(
                          'rounded-lg border py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors',
                          checked
                            ? 'text-white border-transparent font-semibold'
                            : isToday
                              ? 'border-primary/60 bg-primary/[0.04] hover:bg-accent'
                              : 'border-border/70 bg-secondary/25 text-muted-foreground hover:bg-accent',
                        )}
                        style={checked ? { backgroundColor: habit.color } : undefined}
                      >
                        <span className="opacity-80">{day.label}</span>
                        <span className="tabular-nums">{day.dayNum}</span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Habit Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>Edit Habit</DialogTitle>
          <form onSubmit={handleSaveEdit} className="space-y-3 mt-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Habit Name</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Description (optional)</span>
              <Textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Weekly Target</span>
              <select
                value={editTarget}
                onChange={(e) => setEditTarget(Number(e.target.value))}
                className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n === 7 ? 'Every day (7×/wk)' : `${n}× / week`}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Accent Color</span>
              <div className="flex gap-2">
                {HABIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    className={cn(
                      'h-6 w-6 rounded-full transition-transform',
                      editColor === c && 'ring-2 ring-offset-2 ring-foreground scale-110',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 220),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 220),
          }}
          className="fixed z-50 w-52 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              toggleHabitDate(contextMenu.habit.id, todayKey);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {contextMenu.habit.completedDates.includes(todayKey)
                ? 'Uncheck Today'
                : 'Complete Today'}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              openEdit(contextMenu.habit);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Edit Habit</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              addTask({
                title: contextMenu.habit.title,
                description: contextMenu.habit.description,
                dueDate: todayKey,
              });
              setContextMenu(null);
              setRoute('todo');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Add Reminder to To-Do</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              updateHabit(contextMenu.habit.id, { completedDates: [] });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Reset Check-ins</span>
          </button>
          <div className="border-t border-border my-1 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                deleteHabit(contextMenu.habit.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Habit</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
