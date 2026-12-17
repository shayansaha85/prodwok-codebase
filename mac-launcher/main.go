package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
)

//go:embed all:web
var embeddedWeb embed.FS

const (
	preferredPort = 47291
	configFile    = ".prodwok-workspace.json"
	dataFile      = "prodwok-data.json"
)

var mimeOverrides = map[string]string{
	".html":        "text/html; charset=utf-8",
	".js":          "application/javascript; charset=utf-8",
	".css":         "text/css; charset=utf-8",
	".json":        "application/json; charset=utf-8",
	".webmanifest": "application/json; charset=utf-8",
	".png":         "image/png",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".webp":        "image/webp",
	".svg":         "image/svg+xml",
	".woff2":       "font/woff2",
	".ico":         "image/x-icon",
}

type workspaceConfig struct {
	Mode string `json:"mode"`
	Path string `json:"path,omitempty"`
}

type workspaceServer struct {
	webFS      fs.FS
	homeDir    string
	configPath string
}

func newWorkspaceServer(webFS fs.FS, homeDir string) *workspaceServer {
	return &workspaceServer{
		webFS:      webFS,
		homeDir:    homeDir,
		configPath: filepath.Join(homeDir, configFile),
	}
}

func (s *workspaceServer) defaultWorkspaceDir() string {
	return filepath.Join(s.homeDir, "Documents", ".prodwok")
}

func (s *workspaceServer) normalizeUserPath(raw string) string {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.Trim(cleaned, `"'`)
	if cleaned == "~" {
		return s.homeDir
	}
	if strings.HasPrefix(cleaned, "~/") || strings.HasPrefix(cleaned, `~\`) {
		cleaned = filepath.Join(s.homeDir, cleaned[2:])
	}
	abs, err := filepath.Abs(cleaned)
	if err != nil {
		return filepath.Clean(cleaned)
	}
	return abs
}

func (s *workspaceServer) readConfig() (*workspaceConfig, error) {
	raw, err := os.ReadFile(s.configPath)
	if err != nil {
		return nil, err
	}
	var cfg workspaceConfig
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return nil, err
	}
	return &cfg, nil
}

func (s *workspaceServer) writeConfig(cfg workspaceConfig) error {
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(s.configPath, data, 0o644)
}

func readSnapshotFromDir(dir string) json.RawMessage {
	raw, err := os.ReadFile(filepath.Join(dir, dataFile))
	if err != nil || len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	var check struct {
		Tasks []json.RawMessage `json:"tasks"`
	}
	if err := json.Unmarshal(raw, &check); err != nil || check.Tasks == nil {
		return nil
	}
	return json.RawMessage(bytes.TrimSpace(raw))
}

func writeSnapshotToDir(dir string, snapshot json.RawMessage) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	var pretty bytes.Buffer
	if err := json.Indent(&pretty, snapshot, "", "  "); err == nil {
		return os.WriteFile(filepath.Join(dir, dataFile), pretty.Bytes(), 0o644)
	}
	return os.WriteFile(filepath.Join(dir, dataFile), snapshot, 0o644)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func hasJSONValue(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) > 0 && !bytes.Equal(trimmed, []byte("null"))
}

func (s *workspaceServer) handleWorkspaceAPI(w http.ResponseWriter, r *http.Request) {
	endpoint := strings.TrimPrefix(r.URL.Path, "/api/workspace")

	switch {
	case r.Method == http.MethodGet && endpoint == "/status":
		defaultPath := s.defaultWorkspaceDir()
		cfg, err := s.readConfig()
		if err != nil {
			writeJSON(w, http.StatusOK, map[string]any{
				"configured":  false,
				"defaultPath": defaultPath,
			})
			return
		}
		if cfg.Mode == "browser" {
			writeJSON(w, http.StatusOK, map[string]any{
				"configured":  true,
				"mode":        "browser",
				"defaultPath": defaultPath,
			})
			return
		}
		dir := cfg.Path
		if dir == "" {
			dir = defaultPath
		}
		var snap any = nil
		if rawSnap := readSnapshotFromDir(dir); hasJSONValue(rawSnap) {
			snap = rawSnap
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"configured":  true,
			"mode":        cfg.Mode,
			"path":        dir,
			"defaultPath": defaultPath,
			"snapshot":    snap,
		})

	case r.Method == http.MethodPost && endpoint == "/select":
		var body struct {
			Mode       string          `json:"mode"`
			CustomPath string          `json:"customPath"`
			Snapshot   json.RawMessage `json:"snapshot"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid JSON body."})
			return
		}
		mode := "default"
		if body.Mode == "custom" || body.Mode == "browser" {
			mode = body.Mode
		}
		if mode == "browser" {
			if err := s.writeConfig(workspaceConfig{Mode: "browser"}); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"ok": true, "mode": "browser"})
			return
		}
		if mode == "custom" && strings.TrimSpace(body.CustomPath) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Please enter or paste a valid folder path."})
			return
		}
		targetDir := s.defaultWorkspaceDir()
		if mode == "custom" {
			targetDir = s.normalizeUserPath(body.CustomPath)
		}
		if err := os.MkdirAll(targetDir, 0o755); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if err := s.writeConfig(workspaceConfig{Mode: mode, Path: targetDir}); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		existing := readSnapshotFromDir(targetDir)
		if !hasJSONValue(existing) && hasJSONValue(body.Snapshot) {
			if err := writeSnapshotToDir(targetDir, body.Snapshot); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
		}
		var snap any = nil
		if hasJSONValue(existing) {
			snap = existing
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":       true,
			"mode":     mode,
			"path":     targetDir,
			"snapshot": snap,
		})

	case r.Method == http.MethodPost && endpoint == "/save":
		var body struct {
			Snapshot json.RawMessage `json:"snapshot"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid JSON body."})
			return
		}
		cfg, err := s.readConfig()
		if err != nil || cfg.Mode == "browser" {
			writeJSON(w, http.StatusOK, map[string]any{"ok": true, "skipped": true})
			return
		}
		dir := cfg.Path
		if dir == "" {
			dir = s.defaultWorkspaceDir()
		}
		if err := writeSnapshotToDir(dir, body.Snapshot); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "path": dir})

	case r.Method == http.MethodPost && endpoint == "/reset":
		if err := os.Remove(s.configPath); err != nil && !os.IsNotExist(err) {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})

	default:
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Not found"})
	}
}

func (s *workspaceServer) handleStatic(w http.ResponseWriter, r *http.Request) {
	cleaned := path.Clean("/" + r.URL.Path)
	rel := strings.TrimPrefix(cleaned, "/")
	if rel == "" {
		rel = "index.html"
	}

	// Unregister any old PWA Service Worker so local assets stay fresh
	if rel == "registerSW.js" || rel == "sw.js" {
		script := "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.registration.unregister());"
		if rel == "registerSW.js" {
			script = "if('serviceWorker'in navigator){navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister()));}"
		}
		w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(script))
		return
	}

	data, err := fs.ReadFile(s.webFS, rel)
	if err != nil {
		if path.Ext(rel) != "" {
			http.NotFound(w, r)
			return
		}
		rel = "index.html"
		data, err = fs.ReadFile(s.webFS, rel)
		if err != nil {
			http.Error(w, "Missing embedded index.html", http.StatusInternalServerError)
			return
		}
	}

	ext := strings.ToLower(path.Ext(rel))
	contentType := mimeOverrides[ext]
	if contentType == "" {
		contentType = mime.TypeByExtension(ext)
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	cacheControl := "no-cache"
	if strings.HasPrefix(rel, "assets/") {
		cacheControl = "public, max-age=31536000, immutable"
	}

	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", cacheControl)
	w.WriteHeader(http.StatusOK)
	if r.Method != http.MethodHead {
		_, _ = w.Write(data)
	}
}

func (s *workspaceServer) handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/workspace/") {
			s.handleWorkspaceAPI(w, r)
			return
		}
		s.handleStatic(w, r)
	})
}

func listenLocalPort(port int) (net.Listener, error) {
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err == nil {
		return ln, nil
	}
	return net.Listen("tcp", "127.0.0.1:0")
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func main() {
	noOpen := flag.Bool("no-open", false, "do not open the browser automatically")
	flag.Parse()

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("failed to open embedded web bundle: %v", err)
	}
	homeDir, err := os.UserHomeDir()
	if err != nil {
		log.Fatalf("failed to locate home directory: %v", err)
	}

	ln, err := listenLocalPort(preferredPort)
	if err != nil {
		log.Fatalf("failed to bind local port: %v", err)
	}
	defer ln.Close()

	addr := ln.Addr().(*net.TCPAddr)
	url := fmt.Sprintf("http://127.0.0.1:%d/", addr.Port)

	srv := &http.Server{
		Handler:           newWorkspaceServer(webFS, homeDir).handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	fmt.Printf("prodwok is running at %s\n", url)
	fmt.Println("Press Ctrl+C to stop prodwok.")
	if !*noOpen {
		openBrowser(url)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdownCtx)
	}()

	if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("server error: %v", err)
	}
}
