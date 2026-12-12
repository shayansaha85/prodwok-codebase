import { useRef, useState } from 'react';
import {
  Download,
  FolderOpen,
  HardDrive,
  Heart,
  Laptop,
  Moon,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { ThemeMode, WorkspaceSnapshot } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SupportDeveloperContent } from '@/components/layout/SupportDeveloperModal';

export function SettingsView() {
  const settings = useAppStore((s) => s.settings);
  const workspaceMode = useAppStore((s) => s.workspaceMode);
  const folderName = useAppStore((s) => s.folderName);
  const defaultWorkspacePath = useAppStore((s) => s.defaultWorkspacePath);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const syncError = useAppStore((s) => s.syncError);
  const fsSupported = useAppStore((s) => s.fsSupported);

  const updateSettings = useAppStore((s) => s.updateSettings);
  const useDefaultWorkspace = useAppStore((s) => s.useDefaultWorkspace);
  const useCustomPathWorkspace = useAppStore((s) => s.useCustomPathWorkspace);
  const chooseLaptopFolder = useAppStore((s) => s.chooseLaptopFolder);
  const useBrowserWorkspace = useAppStore((s) => s.useBrowserWorkspace);
  const flushLaptopSync = useAppStore((s) => s.flushLaptopSync);
  const switchWorkspace = useAppStore((s) => s.switchWorkspace);
  const buildSnapshot = useAppStore((s) => s.buildSnapshot);
  const importSnapshot = useAppStore((s) => s.importSnapshot);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [customPathInput, setCustomPathInput] = useState('');

  const handleExportJson = () => {
    const snap = buildSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prodwok-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Exported JSON backup.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceSnapshot;
      if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.boards)) {
        setStatusMsg('Invalid prodwok backup file.');
        return;
      }
      await importSnapshot(parsed);
      setStatusMsg('Backup restored successfully.');
    } catch {
      setStatusMsg('Could not parse JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings & Workspace</h1>
        <p className="text-sm text-muted-foreground">
          Manage your laptop storage folder, theme, and JSON backups.
        </p>
      </div>

      {/* Laptop Workspace Storage */}
      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              {workspaceMode !== 'browser' ? (
                <FolderOpen className="h-4 w-4 text-primary" />
              ) : (
                <HardDrive className="h-4 w-4 text-muted-foreground" />
              )}
              Workspace Storage
            </h2>
            <p className="text-xs text-muted-foreground">
              {workspaceMode !== 'browser'
                ? `Connected to laptop folder “${folderName}” (saved as prodwok-data.json).`
                : `Using internet browser storage (“${folderName}”).`}
            </p>
            {lastSyncedAt && (
              <p className="text-[11px] text-muted-foreground">
                Last saved: {new Date(lastSyncedAt).toLocaleString()}
              </p>
            )}
            {syncError && <p className="text-xs text-destructive">{syncError}</p>}
          </div>
          <Badge variant={workspaceMode !== 'browser' ? 'default' : 'secondary'}>
            {workspaceMode !== 'browser' ? 'Laptop Folder' : 'Internet Browser Storage'}
          </Badge>
        </div>

        <div className="space-y-2.5">
          {/* 1. Default Location */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold">Default location</p>
              <p className="text-[11px] text-muted-foreground font-mono truncate">
                {defaultWorkspacePath}
              </p>
            </div>
            <Button
              size="sm"
              variant={workspaceMode !== 'browser' && folderName === defaultWorkspacePath ? 'default' : 'outline'}
              onClick={async () => {
                try {
                  await useDefaultWorkspace();
                  setStatusMsg(`Connected to Default location (${defaultWorkspacePath}).`);
                } catch (err) {
                  if ((err as DOMException)?.name !== 'AbortError') {
                    setStatusMsg(err instanceof Error ? err.message : 'Could not switch folder.');
                  }
                }
              }}
            >
              Use Default
            </Button>
          </div>

          {/* 2. Custom Location */}
          <div className="rounded-xl border border-border p-3 space-y-2">
            <div>
              <p className="text-xs font-semibold">Custom location</p>
              <p className="text-[11px] text-muted-foreground">
                Paste any folder path or browse on your laptop
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                aria-label="Custom workspace path"
                value={customPathInput}
                onChange={(e) => setCustomPathInput(e.target.value)}
                placeholder="Paste folder path (e.g. D:\Workspaces\prodwok)"
                className="h-8 text-xs font-mono flex-1 min-w-[200px]"
              />
              <Button
                size="sm"
                disabled={!customPathInput.trim()}
                onClick={async () => {
                  try {
                    await useCustomPathWorkspace(customPathInput);
                    setCustomPathInput('');
                    setStatusMsg('Connected to custom folder.');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Could not open path.');
                  }
                }}
              >
                Connect Path
              </Button>
              {fsSupported && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await chooseLaptopFolder('custom');
                      setStatusMsg('Connected to custom folder.');
                    } catch (err) {
                      if ((err as DOMException)?.name !== 'AbortError') {
                        setStatusMsg('Could not switch folder.');
                      }
                    }
                  }}
                >
                  Browse…
                </Button>
              )}
            </div>
          </div>

          {/* 3. Internet Browser Storage */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
            <div>
              <p className="text-xs font-semibold">Internet browser storage</p>
              <p className="text-[11px] text-muted-foreground">IndexedDB in this browser</p>
            </div>
            <Button
              size="sm"
              variant={workspaceMode === 'browser' ? 'default' : 'outline'}
              onClick={async () => {
                await useBrowserWorkspace('.prodwok');
                setStatusMsg('Switched to Internet browser storage.');
              }}
            >
              Use Browser
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {workspaceMode !== 'browser' && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await flushLaptopSync();
                setStatusMsg('Synced to laptop folder.');
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Save Now</span>
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={switchWorkspace}>
            Re-open Workspace Chooser
          </Button>
        </div>
      </Card>

      {/* Appearance */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="grid grid-cols-3 gap-2 max-w-sm">
          {(
            [
              ['light', 'Light', Sun],
              ['dark', 'Dark', Moon],
              ['system', 'System', Laptop],
            ] as const
          ).map(([mode, label, Icon]) => {
            const active = settings.theme === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => updateSettings({ theme: mode as ThemeMode })}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border hover:bg-accent'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* JSON Backup & Restore */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Backup & Restore (JSON)</h2>
        <p className="text-xs text-muted-foreground">
          Export your entire workspace (tasks, boards, sessions, notes, settings) or restore from a
          previous JSON backup.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON Backup</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
        {statusMsg && <p className="text-xs text-primary">{statusMsg}</p>}
      </Card>

      {/* Support the Developer */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Heart className="h-4 w-4 text-rose-500" />
          <span>Support the Developer</span>
        </h2>
        <SupportDeveloperContent compact />
      </Card>
    </div>
  );
}
