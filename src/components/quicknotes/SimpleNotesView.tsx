import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  CheckSquare,
  Code,
  Copy,
  Download,
  Edit3,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pin,
  Plus,
  Quote,
  Search,
  StickyNote,
  Strikethrough,
  Trash2,
  Underline,
} from 'lucide-react';
import { UnderlineExtension } from '@/lib/noteMarkdown';
import { useAppStore } from '@/store/useAppStore';
import type { SimpleNote } from '@/types/models';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

function formatNoteTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function plainBodyToDoc(body: string): Record<string, unknown> {
  const lines = body.split('\n');
  const content = lines.map((line) =>
    line
      ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
      : { type: 'paragraph', content: [] },
  );
  return {
    type: 'doc',
    content: content.length ? content : [{ type: 'paragraph', content: [] }],
  };
}

function getNoteDoc(note: SimpleNote | null): Record<string, unknown> {
  if (!note) return { type: 'doc', content: [{ type: 'paragraph', content: [] }] };
  if (note.contentJson) return note.contentJson;
  return plainBodyToDoc(note.body || '');
}

export function SimpleNotesView() {
  const quickNotes = useAppStore((s) => s.quickNotes);
  const activeQuickNoteId = useAppStore((s) => s.activeQuickNoteId);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);

  const setActiveQuickNoteId = useAppStore((s) => s.setActiveQuickNoteId);
  const addQuickNote = useAppStore((s) => s.addQuickNote);
  const updateQuickNote = useAppStore((s) => s.updateQuickNote);
  const deleteQuickNote = useAppStore((s) => s.deleteQuickNote);

  const [search, setSearch] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    note: SimpleNote;
  } | null>(null);
  const headingInputRef = useRef<HTMLInputElement | null>(null);

  const query = (search || globalSearchQuery).trim().toLowerCase();

  const sortedNotes = useMemo(() => {
    return quickNotes
      .filter((n) => {
        if (!query) return true;
        return `${n.heading} ${n.body}`.toLowerCase().includes(query);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [quickNotes, query]);

  const activeNote =
    quickNotes.find((n) => n.id === activeQuickNoteId) ?? sortedNotes[0] ?? null;

  const editor = useEditor({
    extensions: [
      StarterKit,
      UnderlineExtension,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: 'Start writing… (supports **bold**, *italic*, ~~strike~~, headings, checklists)',
      }),
    ],
    content: getNoteDoc(activeNote),
    onUpdate: ({ editor: ed }) => {
      if (!activeNote) return;
      updateQuickNote(activeNote.id, {
        contentJson: ed.getJSON() as Record<string, unknown>,
        body: ed.getText(),
      });
    },
  });

  // Keep TipTap synced when switching notes
  useEffect(() => {
    if (!editor || !activeNote) return;
    const nextDoc = getNoteDoc(activeNote);
    const currentStr = JSON.stringify(editor.getJSON());
    const nextStr = JSON.stringify(nextDoc);
    if (currentStr !== nextStr) {
      editor.commands.setContent(nextDoc, false);
    }
  }, [activeNote?.id, editor]);

  // Close context menu on outside click, scroll, or Escape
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

  const handleDuplicateNote = (note: SimpleNote) => {
    const copy = addQuickNote(
      note.heading.trim() ? `${note.heading.trim()} (copy)` : 'Untitled Note (copy)',
    );
    updateQuickNote(copy.id, {
      body: note.body,
      contentJson: note.contentJson ?? plainBodyToDoc(note.body),
      pinned: note.pinned,
    });
  };

  const handleExportNoteMarkdown = (note: SimpleNote) => {
    const title = note.heading.trim() || 'Untitled Note';
    const md = `# ${title}\n\n${note.body}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pinnedNotes = sortedNotes.filter((n) => n.pinned);
  const regularNotes = sortedNotes.filter((n) => !n.pinned);

  const renderNoteRow = (note: SimpleNote) => {
    const active = note.id === activeNote?.id;
    const preview = note.body.trim().split('\n')[0] || 'No additional text';
    return (
      <button
        key={note.id}
        type="button"
        onClick={() => setActiveQuickNoteId(note.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ x: e.clientX, y: e.clientY, note });
        }}
        className={cn(
          'w-full rounded-xl px-3 py-2.5 text-left transition-colors space-y-0.5',
          active
            ? 'bg-amber-400/20 dark:bg-amber-400/15 ring-1 ring-amber-500/30'
            : 'hover:bg-accent/70',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold truncate">
            {note.heading.trim() || 'New Note'}
          </p>
          {note.pinned && <Pin className="h-3 w-3 text-amber-500 shrink-0" />}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="shrink-0 tabular-nums">{formatNoteTime(note.updatedAt)}</span>
          <span className="truncate">{preview}</span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
          <p className="text-sm text-muted-foreground">
            Clean rich-text notes with headings, pinning, and right-click actions.
          </p>
        </div>
        <Button size="sm" onClick={() => addQuickNote('')}>
          <Plus className="h-4 w-4" />
          <span>New Note</span>
        </Button>
      </div>

      <Card className="grid grid-cols-1 md:grid-cols-12 overflow-hidden min-h-[72vh]">
        {/* Left Apple-Notes style note list */}
        <div className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-border bg-secondary/25 p-3 space-y-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes…"
              aria-label="Search simple notes"
              className="pl-8 h-8 text-xs bg-background"
            />
          </div>

          <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-0.5">
            {sortedNotes.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <StickyNote className="h-6 w-6 text-muted-foreground/50 mx-auto" />
                <p className="text-xs text-muted-foreground">No notes yet</p>
              </div>
            ) : (
              <>
                {pinnedNotes.length > 0 && (
                  <div className="space-y-1">
                    <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Pinned
                    </p>
                    {pinnedNotes.map(renderNoteRow)}
                  </div>
                )}

                {regularNotes.length > 0 && (
                  <div className="space-y-1">
                    {pinnedNotes.length > 0 && (
                      <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Notes
                      </p>
                    )}
                    {regularNotes.map(renderNoteRow)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Apple-Notes style rich editor */}
        <div className="md:col-span-8 lg:col-span-9 flex flex-col bg-card">
          {activeNote ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 border-b border-border/50">
                <span className="text-xs text-muted-foreground">
                  {new Date(activeNote.updatedAt).toLocaleString([], {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={activeNote.pinned ? 'secondary' : 'ghost'}
                    aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    onClick={() =>
                      updateQuickNote(activeNote.id, { pinned: !activeNote.pinned })
                    }
                  >
                    <Pin className={cn('h-3.5 w-3.5', activeNote.pinned && 'text-amber-500')} />
                    <span className="text-xs">{activeNote.pinned ? 'Pinned' : 'Pin'}</span>
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Delete note"
                    title="Delete note"
                    onClick={() => deleteQuickNote(activeNote.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex-1 flex flex-col px-6 sm:px-10 py-5 space-y-3">
                <input
                  ref={headingInputRef}
                  value={activeNote.heading}
                  onChange={(e) =>
                    updateQuickNote(activeNote.id, { heading: e.target.value })
                  }
                  placeholder="Heading"
                  aria-label="Note heading"
                  className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/45"
                />

                {editor && (
                  <div
                    role="toolbar"
                    aria-label="Note formatting"
                    className="flex flex-wrap items-center gap-1 border-y border-border/60 py-1.5"
                  >
                    <Button
                      size="icon-sm"
                      variant={editor.isActive('bold') ? 'secondary' : 'ghost'}
                      onClick={() => editor.chain().focus().toggleBold().run()}
                      aria-label="Bold"
                      title="Bold (Ctrl/Cmd+B)"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant={editor.isActive('italic') ? 'secondary' : 'ghost'}
                      onClick={() => editor.chain().focus().toggleItalic().run()}
                      aria-label="Italic"
                      title="Italic (Ctrl/Cmd+I)"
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
                      variant={editor.isActive('heading', { level: 2 }) ? 'secondary' : 'ghost'}
                      onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                      aria-label="Subheading"
                      title="Heading"
                    >
                      <Heading2 className="h-3.5 w-3.5" />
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
                      aria-label="Numbered list"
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
                      variant={editor.isActive('blockquote') ? 'secondary' : 'ghost'}
                      onClick={() => editor.chain().focus().toggleBlockquote().run()}
                      aria-label="Quote"
                      title="Quote"
                    >
                      <Quote className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant={editor.isActive('code') || editor.isActive('codeBlock') ? 'secondary' : 'ghost'}
                      onClick={() => editor.chain().focus().toggleCode().run()}
                      aria-label="Inline code"
                      title="Inline code"
                    >
                      <Code className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}

                <EditorContent editor={editor} className="flex-1 min-h-[380px]" />
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <StickyNote className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                Select a note or create a new one to start writing.
              </p>
              <Button size="sm" onClick={() => addQuickNote('')}>
                <Plus className="h-4 w-4" />
                <span>Create Note</span>
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 220),
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 230),
          }}
          className="fixed z-50 w-52 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              updateQuickNote(contextMenu.note.id, { pinned: !contextMenu.note.pinned });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Pin className={cn('h-3.5 w-3.5', contextMenu.note.pinned ? 'text-amber-500' : 'text-muted-foreground')} />
            <span>{contextMenu.note.pinned ? 'Unpin Note' : 'Pin Note'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setActiveQuickNoteId(contextMenu.note.id);
              setContextMenu(null);
              window.setTimeout(() => headingInputRef.current?.focus(), 0);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Rename Heading</span>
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
              handleExportNoteMarkdown(contextMenu.note);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Export Markdown</span>
          </button>

          <div className="border-t border-border my-1 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                deleteQuickNote(contextMenu.note.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Note</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
