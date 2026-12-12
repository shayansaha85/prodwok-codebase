import { db } from './db';
import { createStarterSnapshot } from './dexieRepository';
import type { WorkspaceSnapshot } from '@/types/models';

const WORKSPACE_FILE_NAME = 'prodwok-data.json';
const LEGACY_WORKSPACE_FILE_NAMES: string[] = [];
const HANDLE_META_KEY = 'workspaceHandle';
const CONFIGURED_META_KEY = 'workspaceConfigured';
const MODE_META_KEY = 'workspaceMode'; // 'folder' | 'browser'

export interface DirectoryHandleLike {
  name: string;
  kind: 'directory';
  queryPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
      startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
    }) => Promise<DirectoryHandleLike>;
  }
}

export type WorkspaceBootResult =
  | {
      status: 'unconfigured';
      supported: boolean;
      serverAvailable: boolean;
      defaultPath: string;
    }
  | { status: 'ready_browser'; workspaceName: string; serverAvailable: boolean; defaultPath: string }
  | {
      status: 'ready_server_folder';
      folderName: string;
      snapshot: WorkspaceSnapshot | null;
      defaultPath: string;
    }
  | {
      status: 'ready_folder';
      folderName: string;
      handle: DirectoryHandleLike;
      snapshot: WorkspaceSnapshot | null;
      defaultPath: string;
    }
  | {
      status: 'needs_permission';
      folderName: string;
      handle: DirectoryHandleLike;
      defaultPath: string;
    };

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

async function fetchWorkspaceApi<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<{ ok: true; data: T } | { ok: false; status: number; error?: string }> {
  try {
    const res = await fetch(`/api/workspace${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return { ok: false, status: res.status };
    }
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      return { ok: false, status: res.status, error: data.error };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function readWorkspaceFromHandle(
  handle: DirectoryHandleLike,
): Promise<WorkspaceSnapshot | null> {
  for (const fileName of [WORKSPACE_FILE_NAME, ...LEGACY_WORKSPACE_FILE_NAMES]) {
    try {
      const fileHandle = await handle.getFileHandle(fileName, { create: false });
      const file = await fileHandle.getFile();
      const raw = await file.text();
      if (!raw.trim()) continue;
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.tasks)) {
        return parsed;
      }
    } catch {
      // try next filename
    }
  }
  return null;
}

export async function writeWorkspaceToHandle(
  handle: DirectoryHandleLike,
  snapshot: WorkspaceSnapshot,
): Promise<void> {
  const perm = await handle.queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') return;
  const fileHandle = await handle.getFileHandle(WORKSPACE_FILE_NAME, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(snapshot, null, 2));
  await writable.close();
}

export async function saveWorkspaceViaServer(snapshot: WorkspaceSnapshot): Promise<void> {
  const res = await fetchWorkspaceApi<{ ok: boolean }>('/save', {
    method: 'POST',
    body: JSON.stringify({ snapshot }),
  });
  if (!res.ok) {
    throw new Error(res.error || 'Failed to save workspace to disk.');
  }
}

export async function checkSavedWorkspace(): Promise<WorkspaceBootResult> {
  const supported = isFileSystemAccessSupported();

  // 1. Prefer local OS workspace API when running via Vite (dev / preview)
  const apiRes = await fetchWorkspaceApi<{
    configured: boolean;
    mode?: 'default' | 'custom' | 'browser';
    path?: string;
    defaultPath?: string;
    snapshot?: WorkspaceSnapshot | null;
  }>('/status');

  if (apiRes.ok) {
    const { configured, mode, path, defaultPath, snapshot } = apiRes.data;
    const resolvedDefault = defaultPath || 'Documents/.prodwok';
    if (!configured) {
      return {
        status: 'unconfigured',
        supported,
        serverAvailable: true,
        defaultPath: resolvedDefault,
      };
    }
    if (mode === 'browser') {
      const configuredRec = await db.meta.get(CONFIGURED_META_KEY);
      return {
        status: 'ready_browser',
        workspaceName: String(configuredRec?.value || '.prodwok'),
        serverAvailable: true,
        defaultPath: resolvedDefault,
      };
    }
    return {
      status: 'ready_server_folder',
      folderName: path || resolvedDefault,
      snapshot: snapshot ?? null,
      defaultPath: resolvedDefault,
    };
  }

  // 2. Fallback: IndexedDB + File System Access API
  const [configuredRec, modeRec, handleRec] = await Promise.all([
    db.meta.get(CONFIGURED_META_KEY),
    db.meta.get(MODE_META_KEY),
    db.meta.get(HANDLE_META_KEY),
  ]);

  if (!configuredRec?.value) {
    return {
      status: 'unconfigured',
      supported,
      serverAvailable: false,
      defaultPath: 'Documents/.prodwok',
    };
  }

  if (modeRec?.value === 'folder' && handleRec?.value) {
    const handle = handleRec.value as DirectoryHandleLike;
    try {
      const permission = await handle.queryPermission({ mode: 'readwrite' });
      const label =
        typeof configuredRec.value === 'string' && configuredRec.value.trim()
          ? configuredRec.value
          : handle.name;
      if (permission === 'granted') {
        const snapshot = await readWorkspaceFromHandle(handle);
        return {
          status: 'ready_folder',
          folderName: label,
          handle,
          snapshot,
          defaultPath: 'Documents/.prodwok',
        };
      }
      return {
        status: 'needs_permission',
        folderName: label,
        handle,
        defaultPath: 'Documents/.prodwok',
      };
    } catch {
      return {
        status: 'unconfigured',
        supported,
        serverAvailable: false,
        defaultPath: 'Documents/.prodwok',
      };
    }
  }

  return {
    status: 'ready_browser',
    workspaceName: String(configuredRec.value || '.prodwok'),
    serverAvailable: false,
    defaultPath: 'Documents/.prodwok',
  };
}

export async function selectDefaultWorkspace(
  existingSnapshot?: WorkspaceSnapshot,
): Promise<{
  via: 'server' | 'handle';
  folderName: string;
  handle: DirectoryHandleLike | null;
  snapshot: WorkspaceSnapshot;
}> {
  const starter = existingSnapshot ?? createStarterSnapshot('Documents/.prodwok');
  const apiRes = await fetchWorkspaceApi<{
    ok: boolean;
    path: string;
    snapshot: WorkspaceSnapshot | null;
  }>('/select', {
    method: 'POST',
    body: JSON.stringify({ mode: 'default', snapshot: starter }),
  });

  if (apiRes.ok) {
    const resolved = apiRes.data.snapshot ?? starter;
    resolved.workspaceName = apiRes.data.path;
    resolved.settings = { ...resolved.settings, workspaceName: apiRes.data.path };
    await db.meta.put({ key: CONFIGURED_META_KEY, value: apiRes.data.path });
    return {
      via: 'server',
      folderName: apiRes.data.path,
      handle: null,
      snapshot: resolved,
    };
  }

  const picked = await pickLaptopWorkspaceFolder('default', existingSnapshot);
  return {
    via: 'handle',
    folderName: picked.folderName,
    handle: picked.handle,
    snapshot: picked.snapshot,
  };
}

export async function selectCustomPathWorkspace(
  customPath: string,
  existingSnapshot?: WorkspaceSnapshot,
): Promise<{
  folderName: string;
  snapshot: WorkspaceSnapshot;
}> {
  const clean = customPath.trim();
  if (!clean) {
    throw new Error('Please enter or paste a folder path.');
  }
  const starter = existingSnapshot ?? createStarterSnapshot(clean);
  const apiRes = await fetchWorkspaceApi<{
    ok: boolean;
    path: string;
    snapshot: WorkspaceSnapshot | null;
  }>('/select', {
    method: 'POST',
    body: JSON.stringify({ mode: 'custom', customPath: clean, snapshot: starter }),
  });

  if (!apiRes.ok) {
    throw new Error(
      apiRes.error ||
        'Direct path input requires the local server (npm run dev). Use Browse instead.',
    );
  }

  const resolved = apiRes.data.snapshot ?? starter;
  resolved.workspaceName = apiRes.data.path;
  resolved.settings = { ...resolved.settings, workspaceName: apiRes.data.path };
  await db.meta.put({ key: CONFIGURED_META_KEY, value: apiRes.data.path });

  return {
    folderName: apiRes.data.path,
    snapshot: resolved,
  };
}

export async function pickLaptopWorkspaceFolder(
  locationMode: 'default' | 'custom' = 'custom',
  existingSnapshot?: WorkspaceSnapshot,
): Promise<{ handle: DirectoryHandleLike; folderName: string; snapshot: WorkspaceSnapshot }> {
  if (!window.showDirectoryPicker) {
    throw new Error('File System Access API is not supported in this browser.');
  }
  const picked = await window.showDirectoryPicker({
    id: 'prodwok-workspace',
    mode: 'readwrite',
    startIn: 'documents',
  });

  const isDocumentsRoot =
    locationMode === 'default' &&
    (picked.name.toLowerCase() === 'documents' || picked.name.toLowerCase() === 'my documents');
  const handle = isDocumentsRoot
    ? await picked.getDirectoryHandle('.prodwok', { create: true })
    : picked;
  const folderLabel =
    isDocumentsRoot || (locationMode === 'default' && handle.name === '.prodwok')
      ? 'Documents/.prodwok'
      : handle.name;

  const existing = await readWorkspaceFromHandle(handle);
  const snapshot = existing ?? existingSnapshot ?? createStarterSnapshot(folderLabel);
  snapshot.workspaceName = folderLabel;
  snapshot.settings = { ...snapshot.settings, workspaceName: folderLabel };

  if (!existing) {
    await writeWorkspaceToHandle(handle, snapshot);
  }

  await Promise.all([
    db.meta.put({ key: HANDLE_META_KEY, value: handle }),
    db.meta.put({ key: MODE_META_KEY, value: 'folder' }),
    db.meta.put({ key: CONFIGURED_META_KEY, value: folderLabel }),
  ]);

  return { handle, folderName: folderLabel, snapshot };
}

export async function reconnectLaptopWorkspace(
  handle: DirectoryHandleLike,
): Promise<{ granted: boolean; snapshot: WorkspaceSnapshot | null }> {
  const perm = await handle.requestPermission({ mode: 'readwrite' });
  if (perm !== 'granted') {
    return { granted: false, snapshot: null };
  }
  const snapshot = await readWorkspaceFromHandle(handle);
  return { granted: true, snapshot };
}

export async function configureBrowserWorkspace(name = '.prodwok'): Promise<void> {
  await fetchWorkspaceApi('/select', {
    method: 'POST',
    body: JSON.stringify({ mode: 'browser' }),
  });
  await Promise.all([
    db.meta.delete(HANDLE_META_KEY),
    db.meta.put({ key: MODE_META_KEY, value: 'browser' }),
    db.meta.put({ key: CONFIGURED_META_KEY, value: name }),
  ]);
}

export async function resetWorkspaceSelection(): Promise<void> {
  await fetchWorkspaceApi('/reset', { method: 'POST' });
  await Promise.all([
    db.meta.delete(HANDLE_META_KEY),
    db.meta.delete(MODE_META_KEY),
    db.meta.delete(CONFIGURED_META_KEY),
  ]);
}
