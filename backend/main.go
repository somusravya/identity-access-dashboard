package main

import (
	"encoding/json"
	"flag"
	"log"
	"net/http"
	"os"
	"time"
)

// User represents source data; elapsed-day metrics are derived in the browser.
type User struct {
	ID                  int    `json:"id"`
	Name                string `json:"name"`
	CreateDate          string `json:"createDate"`
	PasswordChangedDate string `json:"passwordChangedDate"`
	LastAccessDate      string `json:"lastAccessDate"`
	MFA                 bool   `json:"mfa"`
}

// Dates are ISO 8601 calendar dates. The supplied data is preserved verbatim,
// including dates that precede account creation.
var users = []User{
	{1, "Foo Bar1", "2020-10-01", "2021-10-01", "2025-01-04", true},
	{2, "Foo1 Bar1", "2019-09-20", "2019-09-23", "2025-02-08", false},
	{3, "Foo2 Bar2", "2022-02-03", "2022-02-03", "2025-02-12", false},
	{4, "Foo3 Bar3", "2023-03-07", "2023-03-09", "2022-01-03", true},
	{5, "Foo Bar4", "2018-04-08", "2020-04-12", "2022-10-04", false},
	{6, "Human1", "2018-04-08", "2024-06-02", "2025-01-03", true},
	{7, "Human2", "2018-04-08", "2022-08-22", "2025-05-03", false},
	{8, "Human3", "2025-04-08", "2024-06-02", "2025-05-23", true},
}

func usersHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		w.WriteHeader(http.StatusMethodNotAllowed)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": "method not allowed"})
		return
	}
	if r.Method == http.MethodHead {
		w.WriteHeader(http.StatusOK)
		return
	}
	if err := json.NewEncoder(w).Encode(users); err != nil {
		log.Printf("encode users: %v", err)
	}
}

func newMux(staticDir string) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/users", usersHandler)
	// Never fall back to the frontend for unrecognized API paths.
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusNotFound)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": "not found"})
	})
	if staticDir != "" {
		mux.Handle("/", http.FileServer(http.Dir(staticDir)))
	}
	return mux
}

func main() {
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	staticDir := flag.String("static", "", "directory containing compiled frontend (optional)")
	flag.Parse()

	if *staticDir != "" {
		if info, err := os.Stat(*staticDir + "/index.html"); err != nil || info.IsDir() {
			log.Fatal("static directory must contain a built index.html; run npm run build first")
		}
	}

	server := &http.Server{
		Addr:              addr,
		Handler:           newMux(*staticDir),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	log.Printf("Listening on http://%s (GET /api/users)", addr)
	log.Fatal(server.ListenAndServe())
}
