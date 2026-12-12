import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer, PreviewServer } from 'vite';

const CONFIG_PATH = path.join(os.homedir(), '.prodwok-workspace.json');
const LEGACY_CONFIG_PATHS: string[] = [];
const DATA_FILE = 'prodwok-data.json';
const LEGACY_DATA_FILES: string[] = [];

interface WorkspaceConfig {
  mode: 'default' | 'custom' | 'browser';
  path?: string;
}

function getDefaultWorkspaceDir(): string {
  return path.join(os.homedir(), 'Documents', '.prodwok');
}

function normalizeUserPath(rawPath: string): string {
  let cleaned = rawPath.trim().replace(/^["']|["']$/g, '');
  if (cleaned === '~') return os.homedir();
  if (cleaned.startsWith('~/') || cleaned.startsWith('~\\')) {
    cleaned = path.join(os.homedir(), cleaned.slice(2));
  }
  return path.resolve(cleaned);
}

function readConfig(): WorkspaceConfig | null {
  for (const cfgPath of [CONFIG_PATH, ...LEGACY_CONFIG_PATHS]) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as WorkspaceConfig;
    } catch {
      // try next config path
    }
  }
  return null;
}

function writeConfig(cfg: WorkspaceConfig): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function readSnapshotFromDir(dir: string): unknown | null {
  for (const file of [DATA_FILE, ...LEGACY_DATA_FILES]) {
    try {
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) continue;
      const raw = fs.readFileSync(full, 'utf8');
      if (!raw.trim()) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.tasks)) {
        return parsed;
      }
    } catch {
      // try next filename
    }
  }
  return null;
}

function writeSnapshotToDir(dir: string, snapshot: unknown): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, DATA_FILE), JSON.stringify(snapshot, null, 2), 'utf8');
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function attachMiddleware(server: ViteDevServer | PreviewServer) {
  server.middlewares.use('/api/workspace', async (req, res, next) => {
    const url = (req.url || '/').split('?')[0];

    try {
      if (req.method === 'GET' && url === '/status') {
        const defaultPath = getDefaultWorkspaceDir();
        const cfg = readConfig();
        if (!cfg) {
          sendJson(res, 200, { configured: false, defaultPath });
          return;
        }
        if (cfg.mode === 'browser') {
          sendJson(res, 200, { configured: true, mode: 'browser', defaultPath });
          return;
        }
        const dir = cfg.path || defaultPath;
        sendJson(res, 200, {
          configured: true,
          mode: cfg.mode,
          path: dir,
          defaultPath,
          snapshot: readSnapshotFromDir(dir),
        });
        return;
      }

      if (req.method === 'POST' && url === '/select') {
        const body = await readJsonBody(req);
        const mode =
          body.mode === 'custom' ? 'custom' : body.mode === 'browser' ? 'browser' : 'default';

        if (mode === 'browser') {
          writeConfig({ mode: 'browser' });
          sendJson(res, 200, { ok: true, mode: 'browser' });
          return;
        }

        const rawCustom = typeof body.customPath === 'string' ? body.customPath : '';
        if (mode === 'custom' && !rawCustom.trim()) {
          sendJson(res, 400, { error: 'Please enter or paste a valid folder path.' });
          return;
        }

        const targetDir =
          mode === 'default' ? getDefaultWorkspaceDir() : normalizeUserPath(rawCustom);
        fs.mkdirSync(targetDir, { recursive: true });
        writeConfig({ mode, path: targetDir });

        const existingSnapshot = readSnapshotFromDir(targetDir);
        if (!existingSnapshot && body.snapshot) {
          writeSnapshotToDir(targetDir, body.snapshot);
        }

        sendJson(res, 200, {
          ok: true,
          mode,
          path: targetDir,
          snapshot: existingSnapshot,
        });
        return;
      }

      if (req.method === 'POST' && url === '/save') {
        const body = await readJsonBody(req);
        const cfg = readConfig();
        if (!cfg || cfg.mode === 'browser') {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const dir = cfg.path || getDefaultWorkspaceDir();
        writeSnapshotToDir(dir, body.snapshot);
        sendJson(res, 200, { ok: true, path: dir });
        return;
      }

      if (req.method === 'POST' && url === '/reset') {
        for (const cfgPath of [CONFIG_PATH, ...LEGACY_CONFIG_PATHS]) {
          if (fs.existsSync(cfgPath)) {
            fs.unlinkSync(cfgPath);
          }
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      next();
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Workspace operation failed.',
      });
    }
  });
}

export function prodwokWorkspacePlugin(): Plugin {
  return {
    name: 'prodwok-local-workspace',
    configureServer(server) {
      attachMiddleware(server);
    },
    configurePreviewServer(server) {
      attachMiddleware(server);
    },
  };
}
