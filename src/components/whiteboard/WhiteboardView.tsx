import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Circle,
  Copy,
  Download,
  Edit3,
  Eraser,
  Grid,
  Highlighter,
  Minus,
  PenTool,
  Plus,
  Redo2,
  Save,
  Search,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { WhiteboardDoc, WhiteboardStroke, WhiteboardTextNote } from '@/types/models';
import { cn, createId, formatDateTimeLabel } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

type ToolKind = 'pen' | 'highlighter' | 'line' | 'rect' | 'circle' | 'text' | 'eraser';

const INK_COLORS = [
  '#161615',
  '#E59600',
  '#10B981',
  '#0071E3',
  '#F43F5E',
  '#8B5CF6',
];

const STICKY_BG_COLORS = ['#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3'];
const STROKE_SIZES = [2, 4, 8];

const DRAW_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M12 4v16M4 12h16' stroke='%23ffffff' stroke-width='3.5' stroke-linecap='round'/%3E%3Cpath d='M12 4v16M4 12h16' stroke='%230f172a' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") 12 12, crosshair`;
const ERASER_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='8' fill='%23ffffff' fill-opacity='0.9' stroke='%230f172a' stroke-width='1.8'/%3E%3C/svg%3E") 12 12, cell`;
const TEXT_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M9 5h6M9 19h6M12 5v14' stroke='%23ffffff' stroke-width='3.5' stroke-linecap='round'/%3E%3Cpath d='M9 5h6M9 19h6M12 5v14' stroke='%230f172a' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") 12 12, text`;

export function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function hitTestStroke(
  stroke: WhiteboardStroke,
  x: number,
  y: number,
  threshold = 12,
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    return Math.hypot(x - pts[0].x, y - pts[0].y) <= threshold + stroke.size;
  }

  if (stroke.tool === 'rect') {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    const onLeft = distancePointToSegment(x, y, minX, minY, minX, maxY) <= threshold;
    const onRight = distancePointToSegment(x, y, maxX, minY, maxX, maxY) <= threshold;
    const onTop = distancePointToSegment(x, y, minX, minY, maxX, minY) <= threshold;
    const onBottom = distancePointToSegment(x, y, minX, maxY, maxX, maxY) <= threshold;
    return onLeft || onRight || onTop || onBottom;
  }

  if (stroke.tool === 'circle') {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const rx = Math.max(4, Math.abs(b.x - a.x) / 2);
    const ry = Math.max(4, Math.abs(b.y - a.y) / 2);
    const norm = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2);
    return Math.abs(norm - 1) * Math.min(rx, ry) <= threshold;
  }

  const rad = threshold + stroke.size / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    if (distancePointToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= rad) {
      return true;
    }
  }
  return false;
}

function drawStrokeOnContext(ctx: CanvasRenderingContext2D, stroke: WhiteboardStroke) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.tool === 'highlighter' ? stroke.size * 4 : stroke.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.32 : 1;

  if (stroke.tool === 'line') {
    const start = pts[0];
    const end = pts[pts.length - 1];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'rect') {
    const start = pts[0];
    const end = pts[pts.length - 1];
    ctx.beginPath();
    ctx.strokeRect(
      Math.min(start.x, end.x),
      Math.min(start.y, end.y),
      Math.abs(end.x - start.x),
      Math.abs(end.y - start.y),
    );
    ctx.restore();
    return;
  }

  if (stroke.tool === 'circle') {
    const start = pts[0];
    const end = pts[pts.length - 1];
    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    const rx = Math.max(1, Math.abs(end.x - start.x) / 2);
    const ry = Math.max(1, Math.abs(end.y - start.y) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Smooth curve for pen & highlighter
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) {
    ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
  ctx.restore();
}

function exportBoardAsPng(board: WhiteboardDoc, width = 960, height = 560) {
  const exportCanvas = document.createElement('canvas');
  const scale = 2;
  exportCanvas.width = width * scale;
  exportCanvas.height = height * scale;
  const ctx = exportCanvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  for (const s of board.strokes) {
    drawStrokeOnContext(ctx, s);
  }

  for (const note of board.textNotes) {
    const boxW = 164;
    const lines = note.text.split('\n');
    const boxH = Math.max(44, 18 + lines.length * 16);
    ctx.save();
    ctx.fillStyle = note.bgColor;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(note.x, note.y, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = note.color || '#1e293b';
    ctx.font = '12px Inter, system-ui, sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line.slice(0, 28), note.x + 10, note.y + 20 + idx * 16);
    });
    ctx.restore();
  }

  const a = document.createElement('a');
  a.href = exportCanvas.toDataURL('image/png');
  a.download = `${board.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'whiteboard'}.png`;
  a.click();
}

export function WhiteboardView() {
  const whiteboards = useAppStore((s) => s.whiteboards);
  const addWhiteboard = useAppStore((s) => s.addWhiteboard);
  const updateWhiteboard = useAppStore((s) => s.updateWhiteboard);
  const deleteWhiteboard = useAppStore((s) => s.deleteWhiteboard);
  const addTask = useAppStore((s) => s.addTask);
  const setRoute = useAppStore((s) => s.setRoute);
  const flushLaptopSync = useAppStore((s) => s.flushLaptopSync);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [listSearch, setListSearch] = useState('');
  const [renameTarget, setRenameTarget] = useState<WhiteboardDoc | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [tool, setTool] = useState<ToolKind>('pen');
  const [color, setColor] = useState(INK_COLORS[0]);
  const [size, setSize] = useState(4);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [contextMenu, setContextMenu] = useState<
    | { kind: 'board'; x: number; y: number; board: WhiteboardDoc }
    | { kind: 'canvas'; x: number; y: number; localX: number; localY: number }
    | { kind: 'sticky'; x: number; y: number; note: WhiteboardTextNote }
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

  // Undo / Redo snapshots per board edit session
  const [undoStack, setUndoStack] = useState<
    Array<{ strokes: WhiteboardStroke[]; textNotes: WhiteboardTextNote[] }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ strokes: WhiteboardStroke[]; textNotes: WhiteboardTextNote[] }>
  >([]);

  // Live in-progress stroke while dragging mouse/pointer
  const [draftStroke, setDraftStroke] = useState<WhiteboardStroke | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasDim, setCanvasDim] = useState({ width: 900, height: 540 });

  const draggingNoteRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const activeBoard: WhiteboardDoc | null = useMemo(
    () => (activeId ? whiteboards.find((w) => w.id === activeId) ?? null : null),
    [whiteboards, activeId],
  );

  const filteredBoards = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return [...whiteboards]
      .filter((w) => !q || w.title.toLowerCase().includes(q) || w.sideNotes.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [whiteboards, listSearch]);

  const openBoard = (boardId: string) => {
    setActiveId(boardId);
    setUndoStack([]);
    setRedoStack([]);
  };

  const duplicateBoard = (source: WhiteboardDoc) => {
    const created = addWhiteboard(`${source.title} (Copy)`);
    updateWhiteboard(created.id, {
      strokes: source.strokes.map((s) => ({ ...s, id: createId('stk') })),
      textNotes: source.textNotes.map((n) => ({ ...n, id: createId('wbn') })),
      sideNotes: source.sideNotes,
      background: source.background ?? 'dots',
    });
  };

  const pushUndoSnapshot = useCallback(
    (board: WhiteboardDoc) => {
      setUndoStack((prev) =>
        [...prev, { strokes: board.strokes, textNotes: board.textNotes }].slice(-40),
      );
      setRedoStack([]);
    },
    [],
  );

  const handleUndo = useCallback(() => {
    if (!activeBoard || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [
      ...prev,
      { strokes: activeBoard.strokes, textNotes: activeBoard.textNotes },
    ]);
    setUndoStack((prev) => prev.slice(0, -1));
    updateWhiteboard(activeBoard.id, {
      strokes: previous.strokes,
      textNotes: previous.textNotes,
    });
  }, [activeBoard, undoStack, updateWhiteboard]);

  const handleRedo = useCallback(() => {
    if (!activeBoard || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [
      ...prev,
      { strokes: activeBoard.strokes, textNotes: activeBoard.textNotes },
    ]);
    setRedoStack((prev) => prev.slice(0, -1));
    updateWhiteboard(activeBoard.id, {
      strokes: next.strokes,
      textNotes: next.textNotes,
    });
  }, [activeBoard, redoStack, updateWhiteboard]);

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Measure canvas container cleanly for crisp HiDPI rendering
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !activeBoard) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        setCanvasDim({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 100 && rect.height > 100) {
        setCanvasDim({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeBoard?.id]);

  // Redraw vector strokes onto canvas whenever board strokes or draftStroke change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeBoard) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cssW = canvas.clientWidth || canvasDim.width;
    const cssH = canvas.clientHeight || canvasDim.height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    for (const s of activeBoard.strokes) {
      drawStrokeOnContext(ctx, s);
    }
    if (draftStroke) {
      drawStrokeOnContext(ctx, draftStroke);
    }
  }, [activeBoard, draftStroke, canvasDim]);

  // Sticky note dragging listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = draggingNoteRef.current;
      if (!drag || !activeBoard) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      updateWhiteboard(activeBoard.id, {
        textNotes: activeBoard.textNotes.map((n) =>
          n.id === drag.id
            ? {
                ...n,
                x: Math.max(8, Math.min(canvasDim.width - 140, Math.round(drag.origX + dx))),
                y: Math.max(8, Math.min(canvasDim.height - 60, Math.round(drag.origY + dy))),
              }
            : n,
        ),
      });
    };
    const onUp = () => {
      draggingNoteRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeBoard, canvasDim, updateWhiteboard]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    };
  };

  const eraseAtPoint = (x: number, y: number) => {
    if (!activeBoard) return;
    const hitStroke = activeBoard.strokes.some((s) => hitTestStroke(s, x, y));
    if (hitStroke) {
      pushUndoSnapshot(activeBoard);
      updateWhiteboard(activeBoard.id, {
        strokes: activeBoard.strokes.filter((s) => !hitTestStroke(s, x, y)),
      });
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeBoard) return;
    const pt = getLocalCoords(e);

    if (tool === 'text') {
      pushUndoSnapshot(activeBoard);
      const created: WhiteboardTextNote = {
        id: createId('wbn'),
        x: Math.max(12, Math.min(canvasDim.width - 170, pt.x - 20)),
        y: Math.max(12, Math.min(canvasDim.height - 80, pt.y - 16)),
        text: 'Note…',
        color: '#1e293b',
        bgColor: STICKY_BG_COLORS[activeBoard.textNotes.length % STICKY_BG_COLORS.length],
      };
      updateWhiteboard(activeBoard.id, {
        textNotes: [...activeBoard.textNotes, created],
      });
      setEditingNoteId(created.id);
      setTool('pen');
      return;
    }

    if (tool === 'eraser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      eraseAtPoint(pt.x, pt.y);
      setDraftStroke({
        id: 'eraser_active',
        tool: 'pen',
        color: 'transparent',
        size: 1,
        points: [pt],
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftStroke({
      id: createId('stk'),
      tool,
      color,
      size,
      points: [pt],
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLocalCoords(e);
    setHoverPos(pt);
    if (!draftStroke || !activeBoard) return;

    if (tool === 'eraser' && draftStroke.id === 'eraser_active') {
      eraseAtPoint(pt.x, pt.y);
      return;
    }

    if (
      draftStroke.tool === 'line' ||
      draftStroke.tool === 'rect' ||
      draftStroke.tool === 'circle'
    ) {
      setDraftStroke({
        ...draftStroke,
        points: [draftStroke.points[0], pt],
      });
      return;
    }

    setDraftStroke({
      ...draftStroke,
      points: [...draftStroke.points, pt],
    });
  };

  const handleCanvasPointerUp = () => {
    if (!draftStroke || !activeBoard) return;
    if (draftStroke.id === 'eraser_active') {
      setDraftStroke(null);
      return;
    }
    pushUndoSnapshot(activeBoard);
    updateWhiteboard(activeBoard.id, {
      strokes: [...activeBoard.strokes, draftStroke],
    });
    setDraftStroke(null);
  };

  const handleExplicitSave = async () => {
    await flushLaptopSync();
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleExportPng = () => {
    if (!activeBoard) return;
    exportBoardAsPng(activeBoard, canvasDim.width, canvasDim.height);
  };

  const bgKind = activeBoard?.background ?? 'dots';
  const canvasBgStyle =
    bgKind === 'dots'
      ? {
          backgroundImage: 'radial-gradient(circle, rgba(100,116,139,0.28) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }
      : bgKind === 'grid'
        ? {
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }
        : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {activeBoard && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveId(null)}
              aria-label="Back to whiteboard list"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>All Boards</span>
            </Button>
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Whiteboard</h1>
            <p className="text-sm text-muted-foreground">
              {activeBoard
                ? 'Sketch with your mouse, pin sticky notes, or right-click for quick actions.'
                : 'Click any saved whiteboard to open and edit, or right-click for more options.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const created = addWhiteboard(newTitle.trim() || 'New Whiteboard');
            openBoard(created.id);
            setNewTitle('');
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New board title…"
            className="h-8 w-44 text-xs"
          />
          <Button type="submit" size="sm">
            <Plus className="h-4 w-4" />
            <span>New Board</span>
          </Button>
        </form>
      </div>

      {!activeBoard ? (
        <div className="space-y-4">
          {whiteboards.length > 0 && (
            <div className="relative max-w-xs">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search saved whiteboards…"
                className="pl-8 h-8 text-xs"
              />
            </div>
          )}

          {filteredBoards.length === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <PenTool className="h-8 w-8 text-muted-foreground/60 mx-auto" />
              <p className="text-sm font-medium">
                {whiteboards.length === 0 ? 'No whiteboards yet' : 'No matching whiteboards'}
              </p>
              <Button
                size="sm"
                onClick={() => openBoard(addWhiteboard('Quick Sketchpad').id)}
              >
                Create Whiteboard
              </Button>
            </Card>
          ) : (
            <Card className="divide-y divide-border overflow-hidden">
              {filteredBoards.map((board) => (
                <div
                  key={board.id}
                  onClick={() => openBoard(board.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({ kind: 'board', x: e.clientX, y: e.clientY, board });
                  }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-accent/40 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Mini Vector Thumbnail */}
                    <div className="h-14 w-24 rounded-lg border border-border/80 bg-white shrink-0 overflow-hidden">
                      <svg viewBox="0 0 900 540" className="h-full w-full">
                        {board.strokes.map((s) => {
                          if (s.points.length === 0) return null;
                          if (s.tool === 'rect') {
                            const a = s.points[0];
                            const b = s.points[s.points.length - 1];
                            return (
                              <rect
                                key={s.id}
                                x={Math.min(a.x, b.x)}
                                y={Math.min(a.y, b.y)}
                                width={Math.abs(b.x - a.x)}
                                height={Math.abs(b.y - a.y)}
                                fill="none"
                                stroke={s.color}
                                strokeWidth={Math.max(4, s.size * 2)}
                              />
                            );
                          }
                          if (s.tool === 'circle') {
                            const a = s.points[0];
                            const b = s.points[s.points.length - 1];
                            return (
                              <ellipse
                                key={s.id}
                                cx={(a.x + b.x) / 2}
                                cy={(a.y + b.y) / 2}
                                rx={Math.abs(b.x - a.x) / 2}
                                ry={Math.abs(b.y - a.y) / 2}
                                fill="none"
                                stroke={s.color}
                                strokeWidth={Math.max(4, s.size * 2)}
                              />
                            );
                          }
                          const d = s.points
                            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                            .join(' ');
                          return (
                            <path
                              key={s.id}
                              d={d}
                              fill="none"
                              stroke={s.color}
                              strokeOpacity={s.tool === 'highlighter' ? 0.35 : 1}
                              strokeWidth={Math.max(4, s.size * 2)}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          );
                        })}
                        {board.textNotes.map((n) => (
                          <rect
                            key={n.id}
                            x={n.x}
                            y={n.y}
                            width={140}
                            height={56}
                            rx={8}
                            fill={n.bgColor}
                            stroke="rgba(15,23,42,0.2)"
                            strokeWidth={3}
                          />
                        ))}
                      </svg>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold truncate">{board.title}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {board.strokes.length} stroke{board.strokes.length === 1 ? '' : 's'}
                        </Badge>
                        {board.textNotes.length > 0 && (
                          <Badge variant="outline" className="text-[10px]">
                            {board.textNotes.length} note{board.textNotes.length === 1 ? '' : 's'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        Updated {formatDateTimeLabel(board.updatedAt)}
                        {board.sideNotes ? ` · ${board.sideNotes}` : ''}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 self-end sm:self-center shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => openBoard(board.id)}
                    >
                      Open
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="h-8 w-8"
                      title="Export PNG"
                      aria-label={`Export ${board.title} as PNG`}
                      onClick={() => exportBoardAsPng(board)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title="Delete Whiteboard"
                      aria-label={`Delete ${board.title}`}
                      onClick={() => deleteWhiteboard(board.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Canvas & Tools */}
          <Card className="xl:col-span-9 p-0 overflow-hidden flex flex-col">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 bg-card">
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  value={activeBoard.title}
                  aria-label="Whiteboard title"
                  onChange={(e) => updateWhiteboard(activeBoard.id, { title: e.target.value })}
                  className="h-7 w-44 text-xs font-semibold border-transparent hover:border-border focus:border-primary px-2"
                />

                <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-0.5">
                  {(
                    [
                      ['pen', 'Pen', PenTool],
                      ['highlighter', 'Highlighter', Highlighter],
                      ['line', 'Line', Minus],
                      ['rect', 'Rectangle', Square],
                      ['circle', 'Circle', Circle],
                      ['text', 'Add Sticky Note', StickyNote],
                      ['eraser', 'Eraser', Eraser],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => setTool(id)}
                      className={cn(
                        'h-7 w-7 rounded-md flex items-center justify-center transition-colors',
                        tool === id
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>

                {/* Ink Colors */}
                <div className="flex items-center gap-1 px-1">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Ink color ${c}`}
                      onClick={() => {
                        setColor(c);
                        if (tool === 'eraser') setTool('pen');
                      }}
                      className={cn(
                        'h-5 w-5 rounded-full transition-transform',
                        color === c && tool !== 'eraser' && 'ring-2 ring-offset-2 ring-foreground scale-110',
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                {/* Stroke Size */}
                <div className="inline-flex items-center rounded-lg border border-border p-0.5">
                  {STROKE_SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-label={`Stroke size ${s}`}
                      onClick={() => setSize(s)}
                      className={cn(
                        'h-6 w-6 rounded flex items-center justify-center',
                        size === s ? 'bg-secondary' : 'hover:bg-accent/50',
                      )}
                    >
                      <span
                        className="rounded-full bg-foreground"
                        style={{ width: `${s + 3}px`, height: `${s + 3}px` }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Undo"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Redo"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title="Redo (Ctrl+Shift+Z)"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    const order: Array<'dots' | 'grid' | 'blank'> = ['dots', 'grid', 'blank'];
                    const next = order[(order.indexOf(bgKind) + 1) % order.length];
                    updateWhiteboard(activeBoard.id, { background: next });
                  }}
                  title="Toggle canvas grid"
                >
                  <Grid className="h-3.5 w-3.5" />
                  <span className="capitalize">{bgKind}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    pushUndoSnapshot(activeBoard);
                    updateWhiteboard(activeBoard.id, { strokes: [], textNotes: [] });
                  }}
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => void handleExplicitSave()}
                >
                  {savedFeedback ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{savedFeedback ? 'Saved' : 'Save'}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  onClick={handleExportPng}
                  title="Download Whiteboard as PNG"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  aria-label="Delete whiteboard"
                  onClick={() => {
                    deleteWhiteboard(activeBoard.id);
                    setActiveId(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Interactive Canvas Area */}
            <div
              ref={containerRef}
              className="relative h-[540px] w-full bg-white dark:bg-zinc-50 overflow-hidden select-none"
              style={canvasBgStyle}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onPointerLeave={() => setHoverPos(null)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const pt = getLocalCoords(e as unknown as React.PointerEvent<HTMLCanvasElement>);
                  setContextMenu({
                    kind: 'canvas',
                    x: e.clientX,
                    y: e.clientY,
                    localX: pt.x,
                    localY: pt.y,
                  });
                }}
                style={{
                  cursor:
                    tool === 'eraser'
                      ? ERASER_CURSOR
                      : tool === 'text'
                        ? TEXT_CURSOR
                        : DRAW_CURSOR,
                }}
                className="block h-full w-full touch-none"
              />

              {/* Live Brush / Eraser Hover Ring */}
              {hoverPos && tool !== 'text' && (
                <div
                  aria-hidden="true"
                  style={{
                    left: hoverPos.x,
                    top: hoverPos.y,
                    width:
                      tool === 'eraser'
                        ? 22
                        : tool === 'highlighter'
                          ? Math.max(14, size * 4)
                          : Math.max(8, size + 4),
                    height:
                      tool === 'eraser'
                        ? 22
                        : tool === 'highlighter'
                          ? Math.max(14, size * 4)
                          : Math.max(8, size + 4),
                    borderColor: tool === 'eraser' ? '#0f172a' : color,
                    backgroundColor:
                      tool === 'eraser'
                        ? 'rgba(255,255,255,0.75)'
                        : tool === 'highlighter'
                          ? `${color}40`
                          : `${color}28`,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] shadow-[0_0_0_1px_rgba(255,255,255,0.9)]"
                />
              )}

              {/* On-Canvas Draggable Sticky Notes */}
              {activeBoard.textNotes.map((note) => {
                const isEditing = editingNoteId === note.id;
                return (
                  <div
                    key={note.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (isEditing) return;
                      draggingNoteRef.current = {
                        id: note.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: note.x,
                        origY: note.y,
                      };
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingNoteId(note.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ kind: 'sticky', x: e.clientX, y: e.clientY, note });
                    }}
                    style={{
                      left: note.x,
                      top: note.y,
                      backgroundColor: note.bgColor,
                      color: note.color,
                    }}
                    className="absolute w-44 rounded-xl border border-slate-900/15 p-2.5 shadow-md text-xs group cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between mb-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-[10px] font-medium text-slate-600">Drag · Double-click</span>
                      <button
                        type="button"
                        aria-label="Delete sticky note"
                        onClick={(e) => {
                          e.stopPropagation();
                          pushUndoSnapshot(activeBoard);
                          updateWhiteboard(activeBoard.id, {
                            textNotes: activeBoard.textNotes.filter((n) => n.id !== note.id),
                          });
                        }}
                        className="text-slate-600 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>

                    {isEditing ? (
                      <textarea
                        autoFocus
                        rows={3}
                        value={note.text}
                        onChange={(e) =>
                          updateWhiteboard(activeBoard.id, {
                            textNotes: activeBoard.textNotes.map((n) =>
                              n.id === note.id ? { ...n, text: e.target.value } : n,
                            ),
                          })
                        }
                        onBlur={() => setEditingNoteId(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingNoteId(null);
                        }}
                        className="w-full bg-transparent text-xs outline-none resize-none leading-relaxed"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap leading-relaxed break-words">
                        {note.text || 'Double-click to type…'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Companion Board Notes Panel */}
          <Card className="xl:col-span-3 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Board Notes</h2>
              <Badge variant="outline" className="text-[10px]">
                Auto-saved
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Write detailed notes or action items next to your sketch. Use the{' '}
              <span className="font-medium text-foreground">Sticky Note</span> tool to place notes right onto the canvas.
            </p>
            <Textarea
              rows={16}
              value={activeBoard.sideNotes}
              onChange={(e) => updateWhiteboard(activeBoard.id, { sideNotes: e.target.value })}
              placeholder="Write ideas, annotations, or meeting takeaways alongside this whiteboard…"
              className="resize-y leading-relaxed text-xs"
            />
            <div className="text-[11px] text-muted-foreground flex items-center justify-between pt-1">
              <span>{activeBoard.strokes.length} strokes</span>
              <span>{activeBoard.textNotes.length} sticky notes</span>
            </div>
          </Card>
        </div>
      )}

      {/* Rename Whiteboard Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogTitle>Rename Whiteboard</DialogTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (renameTarget && renameValue.trim()) {
                updateWhiteboard(renameTarget.id, { title: renameValue.trim() });
              }
              setRenameTarget(null);
            }}
            className="space-y-3 mt-2"
          >
            <Input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Whiteboard title…"
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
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
            top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 270),
          }}
          className="fixed z-50 w-56 rounded-2xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl text-xs space-y-0.5"
        >
          {contextMenu.kind === 'board' && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  openBoard(contextMenu.board.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <PenTool className="h-3.5 w-3.5 text-primary" />
                <span>Open Whiteboard</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setRenameTarget(contextMenu.board);
                  setRenameValue(contextMenu.board.title);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Rename Whiteboard</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  duplicateBoard(contextMenu.board);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Duplicate Whiteboard</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  exportBoardAsPng(contextMenu.board);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Download className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Export as PNG</span>
              </button>
              <div className="border-t border-border my-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteWhiteboard(contextMenu.board.id);
                    if (activeId === contextMenu.board.id) setActiveId(null);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Whiteboard</span>
                </button>
              </div>
            </>
          )}

          {contextMenu.kind === 'canvas' && activeBoard && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  pushUndoSnapshot(activeBoard);
                  const created: WhiteboardTextNote = {
                    id: createId('wbn'),
                    x: Math.max(12, Math.min(canvasDim.width - 170, contextMenu.localX - 20)),
                    y: Math.max(12, Math.min(canvasDim.height - 80, contextMenu.localY - 16)),
                    text: 'Note…',
                    color: '#1e293b',
                    bgColor: STICKY_BG_COLORS[activeBoard.textNotes.length % STICKY_BG_COLORS.length],
                  };
                  updateWhiteboard(activeBoard.id, {
                    textNotes: [...activeBoard.textNotes, created],
                  });
                  setEditingNoteId(created.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <StickyNote className="h-3.5 w-3.5 text-primary" />
                <span>Add Sticky Note Here</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const order: Array<'dots' | 'grid' | 'blank'> = ['dots', 'grid', 'blank'];
                  const next = order[(order.indexOf(bgKind) + 1) % order.length];
                  updateWhiteboard(activeBoard.id, { background: next });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Grid className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Switch Background ({bgKind})</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={undoStack.length === 0}
                onClick={() => {
                  handleUndo();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleExportPng();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Download className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Export as PNG</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActiveId(null);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Back to All Boards</span>
              </button>
              <div className="border-t border-border my-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    pushUndoSnapshot(activeBoard);
                    updateWhiteboard(activeBoard.id, { strokes: [], textNotes: [] });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Canvas</span>
                </button>
              </div>
            </>
          )}

          {contextMenu.kind === 'sticky' && activeBoard && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setEditingNoteId(contextMenu.note.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Edit3 className="h-3.5 w-3.5 text-primary" />
                <span>Edit Note Text</span>
              </button>
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-muted-foreground">Color:</span>
                <div className="flex items-center gap-1.5">
                  {STICKY_BG_COLORS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      aria-label={`Sticky color ${bg}`}
                      onClick={() => {
                        updateWhiteboard(activeBoard.id, {
                          textNotes: activeBoard.textNotes.map((n) =>
                            n.id === contextMenu.note.id ? { ...n, bgColor: bg } : n,
                          ),
                        });
                        setContextMenu(null);
                      }}
                      className={cn(
                        'h-4 w-4 rounded-full border border-slate-400/40',
                        contextMenu.note.bgColor === bg && 'ring-2 ring-primary',
                      )}
                      style={{ backgroundColor: bg }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  pushUndoSnapshot(activeBoard);
                  const copy: WhiteboardTextNote = {
                    ...contextMenu.note,
                    id: createId('wbn'),
                    x: Math.min(canvasDim.width - 170, contextMenu.note.x + 24),
                    y: Math.min(canvasDim.height - 80, contextMenu.note.y + 24),
                  };
                  updateWhiteboard(activeBoard.id, {
                    textNotes: [...activeBoard.textNotes, copy],
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent text-left"
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Duplicate Sticky Note</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  addTask({
                    title: contextMenu.note.text.trim() || 'Whiteboard Note',
                    description: `From whiteboard: ${activeBoard.title}`,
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
                    pushUndoSnapshot(activeBoard);
                    updateWhiteboard(activeBoard.id, {
                      textNotes: activeBoard.textNotes.filter((n) => n.id !== contextMenu.note.id),
                    });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-destructive hover:bg-destructive/10 text-left font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Sticky Note</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
