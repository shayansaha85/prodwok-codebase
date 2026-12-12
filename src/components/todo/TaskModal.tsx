import { useEffect, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  FileText,
  Link2,
  MessageSquare,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/card';
import { useAppStore } from '@/store/useAppStore';
import type { Priority, RecurrenceRule } from '@/types/models';
import { createId, formatMinutesLabel } from '@/lib/utils';

export function TaskModal() {
  const editingTaskId = useAppStore((s) => s.editingTaskId);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const tasks = useAppStore((s) => s.tasks);
  const boards = useAppStore((s) => s.boards);
  const columns = useAppStore((s) => s.columns);
  const tags = useAppStore((s) => s.tags);
  const notes = useAppStore((s) => s.notes);

  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const addTag = useAppStore((s) => s.addTag);
  const setRoute = useAppStore((s) => s.setRoute);
  const setActiveNoteId = useAppStore((s) => s.setActiveNoteId);

  const task = tasks.find((t) => t.id === editingTaskId) ?? null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [recurring, setRecurring] = useState<RecurrenceRule>('none');
  const [assignee, setAssignee] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');
  const [attachLabel, setAttachLabel] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description);
    setDueDate(task.dueDate ?? '');
    setDueTime(task.dueTime ?? '');
    setPriority(task.priority);
    setRecurring(task.recurring);
    setAssignee(task.assignee);
    setNewSubtask('');
    setNewTag('');
    setAttachLabel('');
    setAttachUrl('');
    setCommentText('');
  }, [task?.id]);

  if (!task) return null;

  const boardCols = columns
    .filter((c) => c.boardId === task.boardId)
    .sort((a, b) => a.order - b.order);
  const linkedNote = task.linkedNoteId ? notes.find((n) => n.id === task.linkedNoteId) : null;

  const commitMeta = () => {
    updateTask(task.id, {
      title: title.trim() || task.title,
      description,
      dueDate: dueDate || null,
      dueTime: dueTime || null,
      priority,
      recurring,
      assignee: assignee.trim() || 'You',
    });
  };

  const handleAddSubtask = () => {
    if (!newSubtask.trim()) return;
    updateTask(task.id, {
      subtasks: [
        ...task.subtasks,
        { id: createId('sub'), title: newSubtask.trim(), completed: false },
      ],
    });
    setNewSubtask('');
  };

  const handleToggleTag = (tagId: string) => {
    const exists = task.tags.includes(tagId);
    updateTask(task.id, {
      tags: exists ? task.tags.filter((id) => id !== tagId) : [...task.tags, tagId],
    });
  };

  const handleCreateTag = () => {
    if (!newTag.trim()) return;
    const tag = addTag(newTag.trim());
    if (!task.tags.includes(tag.id)) {
      updateTask(task.id, { tags: [...task.tags, tag.id] });
    }
    setNewTag('');
  };

  const handleAddAttachment = () => {
    if (!attachUrl.trim()) return;
    const url = attachUrl.trim().startsWith('http') ? attachUrl.trim() : `https://${attachUrl.trim()}`;
    updateTask(task.id, {
      attachments: [
        ...task.attachments,
        { id: createId('att'), label: attachLabel.trim() || url, url },
      ],
    });
    setAttachLabel('');
    setAttachUrl('');
  };

  const handleAddComment = () => {
    if (!commentText.trim()) return;
    updateTask(task.id, {
      comments: [
        ...task.comments,
        {
          id: createId('cmt'),
          author: 'You',
          text: commentText.trim(),
          createdAt: new Date().toISOString(),
        },
      ],
    });
    setCommentText('');
  };

  return (
    <Dialog
      open={Boolean(task)}
      onOpenChange={(open) => {
        if (!open) {
          commitMeta();
          setEditingTaskId(null);
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto space-y-5">
        <DialogTitle className="pr-8">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitMeta}
            aria-label="Task title"
            className="text-base font-semibold border-transparent px-1 focus-visible:border-input"
          />
        </DialogTitle>

        {linkedNote && (
          <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <FileText className="h-3.5 w-3.5 text-primary" />
              Linked from note: <strong className="text-foreground">{linkedNote.title}</strong>
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setActiveNoteId(linkedNote.id);
                setEditingTaskId(null);
                setRoute('notes');
              }}
            >
              Open Note
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Due Date</label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                updateTask(task.id, { dueDate: e.target.value || null });
              }}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Due Time</label>
            <Input
              type="time"
              value={dueTime}
              onChange={(e) => {
                setDueTime(e.target.value);
                updateTask(task.id, { dueTime: e.target.value || null });
              }}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Priority</label>
            <select
              aria-label="Task priority"
              value={priority}
              onChange={(e) => {
                const p = e.target.value as Priority;
                setPriority(p);
                updateTask(task.id, { priority: p });
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Recurring</label>
            <select
              aria-label="Recurring schedule"
              value={recurring}
              onChange={(e) => {
                const r = e.target.value as RecurrenceRule;
                setRecurring(r);
                updateTask(task.id, { recurring: r });
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="none">None</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Kanban Board & Column</label>
            <div className="flex gap-2">
              <select
                aria-label="Board"
                value={task.boardId}
                onChange={(e) => {
                  const newBoardId = e.target.value;
                  const cols = columns.filter((c) => c.boardId === newBoardId).sort((a, b) => a.order - b.order);
                  updateTask(task.id, {
                    boardId: newBoardId,
                    columnId: cols[0]?.id ?? task.columnId,
                  });
                }}
                className="h-9 flex-1 rounded-lg border border-input bg-background px-2 text-xs"
              >
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Column"
                value={task.columnId}
                onChange={(e) => {
                  const colId = e.target.value;
                  const col = boardCols.find((c) => c.id === colId);
                  updateTask(task.id, {
                    columnId: colId,
                    completed: Boolean(col?.isDoneColumn),
                    completedAt: col?.isDoneColumn ? new Date().toISOString() : null,
                  });
                }}
                className="h-9 flex-1 rounded-lg border border-input bg-background px-2 text-xs"
              >
                {boardCols.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Assignee</label>
            <div className="relative">
              <User className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                onBlur={commitMeta}
                className="pl-8"
                placeholder="You"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs text-muted-foreground block mb-1">Description</label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitMeta}
            placeholder="Add context, links, or notes…"
          />
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Tags / Labels</span>
            {task.timeSpentSeconds > 0 && (
              <span className="text-xs text-primary font-medium">
                Focus logged: {formatMinutesLabel(task.timeSpentSeconds)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const selected = task.tags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => handleToggleTag(tag.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors"
                  style={{
                    borderColor: selected ? tag.color : undefined,
                    backgroundColor: selected ? `${tag.color}18` : undefined,
                  }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
                  <span>#{tag.name}</span>
                </button>
              );
            })}
            <div className="flex items-center gap-1">
              <Input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateTag()}
                placeholder="+ new tag"
                className="h-7 w-28 text-xs"
              />
              <Button size="sm" variant="ghost" onClick={handleCreateTag}>
                Add
              </Button>
            </div>
          </div>
        </div>

        {/* Subtasks */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <CheckSquare className="h-3.5 w-3.5" />
            Checklist ({task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length})
          </span>
          <div className="space-y-1.5">
            {task.subtasks.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-2.5 py-1.5">
                <label className="flex items-center gap-2 text-sm cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={st.completed}
                    onChange={() =>
                      updateTask(task.id, {
                        subtasks: task.subtasks.map((item) =>
                          item.id === st.id ? { ...item, completed: !item.completed } : item,
                        ),
                      })
                    }
                    className="h-4 w-4 rounded accent-primary"
                  />
                  <span className={st.completed ? 'line-through text-muted-foreground' : ''}>{st.title}</span>
                </label>
                <button
                  type="button"
                  aria-label="Delete subtask"
                  onClick={() =>
                    updateTask(task.id, {
                      subtasks: task.subtasks.filter((item) => item.id !== st.id),
                    })
                  }
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddSubtask()}
              placeholder="Add checklist item…"
              className="h-8 text-xs"
            />
            <Button size="sm" variant="secondary" onClick={handleAddSubtask}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Attachments (Links) */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5" />
            Attachments
          </span>
          {task.attachments.map((att) => (
            <div key={att.id} className="flex items-center justify-between rounded-lg bg-secondary/40 px-2.5 py-1.5 text-xs">
              <a
                href={att.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-primary hover:underline truncate"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{att.label}</span>
              </a>
              <button
                type="button"
                aria-label="Remove attachment"
                onClick={() =>
                  updateTask(task.id, {
                    attachments: task.attachments.filter((a) => a.id !== att.id),
                  })
                }
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={attachLabel}
              onChange={(e) => setAttachLabel(e.target.value)}
              placeholder="Link label (optional)"
              className="h-8 text-xs"
            />
            <Input
              value={attachUrl}
              onChange={(e) => setAttachUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddAttachment()}
              placeholder="https://..."
              className="h-8 text-xs"
            />
            <Button size="sm" variant="secondary" onClick={handleAddAttachment}>
              Attach
            </Button>
          </div>
        </div>

        {/* Comments */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" />
            Comments ({task.comments.length})
          </span>
          <div className="space-y-1.5">
            {task.comments.map((cmt) => (
              <div key={cmt.id} className="rounded-lg bg-secondary/40 px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <Badge variant="outline">{cmt.author}</Badge>
                  <span>{new Date(cmt.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-foreground pt-1">{cmt.text}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
              placeholder="Write a comment…"
              className="h-8 text-xs"
            />
            <Button size="sm" variant="secondary" onClick={handleAddComment}>
              Post
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-4">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              deleteTask(task.id);
              setEditingTaskId(null);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Task</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              commitMeta();
              setEditingTaskId(null);
            }}
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
