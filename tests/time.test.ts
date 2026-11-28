import test from "node:test";
import assert from "node:assert/strict";
import { snapshotTime } from "../src/lib/time";
test("snapshot date uses viewer timezone, explicit AM/PM, and relative age", () => {
  const value = "2026-11-26T04:51:00Z", now = Date.parse("2026-11-28T04:51:00Z");
  assert.equal(snapshotTime(value, now, "Asia/Kolkata"), "26 Nov 2026, 10:21 AM · 2 days ago");
  assert.equal(snapshotTime(value, now, "America/New_York"), "25 Nov 2026, 11:51 PM · 2 days ago");
  assert.match(snapshotTime(value, Date.parse(value), "UTC"), /just now$/);
});
