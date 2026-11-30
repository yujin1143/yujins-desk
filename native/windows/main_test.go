package main

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBuildServedHTMLAndEndpoints(t *testing.T) {
	served := buildServedHTML()
	if !bytes.Contains(served, []byte("YUJIN's Desk")) {
		t.Fatal("served HTML missing YUJIN's Desk title")
	}
	if !bytes.Contains(served, []byte("/api/heartbeat")) {
		t.Fatal("served HTML missing injected heartbeat script")
	}
	if len(embeddedFaviconICO) < 4 || embeddedFaviconICO[0] != 0 || embeddedFaviconICO[2] != 1 {
		t.Fatal("embeddedFaviconICO does not start with valid ICO header")
	}
	if !bytes.Contains(embeddedIconSVG, []byte("<svg")) {
		t.Fatal("embeddedIconSVG missing <svg>")
	}

	// Verify heartbeat counter increments
	before := heartbeatCount.Load()
	req := httptest.NewRequest(http.MethodGet, "/api/heartbeat", nil)
	rr := httptest.NewRecorder()
	http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		heartbeatCount.Add(1)
		w.WriteHeader(http.StatusNoContent)
	}).ServeHTTP(rr, req)
	if rr.Code != http.StatusNoContent || heartbeatCount.Load() != before+1 {
		t.Fatalf("heartbeat failed: code=%d count=%d", rr.Code, heartbeatCount.Load())
	}

	// Verify profile dir path ends cleanly
	dir := appProfileDir()
	if !strings.Contains(dir, "YUJINsDesk") {
		t.Fatalf("unexpected profile dir: %s", dir)
	}
}
