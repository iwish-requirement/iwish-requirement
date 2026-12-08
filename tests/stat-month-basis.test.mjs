import assert from "node:assert/strict";
import test from "node:test";

import {
  getDemandMonthBasisResolution,
  isDemandInMonthRange,
} from "../lib/statMonthBasis.ts";
import {
  getStatisticsPeriod,
  getStatisticsTrendMonths,
} from "../lib/businessDateRange.ts";

test("uses the configured schedule date when it is valid", () => {
  const demand = {
    created_at: "2026-07-20T00:00:00.000Z",
    fields: { scheduled_start_date: "2026-08-03" },
  };
  const resolution = getDemandMonthBasisResolution(
    demand,
    "scheduled",
    "scheduled_start_date",
  );

  assert.equal(resolution.source, "scheduled");
  assert.equal(resolution.date?.toISOString(), "2026-08-03T00:00:00.000Z");
  assert.equal(
    isDemandInMonthRange(
      demand,
      "scheduled",
      "scheduled_start_date",
      "2026-07-31T16:00:00.000Z",
      "2026-08-31T16:00:00.000Z",
    ),
    true,
  );
});

test("marks missing and invalid schedule values as created-date compatibility fallbacks", () => {
  for (const scheduledValue of [undefined, "", "not-a-date"]) {
    const resolution = getDemandMonthBasisResolution(
      {
        created_at: "2026-08-14T06:47:42.000Z",
        fields: { scheduled_start_date: scheduledValue },
      },
      "scheduled",
      "scheduled_start_date",
    );

    assert.equal(resolution.source, "created_fallback");
    assert.equal(resolution.date?.toISOString(), "2026-08-14T06:47:42.000Z");
  }
});

test("a historical month uses Beijing calendar bounds and handles a leap month", () => {
  const period = getStatisticsPeriod(new URLSearchParams({ period: "2024-02" }));
  assert.deepEqual(period, {
    dateFrom: "2024-02-01",
    dateTo: "2024-02-29",
    start: "2024-01-31T16:00:00.000Z",
    end: "2024-02-29T16:00:00.000Z",
    firstPeriod: "2024-02",
    lastPeriod: "2024-02",
    isDateRange: false,
  });
  assert.deepEqual(getStatisticsTrendMonths(period), [
    "2023-09", "2023-10", "2023-11", "2023-12", "2024-01", "2024-02",
  ]);
});

test("cross-year date ranges use exact inclusive days and intersecting score months", () => {
  const period = getStatisticsPeriod(new URLSearchParams({
    dateFrom: "2025-12-31",
    dateTo: "2026-02-01",
  }));
  assert.equal(period.start, "2025-12-30T16:00:00.000Z");
  assert.equal(period.end, "2026-02-01T16:00:00.000Z");
  assert.equal(period.firstPeriod, "2025-12");
  assert.equal(period.lastPeriod, "2026-02");
  assert.deepEqual(getStatisticsTrendMonths(period), ["2025-12", "2026-01", "2026-02"]);
});

test("same-day date ranges include the full business day and reject invalid dates", () => {
  const period = getStatisticsPeriod(new URLSearchParams({
    dateFrom: "2026-08-03",
    dateTo: "2026-08-03",
  }));
  const inRange = (createdAt) => isDemandInMonthRange(
    { created_at: createdAt }, "created", null, period.start, period.end,
  );
  assert.equal(inRange("2026-08-02T15:59:59.999Z"), false);
  assert.equal(inRange("2026-08-02T16:00:00.000Z"), true);
  assert.equal(inRange("2026-08-03T15:59:59.999Z"), true);
  assert.equal(inRange("2026-08-03T16:00:00.000Z"), false);

  for (const params of [
    { dateFrom: "2026-01-01" },
    { dateFrom: "2026-02-29", dateTo: "2026-03-01" },
    { dateFrom: "2026-03-02", dateTo: "2026-03-01" },
    { period: "2026-13" },
  ]) {
    assert.equal(getStatisticsPeriod(new URLSearchParams(params)), null);
  }
});
