package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestUsersEndpoint(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/users", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/json; charset=utf-8" {
		t.Errorf("Content-Type = %q", got)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q", got)
	}
	var result []User
	if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if len(result) != 8 {
		t.Fatalf("got %d users, want 8", len(result))
	}
	seen := map[int]bool{}
	enabled := 0
	for i, user := range result {
		if user != users[i] {
			t.Errorf("row %d differs from source: %+v", i, user)
		}
		if seen[user.ID] {
			t.Errorf("duplicate id: %d", user.ID)
		}
		seen[user.ID] = true
		if user.MFA {
			enabled++
		}
		for _, date := range []string{user.CreateDate, user.PasswordChangedDate, user.LastAccessDate} {
			if _, err := time.Parse("2006-01-02", date); err != nil {
				t.Errorf("invalid date %q: %v", date, err)
			}
		}
	}
	if enabled != 4 {
		t.Errorf("MFA enabled on %d users, want 4", enabled)
	}
}

func TestUsersEndpointMethods(t *testing.T) {
	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodDelete} {
		rec := httptest.NewRecorder()
		newMux("").ServeHTTP(rec, httptest.NewRequest(method, "/api/users", nil))
		if rec.Code != http.StatusMethodNotAllowed || rec.Header().Get("Allow") != "GET, HEAD" {
			t.Errorf("%s: got %d, Allow=%q", method, rec.Code, rec.Header().Get("Allow"))
		}
	}
	rec := httptest.NewRecorder()
	newMux("").ServeHTTP(rec, httptest.NewRequest(http.MethodHead, "/api/users", nil))
	if rec.Code != http.StatusOK || rec.Body.Len() != 0 {
		t.Errorf("HEAD: status %d, body %q", rec.Code, rec.Body.String())
	}
}

func TestUnknownAPIPath(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/unknown", nil))
	if rec.Code != http.StatusNotFound {
		t.Errorf("status = %d, want 404", rec.Code)
	}
}
