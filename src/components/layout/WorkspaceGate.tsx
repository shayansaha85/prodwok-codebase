import { useState } from 'react';
import { FolderOpen, HardDrive, ArrowRight, RefreshCw } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function WorkspaceGate() {
  const bootStatus = useAppStore((s) => s.bootStatus);
  const folderName = useAppStore((s) => s.folderName);
  const defaultWorkspacePath = useAppStore((s) => s.defaultWorkspacePath);
  const fsSupported = useAppStore((s) => s.fsSupported);
  const useDefaultWorkspace = useAppStore((s) => s.useDefaultWorkspace);
  const useCustomPathWorkspace = useAppStore((s) => s.useCustomPathWorkspace);
  const chooseLaptopFolder = useAppStore((s) => s.chooseLaptopFolder);
  const reconnectFolder = useAppStore((s) => s.reconnectFolder);
  const useBrowserWorkspace = useAppStore((s) => s.useBrowserWorkspace);
  const switchWorkspace = useAppStore((s) => s.switchWorkspace);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customPath, setCustomPath] = useState('');
  const [browserName, setBrowserName] = useState('.prodwok');

  const handleDefaultLocation = async () => {
    setBusy(true);
    setError(null);
    try {
      await useDefaultWorkspace();
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Could not open default workspace.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCustomPath = async () => {
    setBusy(true);
    setError(null);
    try {
      await useCustomPathWorkspace(customPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open custom path.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowseCustom = async () => {
    setBusy(true);
    setError(null);
    try {
      await chooseLaptopFolder('custom');
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Could not open folder.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReconnect = async () => {
    setBusy(true);
    setError(null);
    try {
      await reconnectFolder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Permission was not granted.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowserFallback = async () => {
    setBusy(true);
    setError(null);
    try {
      await useBrowserWorkspace(browserName.trim() || '.prodwok');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initialize workspace.');
    } finally {
      setBusy(false);
    }
  };

  if (bootStatus === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Opening your prodwok workspace…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <Card className="w-full max-w-lg p-7 sm:p-8 space-y-6 shadow-xl border-border/70">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo.png"
            alt="prodwok icon"
            className="h-11 w-11 object-contain shrink-0 mix-blend-multiply dark:invert dark:mix-blend-screen"
          />
          <div className="space-y-1">
            <h1>
              <img
                src="/wordmark.png"
                alt="prodwok"
                className="h-6 w-auto object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
              />
            </h1>
            <p className="text-xs text-muted-foreground">
              Tasks, Pomodoro, Kanban & Notes
            </p>
          </div>
        </div>

        {bootStatus === 'needs_permission' ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-secondary/70 p-4 space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Saved Laptop Workspace
              </p>
              <div className="flex items-center gap-2 text-base font-semibold">
                <FolderOpen className="h-4 w-4 text-primary" />
                <span className="truncate">{folderName}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Re-authorize access once so prodwok can load your saved{' '}
                <code className="font-mono text-[11px]">prodwok-data.json</code> directly from
                this folder.
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}

            <div className="space-y-2.5">
              <Button
                className="w-full h-11 rounded-xl"
                onClick={handleReconnect}
                disabled={busy}
              >
                <FolderOpen className="h-4 w-4" />
                <span>{busy ? 'Opening…' : `Open “${folderName}”`}</span>
                <ArrowRight className="h-4 w-4 ml-auto" />
              </Button>
              <Button
                variant="ghost"
                className="w-full text-xs text-muted-foreground"
                onClick={switchWorkspace}
                disabled={busy}
              >
                Choose a different workspace location
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight">Workspace settings</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Choose where your tasks, boards, Pomodoro history, and notes are stored.
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}

            {/* 1. Default Location */}
            <button
              type="button"
              onClick={handleDefaultLocation}
              disabled={busy}
              className="w-full rounded-xl border border-primary/40 bg-primary/8 hover:bg-primary/12 p-3.5 text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <FolderOpen className="h-4 w-4 text-primary shrink-0" />
                  <span>Default location</span>
                </div>
                <p className="text-xs text-muted-foreground truncate font-mono">
                  {defaultWorkspacePath}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-primary shrink-0" />
            </button>

            {/* 2. Custom Location (Paste path or Browse) */}
            <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-2.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <FolderOpen className="h-4 w-4 text-muted-foreground" />
                  <span>Custom location</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Paste a folder path or browse for any folder on your laptop
                </p>
              </div>
              <div className="flex gap-2">
                <Input
                  aria-label="Custom workspace folder path"
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCustomPath()}
                  placeholder="Paste folder path (e.g. D:\Workspaces\prodwok)"
                  className="h-8 text-xs font-mono bg-background"
                />
                <Button size="sm" onClick={handleCustomPath} disabled={busy || !customPath.trim()}>
                  Connect
                </Button>
                {fsSupported && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleBrowseCustom}
                    disabled={busy}
                  >
                    Browse…
                  </Button>
                )}
              </div>
            </div>

            {/* 3. Internet Browser Storage */}
            <div className="rounded-xl border border-border p-3.5 space-y-2.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <HardDrive className="h-4 w-4 text-muted-foreground" />
                  <span>Internet browser storage</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Store data locally inside this browser (IndexedDB)
                </p>
              </div>
              <div className="flex gap-2">
                <Input
                  aria-label="Browser workspace name"
                  value={browserName}
                  onChange={(e) => setBrowserName(e.target.value)}
                  placeholder="Workspace name"
                  className="h-8 text-xs"
                />
                <Button size="sm" variant="secondary" onClick={handleBrowserFallback} disabled={busy}>
                  Use Browser
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
