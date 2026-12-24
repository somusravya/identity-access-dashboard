import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ShieldCheck,
  Users,
  KeyRound,
  Clock3,
  Search,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Check,
  X,
  AlertTriangle,
  ChevronDown,
  Database,
  Info,
  CircleAlert,
} from "lucide-react";
import {
  enrichUser,
  filterUsers,
  sortUsers,
  formatDate,
  utcDay,
} from "./metrics.js";

const number = new Intl.NumberFormat("en-US");
const columns = [
  { key: "name", label: "Human user" },
  { key: "createDate", label: "Create date" },
  { key: "passwordChangedDate", label: "Password changed date" },
  { key: "passwordDays", label: "Days since change", numeric: true },
  { key: "lastAccessDate", label: "Last access date" },
  { key: "accessDays", label: "Days since access", numeric: true },
  { key: "mfa", label: "MFA" },
];
const initials = (name) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
const dateLabel = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const timeLabel = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  onClick,
  selected,
}) {
  return (
    <button
      type="button"
      className={`stat-card ${tone} ${selected ? "selected" : ""}`}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">
          <Icon size={19} strokeWidth={1.9} />
        </span>
      </span>
      <span className="stat-value">{value}</span>
      <span className="stat-detail">{detail}</span>
    </button>
  );
}

function Days({ value, warning, kind }) {
  return value === null ? (
    <span className="unknown">—</span>
  ) : (
    <span className={`days ${warning ? kind : ""}`}>
      {warning && <AlertTriangle size={13} aria-hidden="true" />}
      <span>{number.format(value)}</span>
    </span>
  );
}

function DateCell({ date, anomaly, message }) {
  return (
    <span className="date-cell">
      {formatDate(date)}
      {anomaly && (
        <span
          className="data-warning"
          title={message}
          aria-label={message}
          role="img"
        >
          <CircleAlert size={15} />
        </span>
      )}
    </span>
  );
}

function SelectField({ label, value, onChange, options }) {
  return (
    <div className="select-wrap">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown size={15} className="select-icon" aria-hidden="true" />
    </div>
  );
}

export default function App() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastLoaded, setLastLoaded] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [mfa, setMfa] = useState("all");
  const [risk, setRisk] = useState("all");
  const [sort, setSort] = useState({ key: "id", direction: "asc" });
  const pending = useRef(null);

  const loadUsers = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/users", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`API returned HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Unexpected API response");
      if (controller.signal.aborted) return;
      setUsers(data);
      setLastLoaded(new Date());
      setNow(new Date());
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err.message || "Could not fetch users");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
    return () => pending.current?.abort();
  }, [loadUsers]);

  useEffect(() => {
    // Re-evaluate at UTC midnight while open, and immediately on return to the tab.
    const update = () =>
      setNow((current) =>
        utcDay(current) === utcDay(new Date()) ? current : new Date(),
      );
    const timer = window.setInterval(update, 1000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const rows = useMemo(
    () => users.map((user) => enrichUser(user, now)),
    [users, now],
  );
  const stats = useMemo(
    () => ({
      total: rows.length,
      enabled: rows.filter((r) => r.mfa).length,
      overdue: rows.filter((r) => r.passwordOverdue).length,
      stale: rows.filter((r) => r.accessStale).length,
      issues: rows.filter((r) => r.dataIssue).length,
    }),
    [rows],
  );
  const visible = useMemo(
    () => sortUsers(filterUsers(rows, { search, mfa, risk }), sort),
    [rows, search, mfa, risk, sort],
  );

  const hasFilters = mfa !== "all" || risk !== "all" || search.trim() !== "";
  const clearFilters = () => {
    setSearch("");
    setMfa("all");
    setRisk("all");
  };
  const toggleRisk = (next) => {
    setMfa("all");
    setSearch("");
    setRisk((current) => (current === next ? "all" : next));
  };
  const selectMfa = () => {
    setRisk("all");
    setSearch("");
    setMfa((current) => (current === "enabled" ? "all" : "enabled"));
  };
  const changeSort = (key) =>
    setSort((current) => ({
      key,
      direction:
        current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  const available = lastLoaded !== null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-icon">
              <ShieldCheck size={23} strokeWidth={2} />
            </span>
            <span>Access Audit</span>
          </div>
          <div className="topbar-status">
            <span
              className={`status-dot ${error ? "offline" : loading ? "pending" : ""}`}
            />
            {error
              ? "API unavailable"
              : loading
                ? "Connecting"
                : "API connected"}
            <span className="header-divider" />
            <span className="environment">
              <Database size={14} /> Sample dataset
            </span>
          </div>
        </div>
      </header>
      <main className="main">
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <ShieldCheck size={15} /> IDENTITY & ACCESS
            </div>
            <h1>Human user access</h1>
            <p>Review account activity, password age, and MFA coverage.</p>
          </div>
          <div className="heading-actions">
            <button
              className="refresh-button"
              onClick={loadUsers}
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? "spin" : ""} />{" "}
              {loading ? "Refreshing…" : "Refresh data"}
            </button>
            <span className="as-of">As of {dateLabel.format(now)} · UTC</span>
          </div>
        </div>
        <section className="stats" aria-label="User security overview">
          <StatCard
            label="Total users"
            icon={Users}
            tone="neutral"
            value={available ? stats.total : "—"}
            detail="Human accounts"
            onClick={clearFilters}
            selected={!hasFilters}
          />
          <StatCard
            label="MFA enabled"
            icon={ShieldCheck}
            tone="green"
            value={available ? `${stats.enabled}/${stats.total}` : "—"}
            detail={
              available
                ? `${stats.total ? Math.round((stats.enabled / stats.total) * 100) : 0}% coverage`
                : "Awaiting data"
            }
            onClick={selectMfa}
            selected={mfa === "enabled" && risk === "all" && !search}
          />
          <StatCard
            label="Overdue passwords"
            icon={KeyRound}
            tone="red"
            value={available ? stats.overdue : "—"}
            detail="Changed over 365 days ago"
            onClick={() => toggleRisk("password")}
            selected={risk === "password" && mfa === "all" && !search}
          />
          <StatCard
            label="Inactive users"
            icon={Clock3}
            tone="amber"
            value={available ? stats.stale : "—"}
            detail="No access in 90+ days"
            onClick={() => toggleRisk("access")}
            selected={risk === "access" && mfa === "all" && !search}
          />
        </section>
        {error && (
          <div role="alert" className="error-banner">
            <AlertTriangle size={20} />
            <div>
              <strong>Could not load users.</strong>
              <p>
                {error}. Make sure the Go API is running.
                {available && " Showing the last successful response."}
              </p>
            </div>
            <button onClick={loadUsers}>Try again</button>
          </div>
        )}
        <section className="table-panel" aria-labelledby="table-heading">
          <div className="panel-heading">
            <div>
              <h2 id="table-heading">
                User directory{" "}
                <span className="count">{available ? stats.total : "—"}</span>
              </h2>
              <p>All human accounts and security indicators.</p>
            </div>
            <span className="live-label">
              <span className="live-dot" /> Live day counts
            </span>
          </div>
          <div className="toolbar">
            <div className="search-field">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search by user name..."
                aria-label="Search by user name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div className="filter-group">
              <SelectField
                label="Filter by MFA"
                value={mfa}
                onChange={setMfa}
                options={[
                  ["all", "All MFA statuses"],
                  ["enabled", "MFA enabled"],
                  ["disabled", "MFA disabled"],
                ]}
              />
              <SelectField
                label="Filter by risk"
                value={risk}
                onChange={setRisk}
                options={[
                  ["all", "All risk levels"],
                  ["any", "Any security flag"],
                  ["password", "Overdue password"],
                  ["access", "Inactive user"],
                  ["issues", "Data quality issue"],
                ]}
              />
              {hasFilters && (
                <button className="clear-button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          </div>
          <p className="table-hint">Scroll horizontally to view all columns.</p>
          <div
            className="table-scroll"
            tabIndex="0"
            role="region"
            aria-label="Scrollable user access table"
          >
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={c.numeric ? "numeric" : ""}
                      scope="col"
                      aria-sort={
                        sort.key === c.key
                          ? sort.direction === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button onClick={() => changeSort(c.key)}>
                        {c.label}
                        {sort.key === c.key ? (
                          sort.direction === "asc" ? (
                            <ArrowUp size={13} />
                          ) : (
                            <ArrowDown size={13} />
                          )
                        ) : (
                          <ArrowUpDown size={12} />
                        )}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <span
                          className={`avatar avatar-${u.id % 4}`}
                          aria-hidden="true"
                        >
                          {initials(u.name)}
                        </span>
                        <span className="user-name">{u.name}</span>
                      </div>
                    </td>
                    <td>{formatDate(u.createDate)}</td>
                    <td>
                      <DateCell
                        date={u.passwordChangedDate}
                        anomaly={u.passwordAnomaly}
                        message="Password change precedes account creation"
                      />
                    </td>
                    <td className="numeric">
                      <Days
                        value={u.passwordDays}
                        warning={u.passwordOverdue}
                        kind="password"
                      />
                    </td>
                    <td>
                      <DateCell
                        date={u.lastAccessDate}
                        anomaly={u.accessAnomaly}
                        message="Last access precedes account creation"
                      />
                    </td>
                    <td className="numeric">
                      <Days
                        value={u.accessDays}
                        warning={u.accessStale}
                        kind="access"
                      />
                    </td>
                    <td>
                      <span
                        className={`mfa-badge ${u.mfa ? "enabled" : "disabled"}`}
                      >
                        {u.mfa ? <Check size={13} /> : <X size={13} />}{" "}
                        {u.mfa ? "Yes" : "No"}
                      </span>
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={columns.length} className="empty-state">
                      <span className="empty-icon">
                        {loading ? (
                          <RefreshCw className="spin" size={24} />
                        ) : (
                          <Users size={24} />
                        )}
                      </span>
                      <strong>
                        {loading
                          ? "Loading user data…"
                          : error && !available
                            ? "API data unavailable"
                            : "No matching users"}
                      </strong>
                      <span>
                        {loading
                          ? "Connecting to the Go API."
                          : error && !available
                            ? "Retry when the local server is running."
                            : "Try adjusting your search or filters."}
                      </span>
                      {hasFilters && (
                        <button className="clear-button" onClick={clearFilters}>
                          Clear filters
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span aria-live="polite">
              Showing <strong>{visible.length}</strong> of{" "}
              <strong>{stats.total}</strong> users
            </span>
            <span>
              {lastLoaded
                ? `Last fetched ${timeLabel.format(lastLoaded)} UTC`
                : "Waiting for data"}
            </span>
          </div>
        </section>
        <section className="legend-panel" aria-label="Security indicators">
          <div className="legend-title">
            <Info size={17} />
            <strong>Security indicators</strong>
          </div>
          <div className="legend-items">
            <span>
              <span className="legend-swatch password" />
              <span>
                Overdue password <strong>&gt;365 days</strong>
              </span>
            </span>
            <span>
              <span className="legend-swatch access" />
              <span>
                Inactive account <strong>90+ days</strong>
              </span>
            </span>
            <span>
              <span className="legend-swatch data">
                <CircleAlert size={15} />
              </span>
              <span>Source date precedes creation</span>
            </span>
          </div>
          {available && stats.issues > 0 && (
            <button className="issue-link" onClick={() => toggleRisk("issues")}>
              {stats.issues} data quality{" "}
              {stats.issues === 1 ? "issue" : "issues"}{" "}
              <span aria-hidden="true">↗</span>
            </button>
          )}
        </section>
        <footer className="footer">
          <span>Access Audit</span>
          <span>
            Day counts use UTC calendar dates. Source dates are preserved.
          </span>
        </footer>
      </main>
    </div>
  );
}
