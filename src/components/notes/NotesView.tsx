import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import {
  ArrowUpRight,
  Bold,
  CheckSquare,
  Code,
  Copy,
  Download,
  Edit3,
  FileText,
  Heading2,
  Italic,
  Kanban,
  List,
  ListOrdered,
  Plus,
  Printer,
  Search,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline,
  Users,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { Note } from '@/types/models';
import { extractActionItems, noteToMarkdown, UnderlineExtension } from '@/lib/noteMarkdown';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function NotesView() {
  const notes = useAppStore((s) => s.notes);
  const boards = useAppStore((s) => s.boards);
  const tags = useAppStore((s) => s.tags);
  const tasks = useAppStore((s) => s.tasks);
  const activeNoteId = useAppStore((s) => s.activeNoteId);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);

  const setActiveNoteId = useAppStore((s) => s.setActiveNoteId);
  const addNote = useAppStore((s) => s.addNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const convertActionItemToTask = useAppStore((s) => s.convertActionItemToTask);
  const setEditingTaskId = useAppStore((s) => s.setEditingTaskId);
  const addTag = useAppStore((s) => s.addTag);

  const [search, setSearch] = useState('');
  const [attendeeInput, setAttendeeInput] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; note: Note } | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const combinedQuery = (search || globalSearchQuery).trim().toLowerCase();

  const filteredNotes = useMemo(
    () =>
      notes
        .filter((n) => {
          if (!combinedQuery) return true;
          const hay = `${n.title} ${n.attendees.join(' ')} ${n.plainText}`.toLowerCase();
          return hay.includes(combinedQuery);
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [notes, combinedQuery],
  );

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? filteredNotes[0] ?? null;

  const editor = useEditor({
    extensions: [
      StarterKit,
      UnderlineExtension,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: 'Write meeting notes, checklists, code blocks, or tables…',
      }),
    ],
    content: activeNote?.contentJson ?? { type: 'doc', content: [] },
    onUpdate: ({ editor: ed }) => {
      if (!activeNote) return;
      updateNote(activeNote.id, {
        contentJson: ed.getJSON() as Record<string, unknown>,
        plainText: ed.getText(),
      });
    },
  });

  // Sync editor content when switching notes
  useEffect(() => {
    if (!editor || !activeNote) return;
    const currentStr = JSON.stringify(editor.getJSON());
    const nextStr = JSON.stringify(activeNote.contentJson);
    if (currentStr !== nextStr) {
      editor.commands.setContent(activeNote.contentJson, false);
    }
  }, [activeNote?.id, editor]);

  const actionItems = useMemo(
    () => (activeNote ? extractActionItems(activeNote.contentJson) : []),
    [activeNote?.contentJson],
  );

  const linkedTasks = useMemo(
    () => (activeNote ? tasks.filter((t) => t.linkedNoteId === activeNote.id) : []),
    [tasks, activeNote?.id],
  );

  const handleExportMarkdown = (targetNote: Note | null = activeNote) => {
    if (!targetNote) return;
    const md = noteToMarkdown(targetNote);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(targetNote.title || 'meeting-note').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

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

  const handleDuplicateNote = (source: Note) => {
    const copy = addNote({
      title: `${source.title || 'Meeting Note'} (copy)`,
      useTemplate: false,
      linkedBoardId: source.linkedBoardId,
    });
    updateNote(copy.id, {
      dateTime: source.dateTime,
      attendees: [...source.attendees],
      contentJson: source.contentJson,
      plainText: source.plainText,
      tags: [...source.tags],
    });
  };

  const handleExportPdf = () => {
    window.print();
  };

  const handleAddAttendee = () => {
    if (!activeNote || !attendeeInput.trim()) return;
    const name = attendeeInput.trim();
    if (!activeNote.attendees.includes(name)) {
      updateNote(activeNote.id, { attendees: [...activeNote.attendees, name] });
    }
    setAttendeeInput('');
  };

  const handleAddTag = () => {
    if (!activeNote || !newTagInput.trim()) return;
    const tag = addTag(newTagInput.trim());
    if (!activeNote.tags.includes(tag.id)) {
      updateNote(activeNote.id, { tags: [...activeNote.tags, tag.id] });
    }
    setNewTagInput('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Meeting Notes</h1>
          <p className="text-sm text-muted-foreground">
            Structured templates, rich editing, and one-click action-item tasks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => addNote({ title: 'Quick Note', useTemplate: false })}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Blank Note</span>
          </Button>
          <Button
            size="sm"
            onClick={() => addNote({ title: 'Team Sync', useTemplate: true })}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>New From Template</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Notes Sidebar List */}
        <Card className="lg:col-span-4 xl:col-span-3 p-3 space-y-3 no-print">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search full text…"
              aria-label="Search meeting notes"
              className="pl-8 h-8 text-xs"
            />
          </div>

          <div className="space-y-1 max-h-[65vh] overflow-y-auto">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No notes found.</p>
            ) : (
              filteredNotes.map((note) => {
                const active = note.id === activeNote?.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setActiveNoteId(note.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ x: e.clientX, y: e.clientY, note });
                    }}
                    className={cn(
                      'w-full rounded-xl px-3 py-2.5 text-left transition-colors space-y-1',
                      active ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                    )}
                  >
                    <p className="text-sm font-medium truncate">{note.title || 'Untitled'}</p>
                    <p
                      className={cn(
                        'text-[11px] truncate',
                        active ? 'text-primary-foreground/80' : 'text-muted-foreground',
                      )}
                    >
                      {note.dateTime ? new Date(note.dateTime).toLocaleDateString() : ''} ·{' '}
                      {note.attendees.length} attendees
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Active Note Editor */}
        {activeNote ? (
          <div className="lg:col-span-8 xl:col-span-9 space-y-4">
            <Card className="p-5 sm:p-6 space-y-4">
              {/* Top Meta & Export */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <input
                  ref={titleInputRef}
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                  aria-label="Meeting note title"
                  placeholder="Meeting title…"
                  className="text-xl font-semibold tracking-tight bg-transparent outline-none flex-1 min-w-[200px]"
                />
                <div className="flex items-center gap-1.5 no-print">
                  <Button variant="outline" size="sm" onClick={() => handleExportMarkdown()}>
                    <Download className="h-3.5 w-3.5" />
                    <span>Markdown</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleExportPdf}>
                    <Printer className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete note"
                    onClick={() => deleteNote(activeNote.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Date, Linked Board, Attendees */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-muted-foreground block mb-1">Meeting Date & Time</label>
                  <Input
                    type="datetime-local"
                    value={activeNote.dateTime}
                    onChange={(e) => updateNote(activeNote.id, { dateTime: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-muted-foreground block mb-1 flex items-center gap-1">
                    <Kanban className="h-3 w-3" />
                    Linked Kanban Board
                  </label>
                  <select
                    aria-label="Linked Kanban board"
                    value={activeNote.linkedBoardId ?? ''}
                    onChange={(e) =>
                      updateNote(activeNote.id, { linkedBoardId: e.target.value || null })
                    }
                    className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="">None</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Attendees */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1 mr-1">
                    <Users className="h-3.5 w-3.5" />
                    Attendees:
                  </span>
                  {activeNote.attendees.map((person) => (
                    <Badge key={person} variant="secondary" className="gap-1">
                      {person}
                      <button
                        type="button"
                        aria-label={`Remove ${person}`}
                        onClick={() =>
                          updateNote(activeNote.id, {
                            attendees: activeNote.attendees.filter((a) => a !== person),
                          })
                        }
                        className="ml-0.5 hover:text-destructive no-print"
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                  <div className="inline-flex items-center gap-1 no-print">
                    <Input
                      value={attendeeInput}
                      onChange={(e) => setAttendeeInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddAttendee()}
                      placeholder="+ attendee"
                      className="h-6 w-28 text-xs"
                    />
                    <Button size="sm" variant="ghost" onClick={handleAddAttendee}>
                      Add
                    </Button>
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground mr-1">Tags:</span>
                  {tags.map((tag) => {
                    const selected = activeNote.tags.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() =>
                          updateNote(activeNote.id, {
                            tags: selected
                              ? activeNote.tags.filter((id) => id !== tag.id)
                              : [...activeNote.tags, tag.id],
                          })
                        }
                        className="rounded-full border px-2 py-0.5 text-[11px] transition-colors"
                        style={{
                          borderColor: selected ? tag.color : undefined,
                          backgroundColor: selected ? `${tag.color}18` : undefined,
                        }}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                  <div className="inline-flex items-center gap-1 no-print">
                    <Input
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                      placeholder="+ tag"
                      className="h-6 w-20 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* TipTap Formatting Toolbar */}
              {editor && (
                <div className="flex flex-wrap items-center gap-1 border-y border-border py-2 no-print">
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('heading', { level: 2 }) ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                    aria-label="Heading 2"
                    title="Heading"
                  >
                    <Heading2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('bold') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    aria-label="Bold"
                    title="Bold"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('italic') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    aria-label="Italic"
                    title="Italic"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('underline') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleMark('underline').run()}
                    aria-label="Underline"
                    title="Underline (Ctrl/Cmd+U)"
                  >
                    <Underline className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('strike') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleStrike().run()}
                    aria-label="Strikethrough"
                    title="Strikethrough"
                  >
                    <Strikethrough className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('bulletList') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    aria-label="Bullet list"
                    title="Bullet list"
                  >
                    <List className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('orderedList') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    aria-label="Ordered list"
                    title="Numbered list"
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('taskList') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleTaskList().run()}
                    aria-label="Checklist"
                    title="Checklist"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={editor.isActive('codeBlock') ? 'secondary' : 'ghost'}
                    onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                    aria-label="Code block"
                    title="Code block"
                  >
                    <Code className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() =>
                      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
                    }
                    aria-label="Insert table"
                    title="Insert 3x3 table"
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                  </Button>
                  {editor.isActive('table') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => editor.chain().focus().addRowAfter().run()}
                    >
                      + Row
                    </Button>
                  )}
                </div>
              )}

              <EditorContent editor={editor} className="min-h-[300px]" />
            </Card>

            {/* One-Click Action Item -> Task Converter */}
            <Card className="p-4 space-y-3 no-print">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  Action Items ({actionItems.length})
                </h2>
                <span className="text-xs text-muted-foreground">
                  Convert any checklist item into a linked To-Do & Kanban task in one click
                </span>
              </div>

              {actionItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Add a checklist item in your note to convert it into a task here.
                </p>
              ) : (
                <div className="space-y-2">
                  {actionItems.map((item) => {
                    const existingTask = linkedTasks.find(
                      (t) => t.title.toLowerCase() === item.text.toLowerCase(),
                    );
                    return (
                      <div
                        key={`${item.index}_${item.text}`}
                        className="flex items-center justify-between gap-3 rounded-xl bg-secondary/45 px-3 py-2 text-sm"
                      >
                        <span className={item.checked ? 'line-through text-muted-foreground' : ''}>
                          {item.text}
                        </span>
                        {existingTask ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingTaskId(existingTask.id)}
                          >
                            <span>Linked Task</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => convertActionItemToTask(activeNote.id, item.text)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Create Task</span>
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        ) : (
          <Card className="lg:col-span-8 xl:col-span-9 p-12 text-center text-sm text-muted-foreground">
            Create your first meeting note using the button above.
          </Card>
        )}
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 220),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 230),
          }}
          className="fixed z-50 w-52 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5 no-print"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setActiveNoteId(contextMenu.note.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Open Meeting Note</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setActiveNoteId(contextMenu.note.id);
              setContextMenu(null);
              window.setTimeout(() => titleInputRef.current?.focus(), 0);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Rename Title</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleDuplicateNote(contextMenu.note);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Duplicate Note</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleExportMarkdown(contextMenu.note);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Export Markdown</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setActiveNoteId(contextMenu.note.id);
              setContextMenu(null);
              window.setTimeout(() => handleExportPdf(), 50);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Printer className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Export PDF</span>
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
        </div>
      )}
    </div>
  );
}
