# Identity Access Audit

A full-stack React + Go application for reviewing human-user account activity, password age, and multi-factor authentication (MFA). It loads all eight example records from a real HTTP API and calculates elapsed calendar days at runtime.

## Prerequisites

- Go 1.22 or later ([install Go](https://go.dev/doc/install))
- Node.js 22 LTS (Node 20+ also works) and npm
- Git (to clone or publish the repository)

## Run locally

From the project root, start the backend in one terminal:

```sh
cd backend
go run .
```

The API is available at [http://localhost:8080/api/users](http://localhost:8080/api/users).

In a second terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies requests to the Go server, so no CORS configuration or credentials are needed.

To inspect the API directly:

```sh
curl http://localhost:8080/api/users
```

### Production-style local build (single server)

Build the production frontend and let Go serve it alongside the API. Stop the development Go process first if it is already using port 8080.

```sh
cd frontend
npm ci
npm run build
cd ../backend
go run . -static ../frontend/dist
```

Open [http://localhost:8080](http://localhost:8080). The server binds to loopback by default. Set the `ADDR` environment variable to change its host and port; if using Vite and a different API port, set `API_PROXY_TARGET` to the backend origin when starting Vite. The dashboard is a demo, not an authenticated production IAM system.

## Features

- Seven requested columns, all eight supplied accounts.
- Live password age and last-access age in days; recomputed at UTC midnight even if the tab remains open, and when returning to the tab.
- Summary cards for total, MFA-enabled, overdue-password and inactive accounts. Click a card to filter.
- Composable name search, MFA filtering, risk/data-quality filtering and sortable columns.
- Highlight password age **greater than 365 days**, inactivity **90 days or more**, and disabled MFA.
- Explicit loading, error/retry and empty-filter states.
- Responsive, keyboard-accessible table with horizontal scrolling on small screens.
- Data quality alerts for source dates preceding creation; source records remain unchanged.
- Unit tests for the Go handler and frontend date/filter/sort logic, plus GitHub Actions CI.

## API contract

`GET /api/users` responds with HTTP 200 and a JSON array:

```json
[
  {
    "id": 1,
    "name": "Foo Bar1",
    "createDate": "2020-10-01",
    "passwordChangedDate": "2021-10-01",
    "lastAccessDate": "2025-01-04",
    "mfa": true
  }
]
```

Dates are ISO 8601 date-only strings (`YYYY-MM-DD`); MFA is a boolean. The API supplies the raw source dates rather than freezing derived day counts. The response is marked `Cache-Control: no-store`. Unsupported methods return 405. Unknown API routes return 404.

## Architecture

```text
Browser (React + Vite)
  | GET /api/users
  v
Go net/http server --> In-memory fixture (8 users)
  |
  +-- JSON source dates and MFA status
  |
  v
React UTC-day computation --> summaries, filtering, sorting, table
```

```text
backend/
  main.go             Go HTTP server and eight sample users
  main_test.go        HTTP handler and route tests
  go.mod
frontend/
  src/
    App.jsx           Dashboard components and state
    metrics.js        Pure calculation, formatting and query helpers
    metrics.test.js   Date boundary, threshold and filter/sort tests
    main.jsx
    styles.css
  index.html
  package.json
  package-lock.json
  vite.config.js
.github/workflows/ci.yml
```

### Design decisions and tradeoffs

- **Live values:** The React client uses the current UTC calendar date and subtracts whole UTC calendar-day indices. This avoids daylight saving and local-timezone off-by-one errors. It does not use the static day counts in the example.
- **Thresholds:** For this demo, “over a year” is defined as more than 365 days; 90+ days is inclusive. These are the requested audit rules, not a universal password policy. An organization could configure its own policy.
- **Source inconsistencies:** Foo3 Bar3's last access date precedes the creation date, and Human3's password change date precedes creation. Both dates are retained exactly, flagged, and still used to calculate age. Missing, impossible or future metric dates are displayed as unavailable rather than a fabricated age.
- **Small, read-only fixture:** The Go standard library requires no database or external packages. The frontend intentionally filters/sorts locally because there are only eight records. For large datasets, move that work to paginated server queries and persist records in a database.
- **Security:** This example has no credentials and does not implement authentication or authorization. Do not expose real user data using this demo server without access controls, TLS, audit logging and appropriate privacy/security review.
- **Same origin:** Vite's proxy simplifies local development; Go serves the built frontend under the same origin for a production-style build. No permissive cross-origin headers or hardcoded external backend URLs are required.
- **Styling:** Custom CSS and Lucide icons provide a small, responsive interface without the weight of a component framework.

## Run tests

Backend:

```sh
cd backend
go test -v ./...
go vet ./...
```

Frontend:

```sh
cd frontend
npm ci
npm test
npm run build
```

The unit tests use the Go standard library and Node's built-in test runner. The checked-in GitHub Actions workflow runs these commands on pushes and pull requests.

## Publish to a public GitHub repository

If starting from the downloaded project directory, make sure Git and the GitHub CLI (`gh`) are installed and authenticated.

```sh
gh auth login
git init -b main
git add .
git commit -m "Build identity access audit dashboard"
gh repo create identity-access-dashboard --public --source=. --remote=origin --push
```

Alternatively create an empty public repository in GitHub, then add that repository as the Git remote and push the main branch. Only source files will be committed; `node_modules` and compiled build output are ignored.
