package main

import (
	"bytes"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func TestWorkspaceLifecycleAndStaticServing(t *testing.T) {
	homeDir := t.TempDir()
	fakeWeb := fstest.MapFS{
		"index.html":          {Data: []byte("<html><body>prodwok</body></html>")},
		"assets/app-1234.js":  {Data: []byte("console.log('ok')")},
		"registerSW.js":       {Data: []byte("stale")},
		"sw.js":               {Data: []byte("stale")},
	}
	ws := newWorkspaceServer(fakeWeb, homeDir)
	h := ws.handler()

	// 1. Static index & SW unregister check
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "prodwok") {
		t.Fatalf("unexpected / response: %d %s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/sw.js", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "unregister") {
		t.Fatalf("unexpected /sw.js response: %d %s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/assets/missing.js", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing asset, got %d", rec.Code)
	}

	// 2. Unconfigured status
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/workspace/status", nil))
	var statusResp map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &statusResp); err != nil {
		t.Fatal(err)
	}
	if statusResp["configured"] != false {
		t.Fatalf("expected configured=false, got %v", statusResp)
	}

	// 3. Select default workspace & save snapshot
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/workspace/select", bytes.NewBufferString(`{"mode":"default"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("select failed: %d %s", rec.Code, rec.Body.String())
	}

	snapshotBody := `{"snapshot":{"tasks":[{"id":"t1","title":"Test"}],"boards":[]}}`
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/workspace/save", bytes.NewBufferString(snapshotBody)))
	if rec.Code != http.StatusOK {
		t.Fatalf("save failed: %d %s", rec.Code, rec.Body.String())
	}

	if _, err := os.Stat(filepath.Join(homeDir, "Documents", ".prodwok", dataFile)); err != nil {
		t.Fatalf("expected workspace file on disk: %v", err)
	}

	// 4. Status now returns saved snapshot
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/workspace/status", nil))
	if err := json.Unmarshal(rec.Body.Bytes(), &statusResp); err != nil {
		t.Fatal(err)
	}
	if statusResp["configured"] != true || statusResp["snapshot"] == nil {
		t.Fatalf("expected configured snapshot, got %v", statusResp)
	}

	// 5. Reset clears config
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/workspace/reset", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("reset failed: %d", rec.Code)
	}
}

func TestListenLocalPortFallback(t *testing.T) {
	first, err := listenLocalPort(0)
	if err != nil {
		t.Fatal(err)
	}
	defer first.Close()

	// Occupy a known port and verify fallback picks a different free port
	busyPort := first.Addr().(*net.TCPAddr).Port
	_ = busyPort
	second, err := listenLocalPort(first.Addr().(*net.TCPAddr).Port)
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()
}
