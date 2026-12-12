import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { JournalMood } from '@/types/models';
import {
  addDaysToDateKey,
  cn,
  formatMinutesLabel,
  formatShortDate,
  toLocalDateKey,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

const MOODS: Array<{ id: JournalMood; label: string; emoji: string; accent: string }> = [
  { id: 'great', label: 'Great', emoji: '✨', accent: 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  { id: 'good', label: 'Good', emoji: '🙂', accent: 'border-primary/50 bg-primary/12 text-primary' },
  { id: 'neutral', label: 'Neutral', emoji: '😐', accent: 'border-border bg-secondary text-foreground' },
  { id: 'low', label: 'Low', emoji: '🌧️', accent: 'border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  { id: 'stressed', label: 'Stressed', emoji: '⚡', accent: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300' },
];

export function JournalView() {
  const journalEntries = useAppStore((s) => s.journalEntries);
  const tasks = useAppStore((s) => s.tasks);
  const sessions = useAppStore((s) => s.sessions);
  const plans = useAppStore((s) => s.plans);

  const upsertJournalEntry = useAppStore((s) => s.upsertJournalEntry);
  const deleteJournalEntry = useAppStore((s) => s.deleteJournalEntry);
  const addTask = useAppStore((s) => s.addTask);
  const setRoute = useAppStore((s) => s.setRoute);

  const todayKey = toLocalDateKey();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [quickTaskLine, setQuickTaskLine] = useState('');
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const activeEntry = useMemo(
    () => journalEntries.find((e) => e.date === selectedDate) ?? null,
    [journalEntries, selectedDate],
  );

  const sortedEntries = useMemo(
    () => [...journalEntries].sort((a, b) => b.date.localeCompare(a.date)),
    [journalEntries],
  );

  const dayStats = useMemo(() => {
    const focusSecs = sessions
      .filter((s) => s.phase === 'focus' && toLocalDateKey(new Date(s.startedAt)) === selectedDate)
      .reduce((sum, s) => sum + s.actualSeconds, 0);
    const doneTasks = tasks.filter(
      (t) => t.completed && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === selectedDate,
    ).length;
    const dayPlans = plans.filter((p) => p.date === selectedDate).length;
    return { focusSecs, doneTasks, dayPlans };
  }, [sessions, tasks, plans, selectedDate]);

  const formattedDate = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDate]);

  const handleFieldChange = (
    field: 'mood' | 'dailyIntention' | 'gratitude' | 'brainDump' | 'highlights',
    value: string,
  ) => {
    upsertJournalEntry(selectedDate, { [field]: value });
  };

  const handleSendThoughtToTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickTaskLine.trim();
    if (!text) return;
    addTask({ title: text, dueDate: selectedDate });
    setQuickTaskLine('');
    setSentNotice(`Added "${text}" to To-Do List`);
    window.setTimeout(() => setSentNotice(null), 2500);
  };

  const handleExtractBulletTasks = () => {
    const dump = activeEntry?.brainDump ?? '';
    const lines = dump
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[-*•]\s+/.test(l))
      .map((l) => l.replace(/^[-*•]\s+/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setSentNotice('Start lines with "- " in Brain Dump to extract them as tasks.');
      window.setTimeout(() => setSentNotice(null), 3000);
      return;
    }
    for (const title of lines) {
      addTask({ title, dueDate: selectedDate });
    }
    setSentNotice(`Created ${lines.length} task${lines.length === 1 ? '' : 's'} from bullet items.`);
    window.setTimeout(() => setSentNotice(null), 3000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Journal & Brain Dump</h1>
          <p className="text-sm text-muted-foreground">
            Clear your mind, set daily intentions, and turn stray thoughts into tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-card p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous day"
              onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedDate(todayKey)}
              className="text-xs px-2.5"
            >
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next day"
              onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Input
            type="date"
            aria-label="Select journal date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="h-8 w-auto text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Entry Canvas */}
        <Card className="lg:col-span-8 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight">{formattedDate}</h2>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5 text-primary" />
                  {dayStats.focusSecs > 0 ? `${formatMinutesLabel(dayStats.focusSecs)} focused` : '0m focused'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckSquare className="h-3.5 w-3.5 text-emerald-500" />
                  {dayStats.doneTasks} completed
                </span>
                <button
                  type="button"
                  onClick={() => setRoute('calendar')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  {dayStats.dayPlans} plans
                </button>
              </div>
            </div>

            {activeEntry && (
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => deleteJournalEntry(activeEntry.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Day</span>
              </Button>
            )}
          </div>

          {/* Mood Check-in */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">How are you feeling?</p>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => {
                const selected = (activeEntry?.mood ?? 'good') === m.id && Boolean(activeEntry);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleFieldChange('mood', m.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      selected
                        ? m.accent
                        : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <span>{m.emoji}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Intention & Gratitude */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Today’s Main Intention
              </span>
              <Input
                value={activeEntry?.dailyIntention ?? ''}
                onChange={(e) => handleFieldChange('dailyIntention', e.target.value)}
                placeholder="One thing that makes today feel successful…"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                Gratitude / Appreciation
              </span>
              <Input
                value={activeEntry?.gratitude ?? ''}
                onChange={(e) => handleFieldChange('gratitude', e.target.value)}
                placeholder="Something you appreciate today…"
              />
            </label>
          </div>

          {/* Brain Dump */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-muted-foreground">Brain Dump</span>
                <p className="text-[11px] text-muted-foreground">
                  Write freely. Prefix any line with <code className="rounded bg-secondary px-1">- </code> to turn bullets into To-Do tasks.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={handleExtractBulletTasks}>
                <ArrowRight className="h-3.5 w-3.5" />
                <span>Bullets → To-Do</span>
              </Button>
            </div>
            <Textarea
              rows={7}
              value={activeEntry?.brainDump ?? ''}
              onChange={(e) => handleFieldChange('brainDump', e.target.value)}
              placeholder="- Call dentist before 4pm&#10;- Sketch architecture for next sprint&#10;Or just write whatever is on your mind…"
              className="resize-y leading-relaxed"
            />

            <form onSubmit={handleSendThoughtToTask} className="flex gap-2">
              <Input
                value={quickTaskLine}
                onChange={(e) => setQuickTaskLine(e.target.value)}
                placeholder="Quick capture a thought directly as a To-Do task…"
                className="h-9 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary">
                <Plus className="h-3.5 w-3.5" />
                <span>Send to To-Do</span>
              </Button>
            </form>
            {sentNotice && <p className="text-xs text-primary">{sentNotice}</p>}
          </div>

          {/* Evening Highlights */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Wins & Evening Reflection</span>
            <Textarea
              rows={3}
              value={activeEntry?.highlights ?? ''}
              onChange={(e) => handleFieldChange('highlights', e.target.value)}
              placeholder="What went well today? Any lessons for tomorrow?"
            />
          </label>
        </Card>

        {/* Entries Sidebar */}
        <Card className="lg:col-span-4 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-primary" />
              <span>Journal History</span>
            </h3>
            <Badge variant="secondary">{sortedEntries.length}</Badge>
          </div>

          {sortedEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Start typing on any day to create your first journal entry.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {sortedEntries.map((entry) => {
                const moodMeta = MOODS.find((m) => m.id === entry.mood) ?? MOODS[1];
                const isActive = entry.date === selectedDate;
                const snippet =
                  entry.dailyIntention ||
                  entry.brainDump ||
                  entry.highlights ||
                  entry.gratitude ||
                  'Empty entry';

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedDate(entry.date)}
                    className={cn(
                      'w-full text-left rounded-xl border p-3 transition-colors space-y-1',
                      isActive
                        ? 'border-primary bg-primary/[0.05]'
                        : 'border-border/70 hover:bg-accent/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {entry.date === todayKey ? 'Today' : formatShortDate(entry.date)}
                      </span>
                      <span className="text-xs" title={moodMeta.label}>
                        {moodMeta.emoji}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">{snippet}</p>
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
