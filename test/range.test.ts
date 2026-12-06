import { describe, expect, it } from "vitest";
import { bucketize, buckets, keptRangeQuery, rangeQuery, resolveRange } from "@/data/range";

// Yesterday is Nov 21, 2054.
const now = new Date("2054-11-22T10:00:00Z");
const pick = (params: Parameters<typeof resolveRange>[0], earliest?: string) => {
  const range = resolveRange(params, { now, earliest });
  return { id: range.id, from: range.from, to: range.to, previous: range.previous, granularity: range.granularity, comparison: range.comparisonText };
};

describe("resolveRange", () => {
  it("keeps the rolling windows ending yesterday", () => {
    expect(pick("28d")).toEqual({ id: "28d", from: "2054-10-25", to: "2054-11-21", previous: { from: "2054-09-27", to: "2054-10-24" }, granularity: "day", comparison: "vs previous 28 days" });
    expect(pick("90d")).toMatchObject({ from: "2054-08-23", granularity: "week" });
    expect(pick(undefined).id).toBe("28d");
    expect(pick("nonsense").id).toBe("28d");
  });

  it("compares this month with the same days last month", () => {
    expect(pick("mtd")).toEqual({ id: "mtd", from: "2054-11-01", to: "2054-11-21", previous: { from: "2054-10-01", to: "2054-10-21" }, granularity: "day", comparison: "vs same days last month" });
    // On Mar 31 the same days in February stop at Feb 28.
    expect(resolveRange("mtd", { now: new Date("2055-04-01T00:00:00Z") }).previous).toEqual({ from: "2055-02-01", to: "2055-02-28" });
  });

  it("covers last month and compares it with the month before", () => {
    expect(pick("lm")).toEqual({ id: "lm", from: "2054-10-01", to: "2054-10-31", previous: { from: "2054-09-01", to: "2054-09-30" }, granularity: "day", comparison: "vs September" });
    expect(resolveRange("lm", { now: new Date("2055-01-10T00:00:00Z") })).toMatchObject({ from: "2054-12-01", to: "2054-12-31", comparisonText: "vs November", during: "In December 2054" });
  });

  it("compares this year with the same period last year, and last year with the year before", () => {
    expect(pick("ytd")).toEqual({ id: "ytd", from: "2054-01-01", to: "2054-11-21", previous: { from: "2053-01-01", to: "2053-11-21" }, granularity: "month", comparison: "vs same period last year" });
    expect(resolveRange("ytd", { now: new Date("2054-01-10T00:00:00Z") }).granularity).toBe("day");
    expect(pick("ly")).toEqual({ id: "ly", from: "2053-01-01", to: "2053-12-31", previous: { from: "2052-01-01", to: "2052-12-31" }, granularity: "month", comparison: "vs 2052" });
    expect(resolveRange("ytd", { now: new Date("2056-03-01T00:00:00Z") }).previous).toEqual({ from: "2055-01-01", to: "2055-02-28" });
  });

  it("starts all time at the first day of data and has nothing to compare with", () => {
    expect(pick("all", "2051-05-14")).toEqual({ id: "all", from: "2051-05-14", to: "2054-11-21", previous: null, granularity: "month", comparison: null });
    expect(pick("all").from).toBe("2053-11-23");
  });

  it("reads a custom range, clamps it to yesterday and compares it with the days before", () => {
    expect(pick({ range: "custom", from: "2054-10-01", to: "2054-10-10" })).toEqual({ id: "custom", from: "2054-10-01", to: "2054-10-10", previous: { from: "2054-09-21", to: "2054-09-30" }, granularity: "day", comparison: "vs previous 10 days" });
    expect(pick({ range: "custom", from: "2054-11-01", to: "2055-01-01" })).toMatchObject({ from: "2054-11-01", to: "2054-11-21" });
    expect(pick({ range: "custom", from: "2054-06-01", to: "2054-11-21" }).granularity).toBe("week");
    expect(pick({ range: "custom", from: "bad", to: "2054-10-10" }).id).toBe("28d");
  });
});

describe("buckets", () => {
  it("uses calendar months for long ranges, marking partial ones with their dates", () => {
    const list = buckets({ from: "2054-09-15", to: "2054-11-21", granularity: "month" });
    expect(list.map((bucket) => [bucket.start, bucket.end, bucket.label, bucket.days])).toEqual([
      ["2054-09-15", "2054-09-30", "Sep 15 – Sep 30, 2054", 16],
      ["2054-10-01", "2054-10-31", "Oct 2054", 31],
      ["2054-11-01", "2054-11-21", "Nov 1 – Nov 21, 2054", 21],
    ]);
  });

  it("counts weeks back from the last day, so only the first can be short", () => {
    const list = buckets({ from: "2054-11-01", to: "2054-11-21", granularity: "week" });
    expect(list.map((bucket) => [bucket.start, bucket.end, bucket.days])).toEqual([
      ["2054-11-01", "2054-11-07", 7],
      ["2054-11-08", "2054-11-14", 7],
      ["2054-11-15", "2054-11-21", 7],
    ]);
    expect(buckets({ from: "2054-11-03", to: "2054-11-21", granularity: "week" })[0]).toMatchObject({ start: "2054-11-03", days: 5 });
  });

  it("sums each day into exactly one bucket", () => {
    const daily = new Map([["2054-09-30", 2], ["2054-10-01", 3], ["2054-10-31", 4], ["2054-11-21", 5], ["2054-11-22", 100]]);
    expect(bucketize({ from: "2054-09-15", to: "2054-11-21", granularity: "month" }, daily)).toEqual([2, 7, 5]);
  });
});

describe("range queries", () => {
  it("round-trips a custom range through the URL", () => {
    const range = resolveRange({ range: "custom", from: "2054-10-01", to: "2054-10-10" }, { now });
    expect(rangeQuery(range)).toBe("range=custom&from=2054-10-01&to=2054-10-10");
    expect(keptRangeQuery(new URLSearchParams(rangeQuery(range)))).toBe("range=custom&from=2054-10-01&to=2054-10-10");
    expect(keptRangeQuery(new URLSearchParams("range=ytd&site=x"))).toBe("range=ytd");
    expect(keptRangeQuery(new URLSearchParams("range=custom&from=nope"))).toBe("");
  });
});
