import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckSquare,
  Copy,
  Edit3,
  GripVertical,
  Link2,
  MessageSquare,
  Palette,
  Play,
  Plus,
  Settings2,
  Trash2,
  User,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { Column, KanbanShade, Priority, SwimlaneMode, Task } from '@/types/models';
import { cn, formatShortDate, PRIORITY_META } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export const DEFAULT_KANBAN_SHADES = [
  {
    id: 'neutral',
    label: 'Default Slate',
    swatch: '#8E8E93',
    colClass: 'bg-secondary/45 border-border/70',
    boardClass: '',
  },
  {
    id: 'blue',
    label: 'Ocean Blue',
    swatch: '#0071E3',
    colClass: 'bg-sky-500/[0.08] dark:bg-sky-500/[0.13] border-sky-500/25',
    boardClass: 'bg-sky-500/[0.03] dark:bg-sky-500/[0.05] border border-sky-500/15 p-3 rounded-2xl',
  },
  {
    id: 'mint',
    label: 'Sage Mint',
    swatch: '#34C759',
    colClass: 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.13] border-emerald-500/25',
    boardClass:
      'bg-emerald-500/[0.03] dark:bg-emerald-500/[0.05] border border-emerald-500/15 p-3 rounded-2xl',
  },
  {
    id: 'amber',
    label: 'Warm Sand',
    swatch: '#FF9500',
    colClass: 'bg-amber-500/[0.09] dark:bg-amber-500/[0.13] border-amber-500/25',
    boardClass:
      'bg-amber-500/[0.03] dark:bg-amber-500/[0.05] border border-amber-500/15 p-3 rounded-2xl',
  },
  {
    id: 'lavender',
    label: 'Soft Lavender',
    swatch: '#AF52DE',
    colClass: 'bg-violet-500/[0.08] dark:bg-violet-500/[0.13] border-violet-500/25',
    boardClass:
      'bg-violet-500/[0.03] dark:bg-violet-500/[0.05] border border-violet-500/15 p-3 rounded-2xl',
  },
  {
    id: 'rose',
    label: 'Blush Rose',
    swatch: '#FF2D55',
    colClass: 'bg-rose-500/[0.08] dark:bg-rose-500/[0.13] border-rose-500/25',
    boardClass: 'bg-rose-500/[0.03] dark:bg-rose-500/[0.05] border border-rose-500/15 p-3 rounded-2xl',
  },
] as const;

const DEFAULT_COL_SHADE_BY_TITLE: Record<string, KanbanShade> = {
  backlog: 'neutral',
  'to do': 'blue',
  'in progress': 'amber',
  review: 'lavender',
  done: 'mint',
};

function getEffectiveColumnShade(column: Column): KanbanShade {
  if (column.shade) return column.shade;
  return DEFAULT_COL_SHADE_BY_TITLE[column.title.trim().toLowerCase()] ?? 'neutral';
}

function resolveColumnShade(shade?: KanbanShade) {
  const preset = DEFAULT_KANBAN_SHADES.find((s) => s.id === shade);
  if (preset) {
    return {
      colClass: preset.colClass,
      colStyle: undefined as React.CSSProperties | undefined,
    };
  }
  if (shade && /^#[0-9a-fA-F]{6}$/.test(shade)) {
    return {
      colClass: '',
      colStyle: { backgroundColor: `${shade}16`, borderColor: `${shade}38` },
    };
  }
  return {
    colClass: DEFAULT_KANBAN_SHADES[0].colClass,
    colStyle: undefined as React.CSSProperties | undefined,
  };
}

type KanbanContextMenuState =
  | { kind: 'card'; x: number; y: number; task: Task }
  | { kind: 'column'; x: number; y: number; column: Column }
  | null;

function KanbanCardItem({
  task,
  onOpen,
  onContextMenu,
}: {
  task: Task;
  onOpen: (taskId: string) => void;
  onContextMenu: (e: React.MouseEvent, task: Task) => void;
}) {
  const tags = useAppStore((s) => s.tags);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'card', task },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const pMeta = PRIORITY_META[task.priority];
  const doneSubs = task.subtasks.filter((s) => s.completed).length;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(task.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e, task);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(task.id);
        }
      }}
      className={cn(
        'rounded-xl border border-border bg-card p-3 shadow-sm hover:border-primary/40 transition-all cursor-grab active:cursor-grabbing space-y-2 text-left',
        isDragging && 'opacity-40 ring-2 ring-primary',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            'text-sm font-medium leading-snug',
            task.completed && 'line-through text-muted-foreground',
          )}
        >
          {task.title}
        </p>
        <Badge className={cn(pMeta.badgeClass, 'shrink-0')}>{pMeta.label}</Badge>
      </div>

      {task.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {task.tags.map((tid) => {
            const tag = tags.find((t) => t.id === tid);
            if (!tag) return null;
            return (
              <span
                key={tag.id}
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: `${tag.color}18`, color: tag.color }}
              >
                #{tag.name}
              </span>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-0.5">
        <div className="flex items-center gap-2.5">
          {task.dueDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatShortDate(task.dueDate)}
            </span>
          )}
          {task.subtasks.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              {doneSubs}/{task.subtasks.length}
            </span>
          )}
          {task.attachments.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Link2 className="h-3 w-3" />
              {task.attachments.length}
            </span>
          )}
          {task.comments.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {task.comments.length}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1">
          <User className="h-3 w-3" />
          {task.assignee}
        </span>
      </div>
    </div>
  );
}

function KanbanColumnBox({
  column,
  cards,
  onAddCard,
  onOpenCard,
  onCardContextMenu,
  onColumnContextMenu,
  onUpdateColumnShade,
  onOpenColSettings,
}: {
  column: Column;
  cards: Task[];
  onAddCard: (columnId: string, title: string) => void;
  onOpenCard: (taskId: string) => void;
  onCardContextMenu: (e: React.MouseEvent, task: Task) => void;
  onColumnContextMenu: (e: React.MouseEvent, column: Column) => void;
  onUpdateColumnShade: (columnId: string, shade: KanbanShade | undefined) => void;
  onOpenColSettings: (column: Column) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);

  const effectiveShade = getEffectiveColumnShade(column);
  const colShade = resolveColumnShade(effectiveShade);

  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `col:${column.id}`,
    data: { type: 'column', column },
  });

  const { setNodeRef: setDropRef } = useDroppable({
    id: `drop:${column.id}`,
    data: { type: 'column-drop', columnId: column.id },
  });

  const style: React.CSSProperties = {
    ...colShade.colStyle,
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overWip = column.wipLimit !== null && cards.length > column.wipLimit;

  const submitNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddCard(column.id, newTitle.trim());
    setNewTitle('');
    setAdding(false);
  };

  return (
    <div
      ref={setSortableRef}
      style={style}
      onContextMenu={(e) => {
        e.preventDefault();
        onColumnContextMenu(e, column);
      }}
      className={cn(
        'w-full min-w-0 flex flex-col rounded-2xl border p-3 space-y-3',
        colShade.colClass,
        overWip && 'border-amber-500/70 ring-1 ring-amber-500/30',
        isDragging && 'opacity-50',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            aria-label={`Reorder column ${column.title}`}
            {...attributes}
            {...listeners}
            className="text-muted-foreground hover:text-foreground cursor-grab p-0.5"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <h3 className="text-sm font-semibold truncate">{column.title}</h3>
          <Badge variant="outline" className="tabular-nums">
            {cards.length}
            {column.wipLimit !== null ? `/${column.wipLimit}` : ''}
          </Badge>
        </div>

        <div className="flex items-center gap-1">
          {overWip && (
            <span
              title={`WIP limit (${column.wipLimit}) exceeded`}
              className="text-amber-500 inline-flex items-center"
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          )}
          <Button
            variant={paletteOpen ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label={`Change shade for ${column.title}`}
            title="Column shade"
            onClick={() => setPaletteOpen((v) => !v)}
          >
            <Palette className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Configure column ${column.title}`}
            onClick={() => onOpenColSettings(column)}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {paletteOpen && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-card/85 border border-border/70 px-2.5 py-2">
          {DEFAULT_KANBAN_SHADES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Set ${column.title} shade ${s.label}`}
              title={s.label}
              onClick={() => {
                onUpdateColumnShade(column.id, s.id);
                setPaletteOpen(false);
              }}
              className={cn(
                'h-4 w-4 rounded-full transition-transform hover:scale-110',
                column.shade === s.id && 'ring-2 ring-offset-1 ring-foreground',
              )}
              style={{ backgroundColor: s.swatch }}
            />
          ))}
          <input
            type="color"
            aria-label={`Custom shade for ${column.title}`}
            title="Custom column shade"
            value={
              column.shade && /^#[0-9a-fA-F]{6}$/.test(column.shade)
                ? column.shade
                : '#e59600'
            }
            onChange={(e) => onUpdateColumnShade(column.id, e.target.value)}
            className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
          />
          {column.shade && (
            <button
              type="button"
              onClick={() => {
                onUpdateColumnShade(column.id, undefined);
                setPaletteOpen(false);
              }}
              className="ml-auto text-[10px] text-muted-foreground hover:text-foreground"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {overWip && (
        <div className="rounded-lg bg-amber-500/12 border border-amber-500/30 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300">
          WIP limit reached ({cards.length}/{column.wipLimit})
        </div>
      )}

      <div ref={setDropRef} className="flex-1 space-y-2.5 min-h-[120px]">
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCardItem
              key={card.id}
              task={card}
              onOpen={onOpenCard}
              onContextMenu={onCardContextMenu}
            />
          ))}
        </SortableContext>
      </div>

      {adding ? (
        <form onSubmit={submitNewCard} className="space-y-2">
          <Input
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Card title…"
            className="h-8 text-xs bg-card"
          />
          <div className="flex gap-1.5">
            <Button type="submit" size="sm">
              Add
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          onClick={() => setAdding(true)}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add card</span>
        </Button>
      )}
    </div>
  );
}

export function KanbanView() {
  const boards = useAppStore((s) => s.boards);
  const columns = useAppStore((s) => s.columns);
  const tasks = useAppStore((s) => s.tasks);
  const tags = useAppStore((s) => s.tags);
  const activeBoardId = useAppStore((s) => s.activeBoardId);

  const setActiveBoardId = useAppStore((s) => s.setActiveBoardId);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const setRoute = useAppStore((s) => s.setRoute);
  const setLinkedTask = useAppStore((s) => s.setLinkedTask);
  const startTimer = useAppStore((s) => s.startTimer);
  const addBoard = useAppStore((s) => s.addBoard);
  const deleteBoard = useAppStore((s) => s.deleteBoard);
  const addColumn = useAppStore((s) => s.addColumn);
  const updateColumn = useAppStore((s) => s.updateColumn);
  const deleteColumn = useAppStore((s) => s.deleteColumn);
  const reorderColumns = useAppStore((s) => s.reorderColumns);
  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const moveTaskInKanban = useAppStore((s) => s.moveTaskInKanban);

  const [swimlane, setSwimlane] = useState<SwimlaneMode>('none');
  const [contextMenu, setContextMenu] = useState<KanbanContextMenuState>(null);
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newColOpen, setNewColOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [newColWip, setNewColWip] = useState('');
  const [newColShade, setNewColShade] = useState<KanbanShade>('neutral');
  const [editingCol, setEditingCol] = useState<Column | null>(null);
  const [colTitleDraft, setColTitleDraft] = useState('');
  const [colWipDraft, setColWipDraft] = useState('');
  const [colShadeDraft, setColShadeDraft] = useState<KanbanShade | undefined>(undefined);
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null);

  const activeBoard = boards.find((b) => b.id === activeBoardId) ?? boards[0];
  const boardCols = useMemo(
    () =>
      columns
        .filter((c) => c.boardId === activeBoard?.id)
        .sort((a, b) => a.order - b.order),
    [columns, activeBoard?.id],
  );

  const boardTasks = useMemo(
    () => tasks.filter((t) => t.boardId === activeBoard?.id).sort((a, b) => a.order - b.order),
    [tasks, activeBoard?.id],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current;
    if (data?.type === 'card') {
      setActiveDragTask(data.task as Task);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragTask(null);
    const { active, over } = event;
    if (!over || !activeBoard) return;

    const activeData = active.data.current;
    const overData = over.data.current;

    // 1. Reorder Columns
    if (activeData?.type === 'column') {
      const activeColId = String(active.id).replace('col:', '');
      const overColId = String(over.id).startsWith('col:')
        ? String(over.id).replace('col:', '')
        : overData?.columnId
          ? String(overData.columnId)
          : null;
      if (!overColId || activeColId === overColId) return;
      const oldIdx = boardCols.findIndex((c) => c.id === activeColId);
      const newIdx = boardCols.findIndex((c) => c.id === overColId);
      if (oldIdx < 0 || newIdx < 0) return;
      const reordered = arrayMove(boardCols, oldIdx, newIdx).map((c) => c.id);
      reorderColumns(activeBoard.id, reordered);
      return;
    }

    // 2. Move Card
    if (activeData?.type === 'card') {
      const taskId = String(active.id);
      let targetColId: string | null = null;
      let targetIndex = 0;

      if (overData?.type === 'column-drop') {
        targetColId = String(overData.columnId);
        targetIndex = boardTasks.filter((t) => t.columnId === targetColId).length;
      } else if (overData?.type === 'column') {
        targetColId = (overData.column as Column).id;
        targetIndex = boardTasks.filter((t) => t.columnId === targetColId).length;
      } else if (overData?.type === 'card') {
        const overTask = overData.task as Task;
        targetColId = overTask.columnId;
        const colCards = boardTasks.filter((t) => t.columnId === targetColId && t.id !== taskId);
        targetIndex = colCards.findIndex((t) => t.id === overTask.id);
        if (targetIndex < 0) targetIndex = colCards.length;
      }

      if (targetColId) {
        moveTaskInKanban(taskId, targetColId, targetIndex);
      }
    }
  };

  const openColSettings = (col: Column) => {
    setEditingCol(col);
    setColTitleDraft(col.title);
    setColWipDraft(col.wipLimit !== null ? String(col.wipLimit) : '');
    setColShadeDraft(col.shade);
  };

  const swimlaneGroups = useMemo(() => {
    if (swimlane === 'none') return [{ key: 'all', label: '', filter: () => true }];
    if (swimlane === 'priority') {
      return (['urgent', 'high', 'medium', 'low'] as const).map((p) => ({
        key: p,
        label: PRIORITY_META[p].label,
        filter: (t: Task) => t.priority === p,
      }));
    }
    const groups = tags.map((tag) => ({
      key: tag.id,
      label: `#${tag.name}`,
      filter: (t: Task) => t.tags.includes(tag.id),
    }));
    groups.push({
      key: 'untagged',
      label: 'Untagged',
      filter: (t: Task) => t.tags.length === 0,
    });
    return groups;
  }, [swimlane, tags]);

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

  const openCardMenu = (e: React.MouseEvent, task: Task) => {
    setContextMenu({ kind: 'card', x: e.clientX, y: e.clientY, task });
  };

  const openColumnMenu = (e: React.MouseEvent, column: Column) => {
    setContextMenu({ kind: 'column', x: e.clientX, y: e.clientY, column });
  };

  const canAddColumn = boardCols.length < 5;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kanban Boards</h1>
          <p className="text-sm text-muted-foreground">
            Up to 5 full-width columns; drag cards or reorder columns directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select board"
            value={activeBoard?.id ?? ''}
            onChange={(e) => setActiveBoardId(e.target.value)}
            className="h-9 rounded-xl border border-input bg-card px-3 text-sm font-medium"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Swimlane grouping"
            value={swimlane}
            onChange={(e) => setSwimlane(e.target.value as SwimlaneMode)}
            className="h-9 rounded-xl border border-input bg-card px-3 text-xs"
          >
            <option value="none">Swimlanes: Off</option>
            <option value="priority">Group by Priority</option>
            <option value="tag">Group by Tag</option>
          </select>

          <Button
            size="sm"
            variant="outline"
            disabled={!canAddColumn}
            title={canAddColumn ? 'Add a new column (max 5)' : 'Maximum of 5 columns reached'}
            onClick={() => setNewColOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{canAddColumn ? 'Add Column' : 'Max 5 Columns'}</span>
          </Button>
          <Button size="sm" onClick={() => setNewBoardOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>New Board</span>
          </Button>
          {boards.length > 1 && activeBoard && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Delete current board"
              onClick={() => deleteBoard(activeBoard.id)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Board Area */}
      <div>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          {swimlane === 'none' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr gap-3 w-full items-start">
              <SortableContext
                items={boardCols.map((c) => `col:${c.id}`)}
                strategy={horizontalListSortingStrategy}
              >
                {boardCols.map((col) => (
                  <KanbanColumnBox
                    key={col.id}
                    column={col}
                    cards={boardTasks.filter((t) => t.columnId === col.id)}
                    onAddCard={(columnId, title) =>
                      addTask({ title, boardId: activeBoard?.id, columnId })
                    }
                    onOpenCard={(id) => setEditingTaskId(id)}
                    onCardContextMenu={openCardMenu}
                    onColumnContextMenu={openColumnMenu}
                    onUpdateColumnShade={(colId, shade) => updateColumn(colId, { shade })}
                    onOpenColSettings={openColSettings}
                  />
                ))}
              </SortableContext>
            </div>
          ) : (
            <div className="space-y-6">
              {swimlaneGroups.map((lane) => {
                const laneTasks = boardTasks.filter(lane.filter);
                return (
                  <div key={lane.key} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold">{lane.label}</h2>
                      <Badge variant="outline">{laneTasks.length}</Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr gap-3 w-full items-start">
                      {boardCols.map((col) => {
                        const colCards = laneTasks.filter((t) => t.columnId === col.id);
                        const colShade = resolveColumnShade(getEffectiveColumnShade(col));
                        return (
                          <Card
                            key={`${lane.key}_${col.id}`}
                            style={colShade.colStyle}
                            className={cn('w-full min-w-0 p-3 space-y-2', colShade.colClass)}
                          >
                            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                              <span>{col.title}</span>
                              <span>{colCards.length}</span>
                            </div>
                            <div className="space-y-2">
                              {colCards.map((card) => (
                                <KanbanCardItem
                                  key={card.id}
                                  task={card}
                                  onOpen={(id) => setEditingTaskId(id)}
                                  onContextMenu={openCardMenu}
                                />
                              ))}
                              {colCards.length === 0 && (
                                <p className="text-[11px] text-muted-foreground/60 py-2 text-center">
                                  Empty
                                </p>
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <DragOverlay>
            {activeDragTask ? (
              <div className="rounded-xl border border-primary bg-card p-3 shadow-xl w-72">
                <p className="text-sm font-medium">{activeDragTask.title}</p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* New Board Dialog */}
      <Dialog open={newBoardOpen} onOpenChange={setNewBoardOpen}>
        <DialogContent className="max-w-sm space-y-4">
          <DialogTitle>Create Kanban Board</DialogTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newBoardName.trim()) return;
              addBoard(newBoardName.trim());
              setNewBoardName('');
              setNewBoardOpen(false);
            }}
            className="space-y-3"
          >
            <Input
              autoFocus
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              placeholder="Board name (e.g. Q4 Launch)"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setNewBoardOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Board</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Column Dialog */}
      <Dialog open={newColOpen} onOpenChange={setNewColOpen}>
        <DialogContent className="max-w-sm space-y-4">
          <DialogTitle>Add Column</DialogTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newColTitle.trim() || !activeBoard) return;
              const wip = newColWip.trim() ? Math.max(1, Number(newColWip)) : null;
              addColumn(activeBoard.id, newColTitle.trim(), wip, newColShade);
              setNewColTitle('');
              setNewColWip('');
              setNewColShade('neutral');
              setNewColOpen(false);
            }}
            className="space-y-3"
          >
            <Input
              autoFocus
              value={newColTitle}
              onChange={(e) => setNewColTitle(e.target.value)}
              placeholder="Column title"
            />
            <Input
              type="number"
              min={1}
              value={newColWip}
              onChange={(e) => setNewColWip(e.target.value)}
              placeholder="WIP limit (optional)"
            />
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">
                Column Shade
              </label>
              <div className="flex items-center gap-2">
                {DEFAULT_KANBAN_SHADES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`New column shade ${s.label}`}
                    title={s.label}
                    onClick={() => setNewColShade(s.id)}
                    className={cn(
                      'h-5 w-5 rounded-full transition-transform',
                      newColShade === s.id &&
                        'ring-2 ring-offset-2 ring-offset-card ring-foreground scale-110',
                    )}
                    style={{ backgroundColor: s.swatch }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom new column shade"
                  title="Custom shade"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(newColShade) ? newColShade : '#e59600'
                  }
                  onChange={(e) => setNewColShade(e.target.value)}
                  className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setNewColOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Column</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Column Settings Dialog */}
      <Dialog open={Boolean(editingCol)} onOpenChange={(o) => !o && setEditingCol(null)}>
        <DialogContent className="max-w-sm space-y-4">
          <DialogTitle>Column Settings</DialogTitle>
          {editingCol && (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Column Title</label>
                <Input value={colTitleDraft} onChange={(e) => setColTitleDraft(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  WIP Limit (leave blank for none)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={colWipDraft}
                  onChange={(e) => setColWipDraft(e.target.value)}
                  placeholder="No limit"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  Column Shade
                </label>
                <div className="flex items-center gap-2">
                  {DEFAULT_KANBAN_SHADES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Column shade ${s.label}`}
                      title={s.label}
                      onClick={() => setColShadeDraft(s.id)}
                      className={cn(
                        'h-5 w-5 rounded-full transition-transform',
                        colShadeDraft === s.id &&
                          'ring-2 ring-offset-2 ring-offset-card ring-foreground scale-110',
                      )}
                      style={{ backgroundColor: s.swatch }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom column shade"
                    value={
                      colShadeDraft && /^#[0-9a-fA-F]{6}$/.test(colShadeDraft)
                        ? colShadeDraft
                        : '#e59600'
                    }
                    onChange={(e) => setColShadeDraft(e.target.value)}
                    className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  />
                  {colShadeDraft && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setColShadeDraft(undefined)}
                      className="text-xs h-6 px-2"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                {boardCols.length > 1 ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      deleteColumn(editingCol.id);
                      setEditingCol(null);
                    }}
                  >
                    Delete Column
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    updateColumn(editingCol.id, {
                      title: colTitleDraft.trim() || editingCol.title,
                      wipLimit: colWipDraft.trim() ? Math.max(1, Number(colWipDraft)) : null,
                      shade: colShadeDraft,
                    });
                    setEditingCol(null);
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 236),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 320),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-1"
        >
          {contextMenu.kind === 'card' ? (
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
                <span>Open / Edit Card</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const t = contextMenu.task;
                  addTask({
                    title: `${t.title} (copy)`,
                    description: t.description,
                    dueDate: t.dueDate,
                    dueTime: t.dueTime,
                    priority: t.priority,
                    tagIds: t.tags,
                    recurring: t.recurring,
                    boardId: t.boardId,
                    columnId: t.columnId,
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Duplicate Card</span>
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

              <div className="border-t border-border my-1 pt-1 px-2 py-1 space-y-1">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Priority
                </p>
                <div className="grid grid-cols-4 gap-1">
                  {(['low', 'medium', 'high', 'urgent'] as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        updateTask(contextMenu.task.id, { priority: p });
                        setContextMenu(null);
                      }}
                      className={cn(
                        'rounded-md py-1 text-[10px] font-medium capitalize transition-colors',
                        contextMenu.task.priority === p
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-secondary/70 hover:bg-secondary',
                      )}
                    >
                      {p === 'medium' ? 'Med' : p}
                    </button>
                  ))}
                </div>
              </div>

              {boardCols.length > 1 && (
                <div className="border-t border-border my-1 pt-1 space-y-0.5">
                  <p className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Move to
                  </p>
                  {boardCols
                    .filter((c) => c.id !== contextMenu.task.columnId)
                    .map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          moveTaskInKanban(contextMenu.task.id, col.id, 0);
                          setContextMenu(null);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1 hover:bg-accent text-left"
                      >
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="truncate">{col.title}</span>
                      </button>
                    ))}
                </div>
              )}

              <div className="border-t border-border pt-1">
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
                  <span>Delete Card</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  openColSettings(contextMenu.column);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Column Settings / Rename</span>
              </button>

              <div className="border-t border-border my-1 pt-1.5 px-2.5 pb-1 space-y-1.5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Column Shade
                </p>
                <div className="flex items-center gap-1.5">
                  {DEFAULT_KANBAN_SHADES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      title={s.label}
                      aria-label={`Context shade ${s.label}`}
                      onClick={() => {
                        updateColumn(contextMenu.column.id, { shade: s.id });
                        setContextMenu(null);
                      }}
                      className={cn(
                        'h-4 w-4 rounded-full transition-transform hover:scale-110',
                        contextMenu.column.shade === s.id &&
                          'ring-2 ring-offset-1 ring-foreground',
                      )}
                      style={{ backgroundColor: s.swatch }}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-border pt-1">
                <button
                  type="button"
                  role="menuitem"
                  disabled={boardCols.length <= 1}
                  onClick={() => {
                    deleteColumn(contextMenu.column.id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Column</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
