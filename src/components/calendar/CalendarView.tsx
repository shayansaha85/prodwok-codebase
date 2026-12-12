import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  FileText,
  Kanban,
  Play,
  Plus,
  StickyNote,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { parseIcsContent, type ParsedIcsEvent } from '@/lib/icsParser';
import type { CalendarPlan, Note, Task } from '@/types/models';
import {
  addDaysToDateKey,
  cn,
  formatMinutesLabel,
  formatTime12h,
  PRIORITY_META,
  TAG_PALETTE,
  toLocalDateKey,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PLAN_COLORS = TAG_PALETTE.slice(0, 6);
const TIMELINE_HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 - 23:00
const DAY_START_MIN = 6 * 60;
const DAY_END_MIN = 24 * 60;
const HOUR_ROW_PX = 56;

type CalendarViewMode = 'day' | 'week' | 'month' | 'year';

export type DayTimelineItem =
  | {
      kind: 'plan';
      id: string;
      startMin: number;
      endMin: number;
      clampedStart: number;
      clampedEnd: number;
      col: number;
      totalCols: number;
      plan: CalendarPlan;
    }
  | {
      kind: 'task';
      id: string;
      startMin: number;
      endMin: number;
      clampedStart: number;
      clampedEnd: number;
      col: number;
      totalCols: number;
      task: Task;
    }
  | {
      kind: 'meeting';
      id: string;
      startMin: number;
      endMin: number;
      clampedStart: number;
      clampedEnd: number;
      col: number;
      totalCols: number;
      note: Note;
    };

export function parseTimeToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}/.test(hhmm)) return null;
  const h = Number(hhmm.slice(0, 2));
  const m = Number(hhmm.slice(3, 5));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function buildDayTimelineBlocks(
  dayPlans: CalendarPlan[],
  dayTasks: Task[],
  dayMeetings: Note[],
): {
  timedBlocks: DayTimelineItem[];
  earlyOrAllDayPlanIds: Set<string>;
} {
  const raw: Array<Omit<DayTimelineItem, 'col' | 'totalCols'>> = [];
  const earlyOrAllDayPlanIds = new Set<string>();

  for (const p of dayPlans) {
    if (p.allDay || !p.startTime) {
      earlyOrAllDayPlanIds.add(p.id);
      continue;
    }
    const startMin = parseTimeToMinutes(p.startTime);
    if (startMin === null) {
      earlyOrAllDayPlanIds.add(p.id);
      continue;
    }
    const parsedEnd = parseTimeToMinutes(p.endTime);
    const endMin = parsedEnd !== null && parsedEnd > startMin ? parsedEnd : startMin + 60;
    if (endMin <= DAY_START_MIN) {
      earlyOrAllDayPlanIds.add(p.id);
      continue;
    }
    raw.push({
      kind: 'plan',
      id: p.id,
      startMin,
      endMin,
      clampedStart: Math.max(DAY_START_MIN, startMin),
      clampedEnd: Math.min(DAY_END_MIN, Math.max(DAY_START_MIN + 20, endMin)),
      plan: p,
    } as Omit<DayTimelineItem, 'col' | 'totalCols'>);
  }

  for (const t of dayTasks) {
    const startMin = parseTimeToMinutes(t.dueTime);
    if (startMin === null || startMin < DAY_START_MIN) continue;
    raw.push({
      kind: 'task',
      id: t.id,
      startMin,
      endMin: startMin + 45,
      clampedStart: startMin,
      clampedEnd: Math.min(DAY_END_MIN, startMin + 45),
      task: t,
    } as Omit<DayTimelineItem, 'col' | 'totalCols'>);
  }

  for (const n of dayMeetings) {
    const hhmm = n.dateTime && n.dateTime.length >= 16 ? n.dateTime.slice(11, 16) : null;
    const startMin = parseTimeToMinutes(hhmm);
    if (startMin === null || startMin < DAY_START_MIN) continue;
    raw.push({
      kind: 'meeting',
      id: n.id,
      startMin,
      endMin: startMin + 60,
      clampedStart: startMin,
      clampedEnd: Math.min(DAY_END_MIN, startMin + 60),
      note: n,
    } as Omit<DayTimelineItem, 'col' | 'totalCols'>);
  }

  raw.sort(
    (a, b) =>
      a.clampedStart - b.clampedStart ||
      b.clampedEnd - b.clampedStart - (a.clampedEnd - a.clampedStart),
  );

  // Connected-cluster column assignment for overlapping events
  const positioned: DayTimelineItem[] = [];
  let clusterStartIdx = 0;
  let clusterMaxEnd = -1;
  let colEnds: number[] = [];

  const finalizeCluster = (endIdx: number) => {
    const totalCols = Math.max(1, colEnds.length);
    for (let i = clusterStartIdx; i < endIdx; i++) {
      positioned[i].totalCols = totalCols;
    }
  };

  for (const item of raw) {
    if (positioned.length > clusterStartIdx && item.clampedStart >= clusterMaxEnd) {
      finalizeCluster(positioned.length);
      clusterStartIdx = positioned.length;
      colEnds = [];
      clusterMaxEnd = -1;
    }

    let col = colEnds.findIndex((end) => end <= item.clampedStart);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(item.clampedEnd);
    } else {
      colEnds[col] = item.clampedEnd;
    }
    clusterMaxEnd = Math.max(clusterMaxEnd, item.clampedEnd);
    positioned.push({ ...item, col, totalCols: 1 } as DayTimelineItem);
  }

  if (positioned.length > clusterStartIdx) {
    finalizeCluster(positioned.length);
  }

  return { timedBlocks: positioned, earlyOrAllDayPlanIds };
}

function getWeekDateKeys(anchorDateKey: string): string[] {
  const [y, m, d] = anchorDateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const sunOffset = -dt.getDay();
  return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(anchorDateKey, sunOffset + i));
}

function getMonthCells(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = firstDay.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: Array<{ dateKey: string; dayNum: number; inMonth: boolean }> = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    cells.push({
      dateKey: toLocalDateKey(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function CalendarView() {
  const plans = useAppStore((s) => s.plans);
  const tasks = useAppStore((s) => s.tasks);
  const boards = useAppStore((s) => s.boards);
  const notes = useAppStore((s) => s.notes);
  const quickNotes = useAppStore((s) => s.quickNotes);
  const sessions = useAppStore((s) => s.sessions);

  const addPlan = useAppStore((s) => s.addPlan);
  const updatePlan = useAppStore((s) => s.updatePlan);
  const deletePlan = useAppStore((s) => s.deletePlan);
  const convertPlanToTask = useAppStore((s) => s.convertPlanToTask);
  const createMeetingNoteFromPlan = useAppStore((s) => s.createMeetingNoteFromPlan);
  const importCalendarPlans = useAppStore((s) => s.importCalendarPlans);

  const addTask = useAppStore((s) => s.addTask);
  const toggleTaskComplete = useAppStore((s) => s.toggleTaskComplete);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const addNote = useAppStore((s) => s.addNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const setActiveNoteId = useAppStore((s) => s.setActiveNoteId);
  const setActiveQuickNoteId = useAppStore((s) => s.setActiveQuickNoteId);
  const setActiveBoardId = useAppStore((s) => s.setActiveBoardId);
  const setLinkedTask = useAppStore((s) => s.setLinkedTask);
  const setTimerSessionNote = useAppStore((s) => s.setTimerSessionNote);
  const startTimer = useAppStore((s) => s.startTimer);
  const setRoute = useAppStore((s) => s.setRoute);

  const todayKey = toLocalDateKey();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Plan modal state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<CalendarPlan | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [planDate, setPlanDate] = useState(todayKey);
  const [planAllDay, setPlanAllDay] = useState(false);
  const [planStart, setPlanStart] = useState('09:00');
  const [planEnd, setPlanEnd] = useState('10:00');
  const [planColor, setPlanColor] = useState(PLAN_COLORS[0]);
  const [planNotes, setPlanNotes] = useState('');
  const [planTaskId, setPlanTaskId] = useState('');
  const [planBoardId, setPlanBoardId] = useState('');
  const [planNoteId, setPlanNoteId] = useState('');
  const [planQuickNoteId, setPlanQuickNoteId] = useState('');

  // Quick task schedule input in Day Planner
  const [dayTaskTitle, setDayTaskTitle] = useState('');
  const dayTaskInputRef = useRef<HTMLInputElement | null>(null);

  // .ics Import state
  const icsInputRef = useRef<HTMLInputElement | null>(null);
  const [icsEvents, setIcsEvents] = useState<ParsedIcsEvent[] | null>(null);
  const [icsSelectedIds, setIcsSelectedIds] = useState<Set<number>>(new Set());
  const [icsColor, setIcsColor] = useState(PLAN_COLORS[1]);
  const [icsError, setIcsError] = useState<string | null>(null);

  const handleIcsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseIcsContent(text);
      if (parsed.length === 0) {
        setIcsError('No VEVENT entries found in this .ics file.');
        setIcsEvents([]);
        setIcsSelectedIds(new Set());
        return;
      }
      setIcsError(null);
      setIcsEvents(parsed);
      setIcsSelectedIds(new Set(parsed.map((_, idx) => idx)));
    } catch {
      setIcsError('Could not read the selected .ics file.');
      setIcsEvents([]);
      setIcsSelectedIds(new Set());
    }
  };

  const handleConfirmIcsImport = () => {
    if (!icsEvents) return;
    const chosen = icsEvents.filter((_, idx) => icsSelectedIds.has(idx));
    if (chosen.length === 0) {
      setIcsEvents(null);
      return;
    }
    importCalendarPlans(
      chosen.map((ev) => ({
        title: ev.title,
        date: ev.date,
        allDay: ev.allDay,
        startTime: ev.startTime,
        endTime: ev.endTime,
        notes: ev.notes,
        color: icsColor,
      })),
    );
    selectDateAndSync(chosen[0].date);
    setIcsEvents(null);
    setIcsError(null);
  };

  // Unified right-click menu for days, plans, tasks, and meetings
  const [contextMenu, setContextMenu] = useState<
    | { kind: 'day'; x: number; y: number; dateKey: string; planCount: number }
    | { kind: 'plan'; x: number; y: number; plan: CalendarPlan }
    | { kind: 'task'; x: number; y: number; task: Task }
    | { kind: 'meeting'; x: number; y: number; note: Note }
    | null
  >(null);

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

  const cells = useMemo(
    () => getMonthCells(cursorMonth.year, cursorMonth.month),
    [cursorMonth.year, cursorMonth.month],
  );

  const weekDateKeys = useMemo(() => getWeekDateKeys(selectedDate), [selectedDate]);

  const monthLabel = new Date(cursorMonth.year, cursorMonth.month, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' },
  );

  const periodLabel = useMemo(() => {
    if (viewMode === 'year') return String(cursorMonth.year);
    if (viewMode === 'day') {
      const [y, m, d] = selectedDate.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (viewMode === 'week') {
      const startKey = weekDateKeys[0];
      const endKey = weekDateKeys[6];
      const [sy, sm, sd] = startKey.split('-').map(Number);
      const [ey, em, ed] = endKey.split('-').map(Number);
      const sDt = new Date(sy, sm - 1, sd);
      const eDt = new Date(ey, em - 1, ed);
      const sStr = sDt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const eStr = eDt.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return `${sStr} – ${eStr}`;
    }
    return monthLabel;
  }, [viewMode, cursorMonth.year, selectedDate, weekDateKeys, monthLabel]);

  const selectDateAndSync = (dateKey: string) => {
    setSelectedDate(dateKey);
    const [y, m] = dateKey.split('-').map(Number);
    setCursorMonth({ year: y, month: m - 1 });
  };

  const goPeriod = (delta: number) => {
    if (viewMode === 'day') {
      selectDateAndSync(addDaysToDateKey(selectedDate, delta));
      return;
    }
    if (viewMode === 'week') {
      selectDateAndSync(addDaysToDateKey(selectedDate, delta * 7));
      return;
    }
    if (viewMode === 'year') {
      setCursorMonth((prev) => ({ year: prev.year + delta, month: prev.month }));
      return;
    }
    setCursorMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const goToday = () => {
    const now = new Date();
    setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelectedDate(toLocalDateKey(now));
  };

  const openNewPlanModal = (
    date = selectedDate,
    opts?: { startHour?: number; allDay?: boolean },
  ) => {
    setEditingPlan(null);
    setPlanTitle('');
    setPlanDate(date);
    const isAllDay = opts?.allDay ?? false;
    const startH = opts?.startHour ?? 9;
    const endH = Math.min(23, startH + 1);
    setPlanAllDay(isAllDay);
    setPlanStart(`${String(startH).padStart(2, '0')}:00`);
    setPlanEnd(`${String(endH).padStart(2, '0')}:00`);
    setPlanColor(PLAN_COLORS[0]);
    setPlanNotes('');
    setPlanTaskId('');
    setPlanBoardId('');
    setPlanNoteId('');
    setPlanQuickNoteId('');
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: CalendarPlan) => {
    setEditingPlan(plan);
    setPlanTitle(plan.title);
    setPlanDate(plan.date);
    const isAllDay = Boolean(plan.allDay || (!plan.startTime && !plan.endTime));
    setPlanAllDay(isAllDay);
    setPlanStart(plan.startTime ?? '09:00');
    setPlanEnd(plan.endTime ?? '10:00');
    setPlanColor(plan.color);
    setPlanNotes(plan.notes);
    setPlanTaskId(plan.linkedTaskId ?? '');
    setPlanBoardId(plan.linkedBoardId ?? '');
    setPlanNoteId(plan.linkedNoteId ?? '');
    setPlanQuickNoteId(plan.linkedQuickNoteId ?? '');
    setPlanModalOpen(true);
  };

  const savePlanModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitle.trim()) return;
    const payload = {
      title: planTitle.trim(),
      date: planDate || selectedDate,
      allDay: planAllDay,
      startTime: planAllDay ? null : planStart || null,
      endTime: planAllDay ? null : planEnd || null,
      color: planColor,
      notes: planNotes,
      linkedTaskId: planTaskId || null,
      linkedBoardId: planBoardId || null,
      linkedNoteId: planNoteId || null,
      linkedQuickNoteId: planQuickNoteId || null,
    };

    if (editingPlan) {
      updatePlan(editingPlan.id, payload);
    } else {
      addPlan(payload);
    }
    setSelectedDate(payload.date);
    setPlanModalOpen(false);
  };

  const plansByDate = useMemo(() => {
    const map = new Map<string, CalendarPlan[]>();
    for (const p of plans) {
      const list = map.get(p.date) ?? [];
      list.push(p);
      map.set(p.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99');
      });
    }
    return map;
  }, [plans]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [tasks]);

  const notesByDate = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of notes) {
      if (!n.dateTime) continue;
      const key = n.dateTime.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(n);
      map.set(key, list);
    }
    return map;
  }, [notes]);

  const focusByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      if (s.phase !== 'focus') continue;
      const key = toLocalDateKey(new Date(s.startedAt));
      map.set(key, (map.get(key) ?? 0) + s.actualSeconds);
    }
    return map;
  }, [sessions]);

  const dayPlans = useMemo(() => plansByDate.get(selectedDate) ?? [], [plansByDate, selectedDate]);

  const dayTasks = useMemo(() => tasksByDate.get(selectedDate) ?? [], [tasksByDate, selectedDate]);

  const dayMeetings = useMemo(
    () => notesByDate.get(selectedDate) ?? [],
    [notesByDate, selectedDate],
  );

  const dayFocusSeconds = useMemo(
    () => focusByDate.get(selectedDate) ?? 0,
    [focusByDate, selectedDate],
  );

  const handleStartPlanPomodoro = (plan: CalendarPlan) => {
    setLinkedTask(plan.linkedTaskId ?? null);
    setTimerSessionNote(plan.title);
    startTimer();
    setRoute('timer');
  };

  const selectedDateFormatted = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }, [selectedDate]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar & Planner</h1>
          <p className="text-sm text-muted-foreground">
            Plan your days and connect plans directly with tasks, boards, notes, and Pomodoro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-card p-0.5">
            {(['day', 'week', 'month', 'year'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  if (mode === 'day' || mode === 'week') {
                    const [y, m] = selectedDate.split('-').map(Number);
                    setCursorMonth({ year: y, month: m - 1 });
                  }
                  setViewMode(mode);
                }}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                  viewMode === mode
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-xl border border-border bg-card p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Previous ${viewMode}`}
              onClick={() => goPeriod(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={goToday} className="text-xs px-2.5">
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Next ${viewMode}`}
              onClick={() => goPeriod(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleIcsFileChange}
            className="hidden"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => icsInputRef.current?.click()}
            title="Import events from an .ics calendar file"
          >
            <Upload className="h-4 w-4" />
            <span>Import .ics</span>
          </Button>
          <Button size="sm" onClick={() => openNewPlanModal(selectedDate)}>
            <CalendarPlus className="h-4 w-4" />
            <span>New Plan</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Calendar Main Canvas (Day / Week / Month / Year) */}
        <Card className="xl:col-span-8 p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold tracking-tight">{periodLabel}</h2>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-primary" /> Plans
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Tasks
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Meetings
              </span>
            </div>
          </div>

          {viewMode === 'month' && (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground pb-1">
                {WEEKDAY_HEADERS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {cells.map((cell) => {
                  const cellPlans = plansByDate.get(cell.dateKey) ?? [];
                  const cellTasks = tasksByDate.get(cell.dateKey) ?? [];
                  const cellNotes = notesByDate.get(cell.dateKey) ?? [];
                  const cellFocusSecs = focusByDate.get(cell.dateKey) ?? 0;

                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDate;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateKey)}
                      onDoubleClick={() => openNewPlanModal(cell.dateKey)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedDate(cell.dateKey);
                        setContextMenu({
                          kind: 'day',
                          x: e.clientX,
                          y: e.clientY,
                          dateKey: cell.dateKey,
                          planCount: cellPlans.length,
                        });
                      }}
                      className={cn(
                        'min-h-[86px] sm:min-h-[96px] rounded-xl border p-1.5 text-left flex flex-col justify-between transition-colors',
                        cell.inMonth ? 'bg-card' : 'bg-secondary/25 opacity-55',
                        isSelected
                          ? 'border-primary ring-1 ring-primary/40 bg-primary/[0.04]'
                          : 'border-border/70 hover:bg-accent/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={cn(
                            'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums',
                            isToday && 'bg-primary text-primary-foreground font-semibold',
                          )}
                        >
                          {cell.dayNum}
                        </span>
                        {cellFocusSecs > 0 && (
                          <span className="text-[10px] text-primary font-medium tabular-nums">
                            {formatMinutesLabel(cellFocusSecs)}
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 mt-1 overflow-hidden">
                        {cellPlans.slice(0, 2).map((p) => (
                          <div
                            key={p.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setSelectedDate(cell.dateKey);
                              setContextMenu({ kind: 'plan', x: e.clientX, y: e.clientY, plan: p });
                            }}
                            className="truncate rounded px-1 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: `${p.color}20`,
                              color: p.color,
                            }}
                          >
                            {p.allDay ? 'All day · ' : p.startTime ? `${p.startTime} ` : ''}
                            {p.title}
                          </div>
                        ))}
                        {cellTasks.slice(0, 2).map((t) => (
                          <div
                            key={t.id}
                            className={cn(
                              'truncate rounded bg-amber-500/12 px-1 py-0.5 text-[10px] text-amber-700 dark:text-amber-300',
                              t.completed && 'line-through opacity-60',
                            )}
                          >
                            {t.title}
                          </div>
                        ))}
                        {cellNotes.slice(0, 1).map((n) => (
                          <div
                            key={n.id}
                            className="truncate rounded bg-emerald-500/12 px-1 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                          >
                            {n.title}
                          </div>
                        ))}
                        {cellPlans.length + cellTasks.length + cellNotes.length > 4 && (
                          <span className="text-[9px] text-muted-foreground pl-1">
                            +{cellPlans.length + cellTasks.length + cellNotes.length - 4} more
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {viewMode === 'week' && (
            <div className="overflow-x-auto pb-1">
              <div className="grid grid-cols-7 gap-2 min-w-[680px]">
                {weekDateKeys.map((dateKey, idx) => {
                  const [y, m, d] = dateKey.split('-').map(Number);
                  const colPlans = plansByDate.get(dateKey) ?? [];
                  const colTasks = tasksByDate.get(dateKey) ?? [];
                  const colNotes = notesByDate.get(dateKey) ?? [];
                  const colFocusSecs = focusByDate.get(dateKey) ?? 0;
                  const isToday = dateKey === todayKey;
                  const isSelected = dateKey === selectedDate;
                  const monthShort = new Date(y, m - 1, d).toLocaleDateString(undefined, {
                    month: 'short',
                  });

                  return (
                    <div
                      key={dateKey}
                      onClick={() => selectDateAndSync(dateKey)}
                      onDoubleClick={() => openNewPlanModal(dateKey)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        selectDateAndSync(dateKey);
                        setContextMenu({
                          kind: 'day',
                          x: e.clientX,
                          y: e.clientY,
                          dateKey,
                          planCount: colPlans.length,
                        });
                      }}
                      className={cn(
                        'min-h-[420px] rounded-xl border p-2 flex flex-col gap-2 cursor-pointer transition-colors',
                        isSelected
                          ? 'border-primary ring-1 ring-primary/40 bg-primary/[0.04]'
                          : 'border-border/70 bg-card hover:bg-accent/30',
                      )}
                    >
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <div>
                          <p className="text-[10px] font-medium uppercase text-muted-foreground">
                            {WEEKDAY_HEADERS[idx]}
                          </p>
                          <p className="text-xs text-muted-foreground">{monthShort}</p>
                        </div>
                        <span
                          className={cn(
                            'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                            isToday && 'bg-primary text-primary-foreground',
                          )}
                        >
                          {d}
                        </span>
                      </div>

                      {colFocusSecs > 0 && (
                        <div className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary tabular-nums text-center">
                          {formatMinutesLabel(colFocusSecs)} focus
                        </div>
                      )}

                      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                        {colPlans.map((p) => (
                          <div
                            key={p.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditPlanModal(p);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              selectDateAndSync(dateKey);
                              setContextMenu({ kind: 'plan', x: e.clientX, y: e.clientY, plan: p });
                            }}
                            className="rounded-lg px-2 py-1.5 text-[11px] font-medium leading-tight hover:opacity-90"
                            style={{
                              backgroundColor: `${p.color}22`,
                              color: p.color,
                              borderLeft: `3px solid ${p.color}`,
                            }}
                          >
                            <div className="truncate">{p.title}</div>
                            <div className="text-[10px] opacity-80 mt-0.5">
                              {p.allDay
                                ? 'All day'
                                : p.startTime
                                  ? `${formatTime12h(p.startTime)}${p.endTime ? ` – ${formatTime12h(p.endTime)}` : ''}`
                                  : 'Plan'}
                            </div>
                          </div>
                        ))}

                        {colTasks.map((t) => (
                          <div
                            key={t.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTaskId(t.id);
                              setRoute('todo');
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              selectDateAndSync(dateKey);
                              setContextMenu({ kind: 'task', x: e.clientX, y: e.clientY, task: t });
                            }}
                            className={cn(
                              'rounded-lg bg-amber-500/12 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-200',
                              t.completed && 'line-through opacity-60',
                            )}
                          >
                            <div className="truncate font-medium">{t.title}</div>
                            {t.dueTime && (
                              <div className="text-[10px] opacity-75">
                                {formatTime12h(t.dueTime)}
                              </div>
                            )}
                          </div>
                        ))}

                        {colNotes.map((n) => (
                          <div
                            key={n.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveNoteId(n.id);
                              setRoute('notes');
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              selectDateAndSync(dateKey);
                              setContextMenu({
                                kind: 'meeting',
                                x: e.clientX,
                                y: e.clientY,
                                note: n,
                              });
                            }}
                            className="rounded-lg bg-emerald-500/12 px-2 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200"
                          >
                            <div className="truncate font-medium">{n.title}</div>
                            {n.dateTime && n.dateTime.length >= 16 && (
                              <div className="text-[10px] opacity-75">
                                {formatTime12h(n.dateTime.slice(11, 16))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'day' && (() => {
            const { timedBlocks, earlyOrAllDayPlanIds } = buildDayTimelineBlocks(
              dayPlans,
              dayTasks,
              dayMeetings,
            );
            const topPlans = dayPlans.filter((p) => earlyOrAllDayPlanIds.has(p.id));
            const topTasks = dayTasks.filter((t) => {
              const m = parseTimeToMinutes(t.dueTime);
              return m === null || m < DAY_START_MIN;
            });
            const topMeetings = dayMeetings.filter((n) => {
              const hhmm = n.dateTime && n.dateTime.length >= 16 ? n.dateTime.slice(11, 16) : null;
              const m = parseTimeToMinutes(hhmm);
              return m === null || m < DAY_START_MIN;
            });

            return (
              <div className="space-y-3">
                {/* All-day & Unscheduled strip */}
                <div
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      kind: 'day',
                      x: e.clientX,
                      y: e.clientY,
                      dateKey: selectedDate,
                      planCount: dayPlans.length,
                    });
                  }}
                  className="rounded-xl border border-border/80 bg-secondary/25 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      All Day & Unscheduled
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => openNewPlanModal(selectedDate, { allDay: true })}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>All-day plan</span>
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {topPlans.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openEditPlanModal(p)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setContextMenu({ kind: 'plan', x: e.clientX, y: e.clientY, plan: p });
                        }}
                        className="rounded-lg px-2.5 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: `${p.color}22`,
                          color: p.color,
                          borderLeft: `3px solid ${p.color}`,
                        }}
                      >
                        {p.allDay ? 'All day' : formatTime12h(p.startTime)} · {p.title}
                      </button>
                    ))}
                    {topTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setEditingTaskId(t.id);
                          setRoute('todo');
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setContextMenu({ kind: 'task', x: e.clientX, y: e.clientY, task: t });
                        }}
                        className={cn(
                          'rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200',
                          t.completed && 'line-through opacity-60',
                        )}
                      >
                        Task: {t.title}
                      </button>
                    ))}
                    {topMeetings.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setActiveNoteId(n.id);
                          setRoute('notes');
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setContextMenu({ kind: 'meeting', x: e.clientX, y: e.clientY, note: n });
                        }}
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-200"
                      >
                        Meeting: {n.title}
                      </button>
                    ))}
                    {topPlans.length === 0 && topTasks.length === 0 && topMeetings.length === 0 && (
                      <span className="text-xs text-muted-foreground">
                        No all-day or unscheduled items.
                      </span>
                    )}
                  </div>
                </div>

                {/* Proportional Hourly Timeline (blocks span full duration across hours) */}
                <div className="relative rounded-xl border border-border/80 overflow-hidden">
                  <div className="divide-y divide-border/60">
                    {TIMELINE_HOURS.map((hour) => {
                      const hh = String(hour).padStart(2, '0');
                      const hourLabel = formatTime12h(`${hh}:00`);

                      return (
                        <div
                          key={hour}
                          onClick={() => openNewPlanModal(selectedDate, { startHour: hour })}
                          style={{ height: `${HOUR_ROW_PX}px` }}
                          className="flex hover:bg-accent/25 cursor-pointer transition-colors group"
                        >
                          <div className="w-20 shrink-0 border-r border-border/60 px-2.5 py-2 text-[11px] font-medium text-muted-foreground tabular-nums">
                            {hourLabel}
                          </div>
                          <div className="flex-1 flex items-center px-3">
                            <span className="text-[11px] text-muted-foreground/0 group-hover:text-muted-foreground/75 transition-colors">
                              + Click to schedule at {hourLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Positioned Time Blocks */}
                  <div className="pointer-events-none absolute top-0 bottom-0 left-20 right-0">
                    {timedBlocks.map((block) => {
                      const topPx = ((block.clampedStart - DAY_START_MIN) / 60) * HOUR_ROW_PX + 2;
                      const heightPx = Math.max(
                        26,
                        ((block.clampedEnd - block.clampedStart) / 60) * HOUR_ROW_PX - 4,
                      );
                      const leftStyle = `calc(${(block.col / block.totalCols) * 100}% + 4px)`;
                      const widthStyle = `calc(${(1 / block.totalCols) * 100}% - 8px)`;

                      if (block.kind === 'plan') {
                        const p = block.plan;
                        const durationMins = Math.max(0, block.endMin - block.startMin);
                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditPlanModal(p);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setContextMenu({ kind: 'plan', x: e.clientX, y: e.clientY, plan: p });
                            }}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: leftStyle,
                              width: widthStyle,
                              backgroundColor: `${p.color}26`,
                              color: p.color,
                              borderLeft: `3.5px solid ${p.color}`,
                            }}
                            className="pointer-events-auto absolute rounded-xl px-2.5 py-1.5 text-left shadow-sm backdrop-blur-[2px] overflow-hidden flex flex-col justify-start hover:brightness-95 transition"
                          >
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="text-xs font-semibold truncate">{p.title}</span>
                              {durationMins > 0 && (
                                <span className="text-[10px] opacity-80 shrink-0 tabular-nums">
                                  {formatMinutesLabel(durationMins * 60)}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] opacity-85 truncate mt-0.5">
                              {formatTime12h(p.startTime)}
                              {p.endTime ? ` – ${formatTime12h(p.endTime)}` : ''}
                            </span>
                            {heightPx >= 76 && p.notes && (
                              <span className="text-[10px] opacity-75 line-clamp-2 mt-1">
                                {p.notes}
                              </span>
                            )}
                          </button>
                        );
                      }

                      if (block.kind === 'task') {
                        const t = block.task;
                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTaskId(t.id);
                              setRoute('todo');
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setContextMenu({ kind: 'task', x: e.clientX, y: e.clientY, task: t });
                            }}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: leftStyle,
                              width: widthStyle,
                            }}
                            className={cn(
                              'pointer-events-auto absolute rounded-xl border-l-[3.5px] border-amber-500 bg-amber-500/20 px-2.5 py-1 text-left text-xs font-medium text-amber-900 dark:text-amber-100 overflow-hidden shadow-sm',
                              t.completed && 'line-through opacity-60',
                            )}
                          >
                            <div className="truncate font-semibold">{t.title}</div>
                            <div className="text-[10px] opacity-80">
                              Task · {formatTime12h(t.dueTime)}
                            </div>
                          </button>
                        );
                      }

                      const n = block.note;
                      return (
                        <button
                          key={block.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveNoteId(n.id);
                            setRoute('notes');
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu({
                              kind: 'meeting',
                              x: e.clientX,
                              y: e.clientY,
                              note: n,
                            });
                          }}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            left: leftStyle,
                            width: widthStyle,
                          }}
                          className="pointer-events-auto absolute rounded-xl border-l-[3.5px] border-emerald-500 bg-emerald-500/20 px-2.5 py-1 text-left text-xs font-medium text-emerald-900 dark:text-emerald-100 overflow-hidden shadow-sm"
                        >
                          <div className="truncate font-semibold">{n.title}</div>
                          <div className="text-[10px] opacity-80">
                            Meeting · {formatTime12h(n.dateTime.slice(11, 16))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {viewMode === 'year' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 12 }, (_, monthIdx) => {
                const monthCells = getMonthCells(cursorMonth.year, monthIdx);
                const mName = new Date(cursorMonth.year, monthIdx, 1).toLocaleDateString(undefined, {
                  month: 'long',
                });
                const isCurrentMonth =
                  todayKey.startsWith(
                    `${cursorMonth.year}-${String(monthIdx + 1).padStart(2, '0')}`,
                  );

                return (
                  <div
                    key={monthIdx}
                    className="rounded-xl border border-border/70 bg-card/70 p-2.5 space-y-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCursorMonth({ year: cursorMonth.year, month: monthIdx });
                        setViewMode('month');
                      }}
                      className={cn(
                        'w-full text-left text-xs font-semibold px-1 rounded hover:text-primary transition-colors',
                        isCurrentMonth ? 'text-primary' : 'text-foreground',
                      )}
                    >
                      {mName}
                    </button>

                    <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] font-medium text-muted-foreground">
                      {WEEKDAY_HEADERS.map((d) => (
                        <div key={d}>{d[0]}</div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-0.5">
                      {monthCells.map((cell) => {
                        if (!cell.inMonth) {
                          return <div key={cell.dateKey} className="h-7" />;
                        }
                        const cPlans = plansByDate.get(cell.dateKey) ?? [];
                        const cTasks = tasksByDate.get(cell.dateKey) ?? [];
                        const cNotes = notesByDate.get(cell.dateKey) ?? [];
                        const isToday = cell.dateKey === todayKey;
                        const isSelected = cell.dateKey === selectedDate;

                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            onClick={() => selectDateAndSync(cell.dateKey)}
                            onDoubleClick={() => {
                              selectDateAndSync(cell.dateKey);
                              setViewMode('day');
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              selectDateAndSync(cell.dateKey);
                              setContextMenu({
                                kind: 'day',
                                x: e.clientX,
                                y: e.clientY,
                                dateKey: cell.dateKey,
                                planCount: cPlans.length,
                              });
                            }}
                            className={cn(
                              'h-7 rounded-md flex flex-col items-center justify-center text-[11px] tabular-nums transition-colors',
                              isToday
                                ? 'bg-primary text-primary-foreground font-semibold'
                                : isSelected
                                  ? 'bg-primary/15 text-primary ring-1 ring-primary font-semibold'
                                  : 'hover:bg-accent/60',
                            )}
                          >
                            <span className="leading-none">{cell.dayNum}</span>
                            {(cPlans.length > 0 || cTasks.length > 0 || cNotes.length > 0) && (
                              <span className="flex items-center gap-0.5 mt-0.5">
                                {cPlans.length > 0 && (
                                  <span
                                    className={cn(
                                      'h-1 w-1 rounded-full',
                                      isToday ? 'bg-primary-foreground' : 'bg-primary',
                                    )}
                                  />
                                )}
                                {cTasks.length > 0 && (
                                  <span className="h-1 w-1 rounded-full bg-amber-500" />
                                )}
                                {cNotes.length > 0 && (
                                  <span className="h-1 w-1 rounded-full bg-emerald-500" />
                                )}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Selected Day Planner Panel */}
        <Card className="xl:col-span-4 p-4 sm:p-5 space-y-5">
          <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Day Plan
              </p>
              <h2 className="text-base font-semibold tracking-tight">{selectedDateFormatted}</h2>
            </div>
            <div className="flex items-center gap-1.5">
              {dayFocusSeconds > 0 && (
                <Badge variant="outline" className="gap-1 text-primary">
                  <Timer className="h-3 w-3" />
                  {formatMinutesLabel(dayFocusSeconds)}
                </Badge>
              )}
              <Button size="sm" variant="outline" onClick={() => openNewPlanModal(selectedDate)}>
                <Plus className="h-3.5 w-3.5" />
                <span>Plan</span>
              </Button>
            </div>
          </div>

          {/* 1. Scheduled Plans */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Plans ({dayPlans.length})
            </h3>
            {dayPlans.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No plans yet. Click <strong>+ Plan</strong> or double-click any date.
              </p>
            ) : (
              <div className="space-y-2">
                {dayPlans.map((plan) => {
                  const linkedTask = plan.linkedTaskId
                    ? tasks.find((t) => t.id === plan.linkedTaskId)
                    : null;
                  const linkedBoard = plan.linkedBoardId
                    ? boards.find((b) => b.id === plan.linkedBoardId)
                    : null;
                  const linkedNote = plan.linkedNoteId
                    ? notes.find((n) => n.id === plan.linkedNoteId)
                    : null;
                  const linkedQuickNote = plan.linkedQuickNoteId
                    ? quickNotes.find((qn) => qn.id === plan.linkedQuickNoteId)
                    : null;

                  return (
                    <div
                      key={plan.id}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setContextMenu({ kind: 'plan', x: e.clientX, y: e.clientY, plan });
                      }}
                      className="rounded-xl border border-border bg-secondary/35 p-3 space-y-2"
                      style={{ borderLeftWidth: 4, borderLeftColor: plan.color }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{plan.title}</p>
                          {(plan.allDay || plan.startTime || plan.endTime) && (
                            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {plan.allDay
                                ? 'Full day'
                                : `${plan.startTime ? formatTime12h(plan.startTime) : ''}${plan.endTime ? ` – ${formatTime12h(plan.endTime)}` : ''}`}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="Start Pomodoro Focus"
                            aria-label="Start Pomodoro on plan"
                            onClick={() => handleStartPlanPomodoro(plan)}
                          >
                            <Play className="h-3.5 w-3.5 text-primary" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="Edit plan"
                            aria-label="Edit plan"
                            onClick={() => openEditPlanModal(plan)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="Delete plan"
                            aria-label="Delete plan"
                            onClick={() => deletePlan(plan.id)}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {plan.notes && (
                        <p className="text-xs text-muted-foreground whitespace-pre-line">
                          {plan.notes}
                        </p>
                      )}

                      {/* Cross-module Links */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {linkedTask ? (
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(linkedTask.id)}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-medium"
                          >
                            <CheckSquare className="h-2.5 w-2.5" />
                            <span>Task: {linkedTask.title}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => convertPlanToTask(plan.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            + Task
                          </button>
                        )}

                        {linkedBoard && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveBoardId(linkedBoard.id);
                              setRoute('kanban');
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-medium"
                          >
                            <Kanban className="h-2.5 w-2.5" />
                            <span>{linkedBoard.name}</span>
                          </button>
                        )}

                        {linkedNote ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNoteId(linkedNote.id);
                              setRoute('notes');
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-medium"
                          >
                            <FileText className="h-2.5 w-2.5" />
                            <span>{linkedNote.title}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const created = createMeetingNoteFromPlan(plan.id);
                              if (created) {
                                setActiveNoteId(created.id);
                                setRoute('notes');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            + Meeting Note
                          </button>
                        )}

                        {linkedQuickNote && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveQuickNoteId(linkedQuickNote.id);
                              setRoute('quicknotes');
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium"
                          >
                            <StickyNote className="h-2.5 w-2.5" />
                            <span>{linkedQuickNote.heading || 'Note'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Tasks & Kanban Cards Due This Day */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tasks & Kanban ({dayTasks.length})
              </h3>
              <button
                type="button"
                onClick={() => setRoute('todo')}
                className="text-[11px] text-primary hover:underline"
              >
                Open To-Do
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dayTaskTitle.trim()) return;
                addTask({ title: dayTaskTitle.trim(), dueDate: selectedDate });
                setDayTaskTitle('');
              }}
              className="flex gap-1.5"
            >
              <Input
                ref={dayTaskInputRef}
                value={dayTaskTitle}
                onChange={(e) => setDayTaskTitle(e.target.value)}
                placeholder="Add task for this day…"
                aria-label="Add task for selected day"
                className="h-8 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary">
                Add
              </Button>
            </form>

            {dayTasks.length > 0 && (
              <div className="space-y-1.5">
                {dayTasks.map((task) => (
                  <div
                    key={task.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ kind: 'task', x: e.clientX, y: e.clientY, task });
                    }}
                    className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      aria-label={`Toggle ${task.title}`}
                      onClick={() => toggleTaskComplete(task.id)}
                      className={cn(
                        'h-4 w-4 rounded-full border flex items-center justify-center shrink-0',
                        task.completed
                          ? 'bg-primary border-primary text-primary-foreground'
                          : 'border-muted-foreground/40',
                      )}
                    >
                      {task.completed && <Check className="h-2.5 w-2.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(task.id)}
                      className={cn(
                        'flex-1 text-left truncate hover:text-primary',
                        task.completed && 'line-through text-muted-foreground',
                      )}
                    >
                      {task.title}
                    </button>
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full shrink-0',
                        PRIORITY_META[task.priority].dotClass,
                      )}
                    />
                    <button
                      type="button"
                      title="Focus in Pomodoro"
                      aria-label={`Focus on ${task.title}`}
                      onClick={() => {
                        setLinkedTask(task.id);
                        startTimer();
                        setRoute('timer');
                      }}
                      className="text-muted-foreground hover:text-primary"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Meeting Notes Scheduled This Day */}
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Meeting Notes ({dayMeetings.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  const created = addNote({ title: 'Meeting Note', useTemplate: true });
                  updateNote(created.id, { dateTime: `${selectedDate}T09:00` });
                  setActiveNoteId(created.id);
                  setRoute('notes');
                }}
                className="text-[11px] text-primary hover:underline"
              >
                + Meeting Note
              </button>
            </div>
            {dayMeetings.length === 0 ? (
              <p className="text-xs text-muted-foreground">No meetings scheduled this day.</p>
            ) : (
              <div className="space-y-1.5">
                {dayMeetings.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => {
                      setActiveNoteId(note.id);
                      setRoute('notes');
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ kind: 'meeting', x: e.clientX, y: e.clientY, note });
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-left text-xs hover:bg-emerald-500/15"
                  >
                    <span className="font-medium truncate">{note.title}</span>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {note.dateTime.slice(11, 16) || '09:00'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Create / Edit Plan Modal */}
      <Dialog open={planModalOpen} onOpenChange={setPlanModalOpen}>
        <DialogContent className="max-w-md space-y-4 max-h-[90vh] overflow-y-auto">
          <DialogTitle>
            {editingPlan ? 'Edit Plan' : 'New Plan'} ·{' '}
            <span className="text-muted-foreground font-normal text-sm">
              {selectedDateFormatted}
            </span>
          </DialogTitle>
          <form onSubmit={savePlanModal} className="space-y-3 text-sm">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Plan Title</label>
              <Input
                autoFocus
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="e.g. Sprint planning & deep work block"
              />
            </div>

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={planAllDay}
                  onChange={(e) => setPlanAllDay(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Full day</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Start</label>
                  <Input
                    type="time"
                    value={planStart}
                    disabled={planAllDay}
                    onChange={(e) => setPlanStart(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">End</label>
                  <Input
                    type="time"
                    value={planEnd}
                    disabled={planAllDay}
                    onChange={(e) => setPlanEnd(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Color</label>
              <div className="flex items-center gap-2">
                {PLAN_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Plan color ${c}`}
                    onClick={() => setPlanColor(c)}
                    className={cn(
                      'h-5 w-5 rounded-full transition-transform',
                      planColor === c &&
                        'ring-2 ring-offset-2 ring-offset-card ring-foreground scale-110',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Plan Notes</label>
              <Textarea
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Goals, agenda, or reminders…"
                className="min-h-[68px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">Link Task</label>
                <select
                  aria-label="Link task to plan"
                  value={planTaskId}
                  onChange={(e) => setPlanTaskId(e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2"
                >
                  <option value="">None</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Link Kanban Board</label>
                <select
                  aria-label="Link board to plan"
                  value={planBoardId}
                  onChange={(e) => setPlanBoardId(e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2"
                >
                  <option value="">None</option>
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Link Meeting Note</label>
                <select
                  aria-label="Link meeting note to plan"
                  value={planNoteId}
                  onChange={(e) => setPlanNoteId(e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2"
                >
                  <option value="">None</option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Link Simple Note</label>
                <select
                  aria-label="Link simple note to plan"
                  value={planQuickNoteId}
                  onChange={(e) => setPlanQuickNoteId(e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-background px-2"
                >
                  <option value="">None</option>
                  {quickNotes.map((qn) => (
                    <option key={qn.id} value={qn.id}>
                      {qn.heading || 'New Note'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setPlanModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingPlan ? 'Save Plan' : 'Create Plan'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Unified Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 230),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 280),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          {contextMenu.kind === 'day' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  openNewPlanModal(contextMenu.dateKey);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-primary" />
                <span>New Plan on {contextMenu.dateKey}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSelectedDate(contextMenu.dateKey);
                  setContextMenu(null);
                  window.setTimeout(() => dayTaskInputRef.current?.focus(), 0);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Schedule Task Here</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const created = addNote({
                    title: 'Meeting Note',
                    dateTime: `${contextMenu.dateKey}T09:00`,
                    useTemplate: true,
                  });
                  setActiveNoteId(created.id);
                  setContextMenu(null);
                  setRoute('notes');
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                <span>New Meeting Note</span>
              </button>
              {contextMenu.planCount > 0 && (
                <div className="border-t border-border my-1 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      for (const p of plans.filter((pl) => pl.date === contextMenu.dateKey)) {
                        deletePlan(p.id);
                      }
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Plans for Day</span>
                  </button>
                </div>
              )}
            </>
          )}

          {contextMenu.kind === 'plan' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  openEditPlanModal(contextMenu.plan);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Edit Plan</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const p = contextMenu.plan;
                  addPlan({
                    title: `${p.title} (copy)`,
                    date: p.date,
                    allDay: p.allDay,
                    startTime: p.startTime,
                    endTime: p.endTime,
                    notes: p.notes,
                    color: p.color,
                    linkedBoardId: p.linkedBoardId,
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Duplicate Plan</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const p = contextMenu.plan;
                  const nextAllDay = !p.allDay;
                  updatePlan(p.id, {
                    allDay: nextAllDay,
                    startTime: nextAllDay ? null : (p.startTime ?? '09:00'),
                    endTime: nextAllDay ? null : (p.endTime ?? '10:00'),
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span>{contextMenu.plan.allDay ? 'Switch to Timed' : 'Mark as Full Day'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleStartPlanPomodoro(contextMenu.plan);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Play className="h-3.5 w-3.5 text-primary" />
                <span>Start Pomodoro Focus</span>
              </button>
              {!contextMenu.plan.linkedTaskId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    convertPlanToTask(contextMenu.plan.id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Convert to Task</span>
                </button>
              )}
              {!contextMenu.plan.linkedNoteId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const created = createMeetingNoteFromPlan(contextMenu.plan.id);
                    setContextMenu(null);
                    if (created) {
                      setActiveNoteId(created.id);
                      setRoute('notes');
                    }
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
                >
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Create Meeting Note</span>
                </button>
              )}
              <div className="border-t border-border my-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deletePlan(contextMenu.plan.id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Plan</span>
                </button>
              </div>
            </>
          )}

          {contextMenu.kind === 'task' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setEditingTaskId(contextMenu.task.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Open / Edit Task</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleTaskComplete(contextMenu.task.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>{contextMenu.task.completed ? 'Mark Incomplete' : 'Mark Complete'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setLinkedTask(contextMenu.task.id);
                  startTimer();
                  setContextMenu(null);
                  setRoute('timer');
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Play className="h-3.5 w-3.5 text-primary" />
                <span>Start Pomodoro Focus</span>
              </button>
              <div className="border-t border-border my-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteTask(contextMenu.task.id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Task</span>
                </button>
              </div>
            </>
          )}

          {contextMenu.kind === 'meeting' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActiveNoteId(contextMenu.note.id);
                  setContextMenu(null);
                  setRoute('notes');
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Open Meeting Note</span>
              </button>
              <div className="border-t border-border my-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteNote(contextMenu.note.id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Meeting Note</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* .ics Import Preview Dialog */}
      <Dialog
        open={icsEvents !== null}
        onOpenChange={(open) => {
          if (!open) {
            setIcsEvents(null);
            setIcsError(null);
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogTitle>Import .ics Calendar Events</DialogTitle>
          {icsError ? (
            <div className="py-4 space-y-3">
              <p className="text-sm text-destructive">{icsError}</p>
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => setIcsEvents(null)}>
                  Close
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 mt-2">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Found {icsEvents?.length ?? 0} event{(icsEvents?.length ?? 0) === 1 ? '' : 's'}. Select events to import into Calendar Plans.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setIcsSelectedIds(new Set((icsEvents ?? []).map((_, idx) => idx)))
                    }
                    className="text-primary hover:underline"
                  >
                    All
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => setIcsSelectedIds(new Set())}
                    className="text-primary hover:underline"
                  >
                    None
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">Plan color:</span>
                {PLAN_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => setIcsColor(c)}
                    className={cn(
                      'h-5 w-5 rounded-full transition-transform',
                      icsColor === c && 'ring-2 ring-offset-2 ring-foreground scale-110',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-border rounded-xl border border-border">
                {(icsEvents ?? []).map((ev, idx) => {
                  const checked = icsSelectedIds.has(idx);
                  const duplicate = plans.some(
                    (p) => p.date === ev.date && p.title.toLowerCase() === ev.title.toLowerCase(),
                  );
                  return (
                    <label
                      key={`${ev.uid}-${idx}`}
                      className="flex items-start gap-2.5 p-2.5 text-xs hover:bg-accent/40 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setIcsSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          });
                        }}
                        className="mt-0.5 rounded border-border"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium truncate">{ev.title}</span>
                          {duplicate && (
                            <Badge variant="outline" className="text-[10px]">
                              Already in calendar
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {ev.date} ·{' '}
                          {ev.allDay
                            ? 'All day'
                            : ev.startTime
                              ? `${formatTime12h(ev.startTime)}${ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''}`
                              : 'No time'}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" variant="ghost" onClick={() => setIcsEvents(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={icsSelectedIds.size === 0}
                  onClick={handleConfirmIcsImport}
                >
                  Import {icsSelectedIds.size} Event{icsSelectedIds.size === 1 ? '' : 's'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
