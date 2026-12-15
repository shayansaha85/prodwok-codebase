const { app, BrowserWindow, Menu, session, shell } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const PREFERRED_PORT = 47291;
const WEB_ROOT = path.join(__dirname, 'web');

const CONFIG_PATH = path.join(os.homedir(), '.prodwok-workspace.json');
const DATA_FILE = 'prodwok-data.json';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

let mainWindow = null;
let localServer = null;
let baseUrl = '';

function getDefaultWorkspaceDir() {
  return path.join(os.homedir(), 'Documents', '.prodwok');
}

function normalizeUserPath(rawPath) {
  let cleaned = String(rawPath || '').trim().replace(/^["']|["']$/g, '');
  if (cleaned === '~') return os.homedir();
  if (cleaned.startsWith('~/') || cleaned.startsWith('~\\')) {
    cleaned = path.join(os.homedir(), cleaned.slice(2));
  }
  return path.resolve(cleaned);
}

function readConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return null;
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function readSnapshotFromDir(dir) {
  try {
    const full = path.join(dir, DATA_FILE);
    if (!fs.existsSync(full)) return null;
    const raw = fs.readFileSync(full, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.tasks)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function writeSnapshotToDir(dir, snapshot) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, DATA_FILE), JSON.stringify(snapshot, null, 2), 'utf8');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(JSON.stringify(payload));
}

async function handleWorkspaceApi(req, res, endpoint) {
  try {
    if (req.method === 'GET' && endpoint === '/status') {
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

    if (req.method === 'POST' && endpoint === '/select') {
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

    if (req.method === 'POST' && endpoint === '/save') {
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

    if (req.method === 'POST' && endpoint === '/reset') {
      if (fs.existsSync(CONFIG_PATH)) fs.unlinkSync(CONFIG_PATH);
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Workspace operation failed.',
    });
  }
}

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
  if (!rel) rel = 'index.html';

  // Never cache local Electron app bundles in a PWA Service Worker
  if (rel === 'registerSW.js' || rel === 'sw.js') {
    const script =
      rel === 'registerSW.js'
        ? "if('serviceWorker'in navigator){navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister()));}"
        : "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.registration.unregister());";
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(script);
    return;
  }

  let target = path.resolve(WEB_ROOT, rel);
  if (!target.startsWith(WEB_ROOT + path.sep) && target !== WEB_ROOT) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    if (path.extname(rel)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    target = path.join(WEB_ROOT, 'index.html');
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = rel.startsWith('assets/')
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';

  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(500);
      res.end('Failed to read asset');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': data.length,
      'Cache-Control': cacheControl,
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

function startLocalServer() {
  const handler = (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath.startsWith('/api/workspace/')) {
      void handleWorkspaceApi(req, res, urlPath.slice('/api/workspace'.length));
      return;
    }
    serveStatic(req, res, urlPath);
  };

  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        const fallback = http.createServer(handler);
        fallback.once('error', reject);
        fallback.listen(0, '127.0.0.1', () => resolve(fallback));
      } else {
        reject(err);
      }
    });
    server.listen(PREFERRED_PORT, '127.0.0.1', () => resolve(server));
  });
}

function setupMacMenu() {
  if (process.platform !== 'darwin') return;
  // macOS requires an Edit menu for Cmd+C/V/X/A/Z shortcuts inside Electron inputs
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' },
    ]),
  );
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'prodwok',
    ...(process.platform !== 'darwin'
      ? { icon: path.join(__dirname, 'assets', 'prodwok.ico') }
      : {}),
    backgroundColor: '#12151E',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(baseUrl)) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  void mainWindow.loadURL(baseUrl);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      if (baseUrl) createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    setupMacMenu();
    await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
    await session.defaultSession.clearCache();
    localServer = await startLocalServer();
    const addr = localServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}/`;
    createWindow();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && baseUrl) {
      createWindow();
    }
  });

  app.on('before-quit', () => {
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
