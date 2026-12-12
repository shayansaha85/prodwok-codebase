import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckSquare,
  Clock,
  Copy,
  Edit3,
  Hourglass,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { CountdownItem } from '@/types/models';
import {
  addDaysToDateKey,
  cn,
  formatShortDate,
  formatTime12h,
  TAG_PALETTE,
  toLocalDateKey,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

type CountdownFilter = 'upcoming' | 'past' | 'all';

const COUNTDOWN_COLORS = TAG_PALETTE.slice(0, 6);
const CATEGORIES = ['Deadline', 'Launch', 'Trip', 'Birthday', 'Exam', 'Renewal', 'General'];

export function computeCountdownBreakdown(
  targetDate: string,
  targetTime: string | null,
  nowMs: number = Date.now(),
) {
  const [y, m, d] = targetDate.split('-').map(Number);
  const [hh, mm] = targetTime ? targetTime.split(':').map(Number) : [0, 0];
  const targetMs = new Date(y, m - 1, d, hh || 0, mm || 0, 0).getTime();

  const nowDate = new Date(nowMs);
  const todayStartMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();
  const targetDayStartMs = new Date(y, m - 1, d).getTime();
  const calendarDays = Math.round((targetDayStartMs - todayStartMs) / 86_400_000);

  const diffMs = targetMs - nowMs;
  const isToday = calendarDays === 0;
  const isPast = targetTime ? diffMs < 0 : calendarDays < 0;

  const absSeconds = Math.floor(Math.abs(diffMs) / 1000);
  const days = Math.floor(absSeconds / 86_400);
  const hours = Math.floor((absSeconds % 86_400) / 3600);
  const minutes = Math.floor((absSeconds % 3600) / 60);
  const seconds = absSeconds % 60;

  return {
    calendarDays,
    isToday,
    isPast,
    days,
    hours,
    minutes,
    seconds,
  };
}

export function CountdownsView() {
  const countdowns = useAppStore((s) => s.countdowns);
  const addCountdown = useAppStore((s) => s.addCountdown);
  const updateCountdown = useAppStore((s) => s.updateCountdown);
  const deleteCountdown = useAppStore((s) => s.deleteCountdown);
  const addPlan = useAppStore((s) => s.addPlan);
  const addTask = useAppStore((s) => s.addTask);
  const setRoute = useAppStore((s) => s.setRoute);

  const defaultFutureDate = addDaysToDateKey(toLocalDateKey(), 7);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState<CountdownFilter>('upcoming');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Create form
  const [titleInput, setTitleInput] = useState('');
  const [dateInput, setDateInput] = useState(defaultFutureDate);
  const [timeInput, setTimeInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('Deadline');
  const [colorInput, setColorInput] = useState(COUNTDOWN_COLORS[0]);
  const [pinnedInput, setPinnedInput] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<CountdownItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState(defaultFutureDate);
  const [editTime, setEditTime] = useState('');
  const [editCategory, setEditCategory] = useState('Deadline');
  const [editColor, setEditColor] = useState(COUNTDOWN_COLORS[0]);
  const [editNotes, setEditNotes] = useState('');
  const [editPinned, setEditPinned] = useState(false);

  // Right-click menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: CountdownItem;
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
    if (!titleInput.trim() || !dateInput) return;
    addCountdown({
      title: titleInput,
      targetDate: dateInput,
      targetTime: timeInput || null,
      category: categoryInput,
      color: colorInput,
      pinned: pinnedInput,
    });
    setTitleInput('');
    setTimeInput('');
  };

  const openEdit = (item: CountdownItem) => {
    setEditing(item);
    setEditTitle(item.title);
    setEditDate(item.targetDate);
    setEditTime(item.targetTime ?? '');
    setEditCategory(item.category);
    setEditColor(item.color);
    setEditNotes(item.notes);
    setEditPinned(item.pinned);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editTitle.trim() || !editDate) return;
    updateCountdown(editing.id, {
      title: editTitle.trim(),
      targetDate: editDate,
      targetTime: editTime || null,
      category: editCategory,
      color: editColor,
      notes: editNotes.trim(),
      pinned: editPinned,
    });
    setEditing(null);
  };

  const counts = useMemo(() => {
    let upcoming = 0;
    let past = 0;
    for (const item of countdowns) {
      const b = computeCountdownBreakdown(item.targetDate, item.targetTime, nowMs);
      if (b.isPast) past++;
      else upcoming++;
    }
    return { upcoming, past, all: countdowns.length };
  }, [countdowns, nowMs]);

  const filtered = useMemo(() => {
    return countdowns
      .filter((item) => {
        const b = computeCountdownBreakdown(item.targetDate, item.targetTime, nowMs);
        if (filter === 'upcoming' && b.isPast) return false;
        if (filter === 'past' && !b.isPast) return false;
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.targetDate.localeCompare(b.targetDate);
      });
  }, [countdowns, filter, categoryFilter, nowMs]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Countdowns & Milestones</h1>
        <p className="text-sm text-muted-foreground">
          Track deadlines, launches, trips, and important dates with live second-by-second countdowns.
        </p>
      </div>

      {/* Add Countdown Card */}
      <Card className="p-4">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <Input
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Event name (e.g. Product Launch, Final Exam, Trip)…"
              aria-label="Countdown title"
              className="flex-1 min-w-[200px]"
            />
            <Input
              type="date"
              aria-label="Target date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-auto"
              required
            />
            <Input
              type="time"
              aria-label="Target time (optional)"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              className="w-auto"
            />
            <select
              aria-label="Countdown category"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                {COUNTDOWN_COLORS.map((c) => (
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
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pinnedInput}
                  onChange={(e) => setPinnedInput(e.target.checked)}
                  className="rounded border-border"
                />
                <span>Pin to Dashboard</span>
              </label>
            </div>

            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              <span>Add Countdown</span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['upcoming', 'Upcoming', counts.upcoming],
              ['past', 'Past', counts.past],
              ['all', 'All', counts.all],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                filter === id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary/80 text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{label}</span>
              <span className="opacity-75 tabular-nums">{count}</span>
            </button>
          ))}
        </div>

        <select
          aria-label="Filter countdowns by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Countdown Cards */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Hourglass className="h-8 w-8 text-muted-foreground/60 mx-auto" />
          <p className="text-sm font-medium">No countdowns here</p>
          <p className="text-xs text-muted-foreground">
            Add an upcoming date above to keep track of how much time remains.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const b = computeCountdownBreakdown(item.targetDate, item.targetTime, nowMs);
            const headline =
              b.isToday && !item.targetTime
                ? 'Today!'
                : b.isPast
                  ? `${Math.abs(b.calendarDays) === 0 ? 'Earlier today' : `${Math.abs(b.calendarDays)}d ago`}`
                  : b.calendarDays === 0
                    ? 'Later today'
                    : b.calendarDays === 1
                      ? 'Tomorrow'
                      : `In ${b.calendarDays} days`;

            return (
              <Card
                key={item.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({ x: e.clientX, y: e.clientY, item });
                }}
                className="p-4 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                style={{ borderTop: `3px solid ${item.color}` }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="secondary" className="text-[10px]">
                          {item.category}
                        </Badge>
                        {item.pinned && (
                          <Badge variant="outline" className="text-[10px] text-primary border-primary/40">
                            <Pin className="h-2.5 w-2.5" />
                            Pinned
                          </Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="text-left block w-full mt-1.5"
                      >
                        <h3 className="text-base font-semibold tracking-tight hover:text-primary truncate">
                          {item.title}
                        </h3>
                      </button>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Clock className="h-3 w-3" />
                        <span>
                          {formatShortDate(item.targetDate)} ({item.targetDate})
                          {item.targetTime ? ` · ${formatTime12h(item.targetTime)}` : ''}
                        </span>
                      </p>
                    </div>

                    <Badge
                      className={cn(
                        'shrink-0 text-[11px]',
                        b.isToday
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : b.isPast
                            ? 'bg-secondary text-muted-foreground'
                            : 'bg-primary/15 text-primary',
                      )}
                    >
                      {headline}
                    </Badge>
                  </div>

                  {/* Live D : H : M : S Readout */}
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {(
                      [
                        ['Days', b.days],
                        ['Hrs', b.hours],
                        ['Min', b.minutes],
                        ['Sec', b.seconds],
                      ] as const
                    ).map(([label, val]) => (
                      <div
                        key={label}
                        className="rounded-xl bg-secondary/45 px-2 py-2 text-center"
                      >
                        <div className="text-lg font-semibold tabular-nums leading-none">
                          {String(val).padStart(2, '0')}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                          {label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {item.notes && (
                    <p className="text-xs text-muted-foreground line-clamp-2 pt-0.5">
                      {item.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => updateCountdown(item.id, { pinned: !item.pinned })}
                  >
                    {item.pinned ? (
                      <>
                        <PinOff className="h-3.5 w-3.5" />
                        <span>Unpin</span>
                      </>
                    ) : (
                      <>
                        <Pin className="h-3.5 w-3.5" />
                        <span>Pin</span>
                      </>
                    )}
                  </Button>

                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Edit ${item.title}`}
                      onClick={() => openEdit(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => deleteCountdown(item.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>Edit Countdown</DialogTitle>
          <form onSubmit={handleSaveEdit} className="space-y-3 mt-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Title</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Target Date</span>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Time (optional)</span>
                <Input
                  type="time"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Category</span>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Accent Color</span>
              <div className="flex gap-2">
                {COUNTDOWN_COLORS.map((c) => (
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
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Notes</span>
              <Textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editPinned}
                onChange={(e) => setEditPinned(e.target.checked)}
                className="rounded border-border"
              />
              <span>Pin to Dashboard</span>
            </label>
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
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 230),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 250),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              openEdit(contextMenu.item);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Edit Countdown</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              updateCountdown(contextMenu.item.id, { pinned: !contextMenu.item.pinned });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            {contextMenu.item.pinned ? (
              <PinOff className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <Pin className="h-3.5 w-3.5 text-primary" />
            )}
            <span>{contextMenu.item.pinned ? 'Unpin from Dashboard' : 'Pin to Dashboard'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const b = computeCountdownBreakdown(
                contextMenu.item.targetDate,
                contextMenu.item.targetTime,
                nowMs,
              );
              const text = `${contextMenu.item.title}: ${b.days}d ${b.hours}h ${b.minutes}m (${contextMenu.item.targetDate})`;
              void navigator.clipboard?.writeText(text);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Copy Remaining Time</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = contextMenu.item;
              addPlan({
                title: c.title,
                date: c.targetDate,
                allDay: !c.targetTime,
                startTime: c.targetTime,
                color: c.color,
                notes: c.notes,
              });
              setContextMenu(null);
              setRoute('calendar');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Add Plan in Calendar</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const c = contextMenu.item;
              addTask({
                title: c.title,
                dueDate: c.targetDate,
                dueTime: c.targetTime,
                description: c.notes,
              });
              setContextMenu(null);
              setRoute('todo');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Send to To-Do List</span>
          </button>
          <div className="border-t border-border my-1 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                deleteCountdown(contextMenu.item.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Countdown</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
