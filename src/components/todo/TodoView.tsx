import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Filter,
  LayoutGrid,
  List,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { parseQuickTaskInput } from '@/lib/taskParser';
import {
  cn,
  formatMinutesLabel,
  formatShortDate,
  formatTime12h,
  PRIORITY_META,
  PRIORITY_WEIGHT,
  toLocalDateKey,
} from '@/lib/utils';
import type { EisenhowerQuadrant, Priority, Task } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type TodoTab = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';
type SortBy = 'dueDate' | 'priority' | 'createdAt' | 'title';

const QUADRANTS: Array<{
  id: EisenhowerQuadrant;
  title: string;
  subtitle: string;
  accent: string;
  badge: string;
}> = [
  {
    id: 'do',
    title: 'Do First',
    subtitle: 'Urgent & Important',
    accent: 'border-rose-500/35 bg-rose-500/[0.03]',
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
  },
  {
    id: 'schedule',
    title: 'Schedule',
    subtitle: 'Not Urgent & Important',
    accent: 'border-primary/35 bg-primary/[0.03]',
    badge: 'bg-primary/15 text-primary',
  },
  {
    id: 'delegate',
    title: 'Delegate',
    subtitle: 'Urgent & Not Important',
    accent: 'border-amber-500/35 bg-amber-500/[0.03]',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  {
    id: 'eliminate',
    title: 'Eliminate / Later',
    subtitle: 'Not Urgent & Not Important',
    accent: 'border-border bg-secondary/20',
    badge: 'bg-secondary text-muted-foreground',
  },
];

function resolveQuadrant(task: Task, todayKey: string): EisenhowerQuadrant {
  if (task.eisenhowerQuadrant) return task.eisenhowerQuadrant;
  const urgent = task.priority === 'urgent' || Boolean(task.dueDate && task.dueDate <= todayKey);
  const important = task.priority === 'urgent' || task.priority === 'high';
  if (urgent && important) return 'do';
  if (!urgent && important) return 'schedule';
  if (urgent && !important) return 'delegate';
  return 'eliminate';
}

export function TodoView() {
  const tasks = useAppStore((s) => s.tasks);
  const tags = useAppStore((s) => s.tags);
  const customFilters = useAppStore((s) => s.settings.customFilters);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);

  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const toggleTaskComplete = useAppStore((s) => s.toggleTaskComplete);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const addCustomFilter = useAppStore((s) => s.addCustomFilter);
  const deleteCustomFilter = useAppStore((s) => s.deleteCustomFilter);

  const [viewMode, setViewMode] = useState<'list' | 'matrix'>('list');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [tab, setTab] = useState<TodoTab>('today');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortBy>('dueDate');
  const [localSearch, setLocalSearch] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [quickPriority, setQuickPriority] = useState<Priority | 'auto'>('auto');
  const [quickDueDate, setQuickDueDate] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    const base = parseQuickTaskInput(quickInput);
    return {
      ...base,
      dueDate: quickDueDate || base.dueDate,
      priority: quickPriority !== 'auto' ? quickPriority : base.priority,
    };
  }, [quickInput, quickDueDate, quickPriority]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const parsed = parseQuickTaskInput(quickInput);
    if (!parsed.title) return;

    addTask({
      title: parsed.title,
      dueDate: quickDueDate || parsed.dueDate || (tab === 'today' ? toLocalDateKey() : null),
      dueTime: parsed.dueTime,
      priority: quickPriority !== 'auto' ? quickPriority : parsed.priority,
      tagNames: parsed.tags,
      recurring: parsed.recurring,
    });
    setQuickInput('');
    setQuickPriority('auto');
    setQuickDueDate('');
  };

  const todayKey = toLocalDateKey();
  const combinedQuery = (localSearch || globalSearchQuery).trim().toLowerCase();

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (combinedQuery) {
          const hay = `${t.title} ${t.description}`.toLowerCase();
          if (!hay.includes(combinedQuery)) return false;
        }
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (tagFilter !== 'all' && !t.tags.includes(tagFilter)) return false;

        if (activePresetId) {
          const preset = customFilters.find((f) => f.id === activePresetId);
          if (preset) {
            if (preset.priority !== 'all' && t.priority !== preset.priority) return false;
            if (preset.tagId !== 'all' && !t.tags.includes(preset.tagId)) return false;
            if (preset.dueFilter === 'today' && t.dueDate !== todayKey) return false;
            if (preset.dueFilter === 'upcoming' && (!t.dueDate || t.dueDate <= todayKey)) return false;
            if (preset.dueFilter === 'overdue' && (!t.dueDate || t.dueDate >= todayKey || t.completed))
              return false;
            if (preset.dueFilter === 'no_date' && t.dueDate !== null) return false;
          }
          return !t.completed;
        }

        if (tab === 'completed') return t.completed;
        if (t.completed) return false;
        if (tab === 'today') return t.dueDate === todayKey || (!t.dueDate && false);
        if (tab === 'upcoming') return Boolean(t.dueDate && t.dueDate > todayKey);
        if (tab === 'overdue') return Boolean(t.dueDate && t.dueDate < todayKey);
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'createdAt') return b.createdAt.localeCompare(a.createdAt);
        // dueDate ascending, nulls last
        if (!a.dueDate && !b.dueDate) return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [tasks, combinedQuery, priorityFilter, tagFilter, activePresetId, customFilters, tab, sortBy, todayKey]);

  const counts = useMemo(() => {
    const active = tasks.filter((t) => !t.completed);
    return {
      today: active.filter((t) => t.dueDate === todayKey).length,
      upcoming: active.filter((t) => t.dueDate && t.dueDate > todayKey).length,
      overdue: active.filter((t) => t.dueDate && t.dueDate < todayKey).length,
      completed: tasks.filter((t) => t.completed).length,
      all: active.length,
    };
  }, [tasks, todayKey]);

  const handleSavePreset = () => {
    if (!presetName.trim()) return;
    addCustomFilter({
      name: presetName.trim(),
      priority: priorityFilter,
      tagId: tagFilter,
      dueFilter:
        tab === 'today' || tab === 'upcoming' || tab === 'overdue' ? tab : 'all',
    });
    setPresetName('');
    setShowPresetForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">To-Do List</h1>
          <p className="text-sm text-muted-foreground">
            Synced directly with your Kanban boards.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-border bg-card p-0.5 self-start">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
              viewMode === 'list'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <List className="h-3.5 w-3.5" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
              viewMode === 'matrix'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Eisenhower Matrix</span>
          </button>
        </div>
      </div>

      {/* Natural-Language Quick-Add Bar */}
      <Card className="p-3.5 space-y-2.5">
        <form onSubmit={handleQuickAdd} className="flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Sparkles className="h-4 w-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              aria-label="Quick add task"
              placeholder='Quick add: "Submit report tomorrow 5pm #work !high *weekly"'
              className="pl-9 h-10 rounded-xl"
            />
          </div>
          <select
            aria-label="New task priority"
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as Priority | 'auto')}
            className="h-10 rounded-xl border border-input bg-background px-2.5 text-xs font-medium"
          >
            <option value="auto">Priority: Auto</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <Input
            type="date"
            aria-label="New task due date"
            value={quickDueDate}
            onChange={(e) => setQuickDueDate(e.target.value)}
            className="h-10 w-auto rounded-xl text-xs"
          />
          <Button type="submit" className="h-10 rounded-xl px-4">
            <Plus className="h-4 w-4" />
            <span>Add Task</span>
          </Button>
        </form>

        {parsedPreview && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground pl-1">
            <span>Parsed:</span>
            <Badge variant="outline">{parsedPreview.title || '…'}</Badge>
            {parsedPreview.dueDate && (
              <Badge>
                <Calendar className="h-3 w-3" />
                {formatShortDate(parsedPreview.dueDate)}
                {parsedPreview.dueTime ? ` ${formatTime12h(parsedPreview.dueTime)}` : ''}
              </Badge>
            )}
            <Badge className={PRIORITY_META[parsedPreview.priority].badgeClass}>
              {PRIORITY_META[parsedPreview.priority].label}
            </Badge>
            {parsedPreview.recurring !== 'none' && (
              <Badge>
                <Repeat className="h-3 w-3" />
                {parsedPreview.recurring}
              </Badge>
            )}
            {parsedPreview.tags.map((tag) => (
              <Badge key={tag}>#{tag}</Badge>
            ))}
          </div>
        )}
      </Card>

      {/* Views + Custom Filter Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Task views">
          {(
            [
              ['today', 'Today', counts.today],
              ['upcoming', 'Upcoming', counts.upcoming],
              ['overdue', 'Overdue', counts.overdue],
              ['all', 'All Active', counts.all],
              ['completed', 'Completed', counts.completed],
            ] as const
          ).map(([id, label, count]) => {
            const active = !activePresetId && tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActivePresetId(null);
                  setTab(id);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary/80 text-muted-foreground hover:text-foreground',
                )}
              >
                <span>{label}</span>
                <span className="opacity-75 tabular-nums">{count}</span>
              </button>
            );
          })}

          {customFilters.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <div key={preset.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setActivePresetId(active ? null : preset.id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Filter className="h-3 w-3" />
                  <span>{preset.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete filter ${preset.name}`}
                  onClick={() => {
                    if (activePresetId === preset.id) setActivePresetId(null);
                    deleteCustomFilter(preset.id);
                  }}
                  className="ml-0.5 text-muted-foreground hover:text-destructive p-1"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowPresetForm((v) => !v)}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Save Filter</span>
        </Button>
      </div>

      {showPresetForm && (
        <Card className="p-3 flex flex-wrap items-center gap-2">
          <Input
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Custom filter name (uses current priority/tag/view)…"
            className="h-8 max-w-xs text-xs"
          />
          <Button size="sm" onClick={handleSavePreset}>
            Save Preset
          </Button>
        </Card>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter by keyword…"
            aria-label="Filter tasks by keyword"
            className="pl-8 h-8 text-xs"
          />
        </div>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as Priority | 'all')}
          className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          aria-label="Filter by tag"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
        >
          <option value="all">All Tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              #{t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort tasks"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
        >
          <option value="dueDate">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="createdAt">Sort: Newest</option>
          <option value="title">Sort: Alphabetical</option>
        </select>
      </div>

      {viewMode === 'matrix' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {QUADRANTS.map((q) => {
            const quadTasks = tasks.filter((t) => {
              if (t.completed) return false;
              if (combinedQuery) {
                const hay = `${t.title} ${t.description}`.toLowerCase();
                if (!hay.includes(combinedQuery)) return false;
              }
              if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
              if (tagFilter !== 'all' && !t.tags.includes(tagFilter)) return false;
              return resolveQuadrant(t, todayKey) === q.id;
            });

            return (
              <Card
                key={q.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedTaskId) {
                    updateTask(draggedTaskId, { eisenhowerQuadrant: q.id });
                    setDraggedTaskId(null);
                  }
                }}
                className={cn('p-4 min-h-[260px] flex flex-col gap-3 transition-colors', q.accent)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold">{q.title}</h2>
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', q.badge)}>
                        {quadTasks.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{q.subtitle}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      const created = addTask({
                        title: 'New task',
                        priority: q.id === 'do' ? 'urgent' : q.id === 'schedule' ? 'high' : q.id === 'delegate' ? 'medium' : 'low',
                        dueDate: q.id === 'do' || q.id === 'delegate' ? todayKey : null,
                      });
                      updateTask(created.id, { eisenhowerQuadrant: q.id });
                      setEditingTaskId(created.id);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </Button>
                </div>

                <div className="space-y-2 flex-1">
                  {quadTasks.length === 0 ? (
                    <div className="h-32 rounded-xl border border-dashed border-border/70 flex items-center justify-center text-xs text-muted-foreground">
                      Drag a task here or click Add
                    </div>
                  ) : (
                    quadTasks.map((task) => {
                      const pMeta = PRIORITY_META[task.priority];
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          onDragEnd={() => setDraggedTaskId(null)}
                          className="rounded-xl border border-border/80 bg-card p-2.5 shadow-sm flex items-start gap-2.5 group cursor-grab active:cursor-grabbing"
                        >
                          <button
                            type="button"
                            onClick={() => toggleTaskComplete(task.id)}
                            aria-label={`Mark "${task.title}" complete`}
                            className="mt-0.5 h-4 w-4 rounded-full border border-muted-foreground/40 hover:border-primary flex items-center justify-center shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(task.id)}
                              className="text-left text-xs font-medium hover:text-primary truncate block w-full"
                            >
                              {task.title}
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <Badge className={cn('text-[10px]', pMeta.badgeClass)}>{pMeta.label}</Badge>
                              {task.dueDate && (
                                <span className="text-[10px] text-muted-foreground">
                                  {formatShortDate(task.dueDate)}
                                </span>
                              )}
                            </div>
                          </div>
                          <select
                            aria-label={`Move "${task.title}" to quadrant`}
                            value={q.id}
                            onChange={(e) =>
                              updateTask(task.id, {
                                eisenhowerQuadrant: e.target.value as EisenhowerQuadrant,
                              })
                            }
                            className="h-6 rounded-md border border-border bg-secondary/50 px-1 text-[10px] text-muted-foreground"
                          >
                            {QUADRANTS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Task List */
        <Card className="divide-y divide-border overflow-hidden">
          {filteredTasks.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No tasks match this view. Use the quick-add bar above to create one!
            </div>
          ) : (
            filteredTasks.map((task) => {
              const pMeta = PRIORITY_META[task.priority];
              const isOverdue = Boolean(task.dueDate && task.dueDate < todayKey && !task.completed);
              const doneSubs = task.subtasks.filter((s) => s.completed).length;

              return (
                <div
                  key={task.id}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-accent/40 transition-colors group"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.completed}
                    aria-label={`Mark "${task.title}" as ${task.completed ? 'incomplete' : 'complete'}`}
                    onClick={() => toggleTaskComplete(task.id)}
                    className={cn(
                      'mt-0.5 h-5 w-5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                      task.completed
                        ? 'bg-primary border-primary text-primary-foreground'
                        : 'border-muted-foreground/40 hover:border-primary',
                    )}
                  >
                    {task.completed && <Check className="h-3 w-3" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingTaskId(task.id)}
                    className="flex-1 text-left min-w-0 space-y-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          task.completed && 'line-through text-muted-foreground',
                        )}
                      >
                        {task.title}
                      </span>
                      <Badge className={pMeta.badgeClass}>{pMeta.label}</Badge>
                      {task.recurring !== 'none' && (
                        <Badge variant="outline">
                          <Repeat className="h-2.5 w-2.5" />
                          {task.recurring}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                      {task.dueDate && (
                        <span className={cn('inline-flex items-center gap-1', isOverdue && 'text-destructive font-medium')}>
                          <Calendar className="h-3 w-3" />
                          {formatShortDate(task.dueDate)}
                          {task.dueTime ? ` · ${formatTime12h(task.dueTime)}` : ''}
                        </span>
                      )}
                      {task.subtasks.length > 0 && (
                        <span>
                          {doneSubs}/{task.subtasks.length} subtasks
                        </span>
                      )}
                      {task.timeSpentSeconds > 0 && (
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Clock className="h-3 w-3" />
                          {formatMinutesLabel(task.timeSpentSeconds)}
                        </span>
                      )}
                      {task.tags.map((tid) => {
                        const tag = tags.find((tg) => tg.id === tid);
                        if (!tag) return null;
                        return (
                          <span
                            key={tag.id}
                            className="inline-flex items-center gap-1 text-[11px]"
                            style={{ color: tag.color }}
                          >
                            #{tag.name}
                          </span>
                        );
                      })}
                    </div>
                  </button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete task ${task.title}`}
                    onClick={() => deleteTask(task.id)}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })
          )}
        </Card>
      )}
    </div>
  );
}
