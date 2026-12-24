export const PASSWORD_THRESHOLD = 365;
export const ACCESS_THRESHOLD = 90;
const DAY = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date
    : null;
}

export function utcDay(now = new Date()) {
  return Math.floor(now.getTime() / DAY);
}

export function daysSince(value, now = new Date()) {
  const date = parseDate(value);
  if (!date) return null;
  const elapsed = utcDay(now) - utcDay(date);
  return elapsed >= 0 ? elapsed : null;
}

export function formatDate(value) {
  const date = parseDate(value);
  return date ? dateFormat.format(date) : "—";
}

export function enrichUser(user, now = new Date()) {
  const passwordDays = daysSince(user.passwordChangedDate, now);
  const accessDays = daysSince(user.lastAccessDate, now);
  const created = parseDate(user.createDate);
  const changed = parseDate(user.passwordChangedDate);
  const accessed = parseDate(user.lastAccessDate);
  const passwordAnomaly = Boolean(created && changed && changed < created);
  const accessAnomaly = Boolean(created && accessed && accessed < created);
  return {
    ...user,
    passwordDays,
    accessDays,
    passwordOverdue: passwordDays !== null && passwordDays > PASSWORD_THRESHOLD,
    accessStale: accessDays !== null && accessDays >= ACCESS_THRESHOLD,
    passwordAnomaly,
    accessAnomaly,
    dataIssue:
      passwordAnomaly ||
      accessAnomaly ||
      passwordDays === null ||
      accessDays === null ||
      !created,
  };
}

export function filterUsers(
  users,
  { search = "", mfa = "all", risk = "all" } = {},
) {
  const term = search.trim().toLowerCase();
  return users.filter((user) => {
    if (term && !user.name.toLowerCase().includes(term)) return false;
    if (mfa === "enabled" && !user.mfa) return false;
    if (mfa === "disabled" && user.mfa) return false;
    if (risk === "password" && !user.passwordOverdue) return false;
    if (risk === "access" && !user.accessStale) return false;
    if (risk === "issues" && !user.dataIssue) return false;
    if (
      risk === "any" &&
      !(user.passwordOverdue || user.accessStale || !user.mfa)
    )
      return false;
    return true;
  });
}

export function sortUsers(users, { key, direction }) {
  const sign = direction === "asc" ? 1 : -1;
  return [...users].sort((a, b) => {
    const x = a[key],
      y = b[key];
    // Missing metrics always sort last.
    if (x === null || x === undefined)
      return y === null || y === undefined ? a.id - b.id : 1;
    if (y === null || y === undefined) return -1;
    const result =
      typeof x === "string"
        ? x.localeCompare(y, "en", { numeric: true })
        : Number(x) - Number(y);
    return result === 0 ? a.id - b.id : sign * result;
  });
}
