import { describe, expect, it, vi } from "vitest";
import { publicInstallation } from "@/installation/defaults";
import { weekStart } from "@/lib/dates";

describe("public installation defaults", () => {
  it("keeps the values that used to be written into generic code", () => {
    expect(publicInstallation()).toMatchObject({
      timeZone: "UTC",
      currency: "USD",
      weekStartsOn: 1,
      proseList: "conjunction",
      scheduleOnByDefault: false,
      declareIcons: true,
    });
  });

  it("can keep an existing public library's stored source key", () => {
    const stored = "previous_library";
    vi.stubEnv("INSIGHTS_LIBRARY_SOURCE_ID", stored);
    try {
      expect(publicInstallation().sources.library).toBe(stored);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("week start", () => {
  it("opens the week on the pack's day", () => {
    // 2024-01-01 was a Monday, and 2024-01-07 was the following Sunday.
    expect(weekStart("2024-01-01")).toBe("2024-01-01");
    expect(weekStart("2024-01-07")).toBe("2024-01-01");
  });
});
