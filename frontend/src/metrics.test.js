import test from "node:test";
import assert from "node:assert/strict";
import {
  daysSince,
  enrichUser,
  filterUsers,
  sortUsers,
  parseDate,
} from "./metrics.js";

const now = new Date("2025-05-24T23:59:59Z");
const sample = {
  id: 1,
  name: "Foo Bar1",
  createDate: "2020-10-01",
  passwordChangedDate: "2021-10-01",
  lastAccessDate: "2025-01-04",
  mfa: true,
};

test("computes UTC calendar days including leap days, not elapsed 24-hour periods", () => {
  assert.equal(daysSince("2025-05-24", now), 0);
  assert.equal(daysSince("2025-05-23", new Date("2025-05-24T00:00:00Z")), 1);
  assert.equal(daysSince("2024-02-28", new Date("2024-03-01T00:00:00Z")), 2);
  assert.equal(daysSince("2025-01-04", now), 140);
});

test("rejects malformed, impossible and future dates", () => {
  for (const date of [
    "2025-02-29",
    "2025-13-01",
    "2025-05-25",
    "",
    null,
    "May 1 2025",
  ]) {
    assert.equal(daysSince(date, now), null);
  }
  assert.ok(parseDate("2024-02-29"));
});

test("applies strict password and inclusive inactivity thresholds", () => {
  const fixed = new Date("2026-01-01T00:00:00Z");
  let user = enrichUser(
    {
      ...sample,
      passwordChangedDate: "2025-01-01",
      lastAccessDate: "2025-10-04",
    },
    fixed,
  );
  assert.equal(user.passwordDays, 365);
  assert.equal(user.passwordOverdue, false);
  assert.equal(user.accessDays, 89);
  assert.equal(user.accessStale, false);
  user = enrichUser(
    {
      ...sample,
      passwordChangedDate: "2024-12-31",
      lastAccessDate: "2025-10-03",
    },
    fixed,
  );
  assert.equal(user.passwordOverdue, true);
  assert.equal(user.accessStale, true);
});

test("surfaces chronology errors while retaining source dates and metrics", () => {
  const user = enrichUser(
    {
      ...sample,
      createDate: "2025-04-08",
      passwordChangedDate: "2024-06-02",
      lastAccessDate: "2022-01-03",
    },
    now,
  );
  assert.equal(user.passwordAnomaly, true);
  assert.equal(user.accessAnomaly, true);
  assert.equal(user.dataIssue, true);
  assert.equal(user.passwordChangedDate, "2024-06-02");
  assert.ok(user.passwordDays > 0);
});

test("composes search, MFA and risk filters; sort leaves input intact", () => {
  const users = [
    enrichUser(sample, now),
    enrichUser(
      {
        ...sample,
        id: 2,
        name: "Human1",
        mfa: false,
        passwordChangedDate: "2025-05-01",
      },
      now,
    ),
    enrichUser({ ...sample, id: 3, name: "Foo2", mfa: false }, now),
  ];
  assert.deepEqual(
    filterUsers(users, {
      search: "FOO",
      mfa: "disabled",
      risk: "password",
    }).map((u) => u.id),
    [3],
  );
  assert.deepEqual(
    sortUsers(users, { key: "passwordDays", direction: "asc" }).map(
      (u) => u.id,
    ),
    [2, 1, 3],
  );
  assert.deepEqual(
    users.map((u) => u.id),
    [1, 2, 3],
  );
});
