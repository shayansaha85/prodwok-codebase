import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  Check,
  CheckSquare,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { BookmarkItem } from '@/types/models';
import { cn, formatDateTimeLabel, toLocalDateKey } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

type BookmarkFilter = 'pending' | 'completed';

const DEFAULT_CATEGORIES = ['Reading', 'Article', 'Video', 'Docs', 'Tool', 'Inspiration'];

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function getWebsiteLogoUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    if (!host || !host.includes('.')) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
  } catch {
    return null;
  }
}

export function BookmarksView() {
  const bookmarks = useAppStore((s) => s.bookmarks);
  const globalSearchQuery = useAppStore((s) => s.globalSearchQuery);

  const addBookmark = useAppStore((s) => s.addBookmark);
  const updateBookmark = useAppStore((s) => s.updateBookmark);
  const deleteBookmark = useAppStore((s) => s.deleteBookmark);
  const addTask = useAppStore((s) => s.addTask);
  const addPlan = useAppStore((s) => s.addPlan);
  const setRoute = useAppStore((s) => s.setRoute);

  const [filter, setFilter] = useState<BookmarkFilter>('pending');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [brokenLogos, setBrokenLogos] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    bookmark: BookmarkItem;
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

  // Quick-add state
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('Reading');
  const [tagsInput, setTagsInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<BookmarkItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    addBookmark({
      url: urlInput,
      title: titleInput,
      category: categoryInput || 'Reading',
      tags: parsedTags,
      notes: notesInput,
    });

    setUrlInput('');
    setTitleInput('');
    setTagsInput('');
    setNotesInput('');
  };

  const openEditModal = (bm: BookmarkItem) => {
    setEditing(bm);
    setEditTitle(bm.title);
    setEditUrl(bm.url);
    setEditCategory(bm.category);
    setEditNotes(bm.notes);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editUrl.trim()) return;
    updateBookmark(editing.id, {
      title: editTitle.trim() || extractDomain(editUrl),
      url: /^https?:\/\//i.test(editUrl.trim()) ? editUrl.trim() : `https://${editUrl.trim()}`,
      category: editCategory.trim() || 'Reading',
      notes: editNotes,
    });
    setEditing(null);
  };

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const b of bookmarks) {
      if (b.category) set.add(b.category);
    }
    return Array.from(set);
  }, [bookmarks]);

  const counts = useMemo(
    () => ({
      pending: bookmarks.filter((b) => !b.read).length,
      completed: bookmarks.filter((b) => b.read).length,
    }),
    [bookmarks],
  );

  const query = (search || globalSearchQuery).trim().toLowerCase();

  const filtered = useMemo(() => {
    return bookmarks.filter((b) => {
      if (filter === 'pending' && b.read) return false;
      if (filter === 'completed' && !b.read) return false;
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (query) {
        const hay = `${b.title} ${b.url} ${b.notes} ${b.category} ${b.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [bookmarks, filter, categoryFilter, query]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Read Later & Bookmarks</h1>
        <p className="text-sm text-muted-foreground">
          Save articles, docs, videos, and links in a clean list to revisit later.
        </p>
      </div>

      {/* Add Bookmark Card */}
      <Card className="p-4 space-y-3">
        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste URL (e.g. https://developer.mozilla.org/...)"
              aria-label="Bookmark URL"
              className="flex-1 min-w-[220px]"
            />
            <Input
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Title (optional)"
              aria-label="Bookmark title"
              className="w-full sm:w-52"
            />
            <select
              aria-label="Bookmark category"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
              {showAdvanced ? 'Less' : 'Notes & Tags'}
            </Button>
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              <span>Save Link</span>
            </Button>
          </div>

          {showAdvanced && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <Input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Tags (comma-separated, e.g. design, research)"
                className="h-8 text-xs"
              />
              <Input
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Short note…"
                className="h-8 text-xs"
              />
            </div>
          )}
        </form>
      </Card>

      {/* Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['pending', 'Pending', counts.pending],
              ['completed', 'Completed', counts.completed],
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bookmarks…"
              className="pl-8 h-8 w-48 text-xs"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bookmarks List View */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Bookmark className="h-8 w-8 text-muted-foreground/60 mx-auto" />
          <p className="text-sm font-medium">No bookmarks in this view</p>
          <p className="text-xs text-muted-foreground">
            Paste any link above to build your personal read-later list.
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {filtered.map((bm) => {
            const domain = extractDomain(bm.url);
            const logoUrl = brokenLogos.has(bm.id) ? null : getWebsiteLogoUrl(bm.url);

            return (
              <div
                key={bm.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({ x: e.clientX, y: e.clientY, bookmark: bm });
                }}
                className={cn(
                  'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-accent/40 transition-colors group',
                  bm.read && 'opacity-70',
                )}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  {/* Website Logo */}
                  <div className="h-9 w-9 rounded-lg border border-border/70 bg-secondary/40 flex items-center justify-center shrink-0 overflow-hidden">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={`${domain} logo`}
                        onError={() =>
                          setBrokenLogos((prev) => new Set(prev).add(bm.id))
                        }
                        className="h-5 w-5 object-contain"
                      />
                    ) : (
                      <Globe className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(bm)}
                        className={cn(
                          'text-left text-sm font-medium hover:text-primary truncate max-w-full',
                          bm.read && 'line-through text-muted-foreground',
                        )}
                      >
                        {bm.title}
                      </button>
                      <Badge variant="secondary" className="text-[10px]">
                        <Tag className="h-2.5 w-2.5" />
                        {bm.category}
                      </Badge>
                      {bm.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px]">
                          #{tag}
                        </Badge>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <a
                        href={bm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline truncate max-w-xs sm:max-w-md"
                      >
                        <span className="truncate">{domain}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <span>{formatDateTimeLabel(bm.createdAt)}</span>
                      {bm.notes && (
                        <span className="truncate max-w-sm text-foreground/80">
                          · {bm.notes}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-primary" />
                    <span>Open Link</span>
                  </a>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={bm.favorite ? 'Remove favorite' : 'Mark favorite'}
                    onClick={() => updateBookmark(bm.id, { favorite: !bm.favorite })}
                    className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                  >
                    <Star className={cn('h-4 w-4', bm.favorite && 'fill-amber-500 text-amber-500')} />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="h-8 w-8"
                    title="Send to To-Do List"
                    aria-label={`Send ${bm.title} to To-Do List`}
                    onClick={() => {
                      addTask({
                        title: `Read: ${bm.title}`,
                        description: `${bm.url}${bm.notes ? `\n\n${bm.notes}` : ''}`,
                      });
                      setRoute('todo');
                    }}
                  >
                    <CheckSquare className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={bm.read ? 'secondary' : 'outline'}
                    className="h-8 px-2.5 text-xs"
                    onClick={() => updateBookmark(bm.id, { read: !bm.read })}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{bm.read ? 'Completed' : 'Done'}</span>
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${bm.title}`}
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => deleteBookmark(bm.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Edit Bookmark Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>Edit Bookmark</DialogTitle>
          <form onSubmit={handleSaveEdit} className="space-y-3 mt-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Title</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">URL</span>
              <Input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Category</span>
              <Input value={editCategory} onChange={(e) => setEditCategory(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Notes</span>
              <Textarea rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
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
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 290),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              window.open(contextMenu.bookmark.url, '_blank', 'noopener,noreferrer');
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <ExternalLink className="h-3.5 w-3.5 text-primary" />
            <span>Open Link in New Tab</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void navigator.clipboard?.writeText(contextMenu.bookmark.url);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Copy URL</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              openEditModal(contextMenu.bookmark);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Edit Bookmark</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              updateBookmark(contextMenu.bookmark.id, { read: !contextMenu.bookmark.read });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span>{contextMenu.bookmark.read ? 'Move to Pending' : 'Mark Completed'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              updateBookmark(contextMenu.bookmark.id, { favorite: !contextMenu.bookmark.favorite });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <Star className={cn('h-3.5 w-3.5', contextMenu.bookmark.favorite ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground')} />
            <span>{contextMenu.bookmark.favorite ? 'Remove Favorite' : 'Mark Favorite'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const bm = contextMenu.bookmark;
              addTask({
                title: `Read: ${bm.title}`,
                description: `${bm.url}${bm.notes ? `\n\n${bm.notes}` : ''}`,
              });
              setContextMenu(null);
              setRoute('todo');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Send to To-Do List</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const bm = contextMenu.bookmark;
              addPlan({
                title: `Read: ${bm.title}`,
                date: toLocalDateKey(),
                notes: `${bm.url}${bm.notes ? `\n\n${bm.notes}` : ''}`,
              });
              setContextMenu(null);
              setRoute('calendar');
            }}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Schedule in Calendar</span>
          </button>
          <div className="border-t border-border my-1 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                deleteBookmark(contextMenu.bookmark.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Bookmark</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
