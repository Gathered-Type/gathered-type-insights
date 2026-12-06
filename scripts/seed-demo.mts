import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(process.execPath, [join(root, "scripts/select-installation.mjs")], { stdio: "inherit" });

const { installation } = await import("@/installation/settings");
const { EBOOK_DOWNLOADS } = await import("@/collectors/ebook-downloads");
const { LIBRARY_UNDATED_EBOOKS, libraryLinkMetric } = await import("@/collectors/library-downloads");
const { addDays, eachDay, yesterday } = await import("@/lib/dates");
const { properties } = await import("@/db/schema");
const { closeDb, db } = await import("@/db/client");
const { runMigrations } = await import("@/db/migrate");
const { storeCollected } = await import("@/collect/store");

const book = "A Guide to Cedar Valley";
const sampleSources = [
  { source: "ga4", id: "press", name: "Cedar Valley Press", values: { pageviews: 273, sessions: 141, users: 93, users_7d: 334, users_28d: 938, file_downloads: 13, document_downloads: 9, audio_downloads: 4 } },
  { source: "ga4", id: "journal", name: "Juniper Journal", values: { pageviews: 125, sessions: 59, users: 31, users_7d: 121, users_28d: 394, file_downloads: 7 } },
  { source: "search_console", id: "press", name: "Cedar Valley Search", values: { search_clicks: 41, search_impressions: 115 } },
  { source: "cloudflare", id: "press", name: "Cedar Valley Edge", values: { cf_requests: 451, cf_pageviews: 249 } },
  { source: "youtube", id: "video", name: "Cedar Valley Video", values: { views: 113, engaged_views: 88, watch_minutes: 177, subscribers_total: 263 } },
  { source: "facebook", id: "community", name: "Cedar Valley Community", values: { views: 243, reach: 83, reach_7d: 397, reach_28d: 813, engagements: 11, followers_total: 347, views_followers: 137, views_non_followers: 106 } },
  { source: installation.sources.app, id: "reader", name: "Cedar Valley Reader", values: { book_views: 73, active_installs: 29, active_installs_7d: 81, active_installs_28d: 157, audio_starts: 12, listening_seconds: 2169, published_books: 17, [EBOOK_DOWNLOADS]: 6 } },
  { source: installation.sources.shop, id: "store", name: "Cedar Valley Store", values: { orders: 5, visits: 31, units: 6, net_cents: 2117, gross_cents: 2349, refunded_cents: 232, downloads: 7, [EBOOK_DOWNLOADS]: 7 } },
  { source: installation.sources.library, id: "library", name: "Cedar Valley Library", values: { [EBOOK_DOWNLOADS]: 3 } },
  { source: installation.sources.landing, id: "forms", name: "Cedar Valley Forms", values: { [EBOOK_DOWNLOADS]: 5 } },
];

function sample() {
  const end = yesterday();
  const days = eachDay(addDays(end, -399), end);
  const metrics: import("@/collectors/types").MetricRow[] = [];
  const breakdowns: import("@/collectors/types").BreakdownRow[] = [];
  const properties = sampleSources.map(({ source, id, name, values }, sourceIndex) => {
    const externalId = `demo-${id}`;
    days.forEach((day, index) => {
      for (const [metric, base] of Object.entries(values)) {
        const variation = ((index * 13 + sourceIndex * 7) % 17 - 8) / 80;
        const running = metric.endsWith("_total");
        const count = running ? base + index : Math.round(base * (1 + variation + index / 1900));
        const row = { source, externalId, metric, day, value: count };
        metrics.push(row);
        if (metric === EBOOK_DOWNLOADS) breakdowns.push({ ...row, dimension: "book", key: "demo-cedar-guide", label: book });
        if (metric === "book_views") breakdowns.push({ ...row, dimension: "book", key: "demo-cedar-guide", label: book });
        if (metric === "pageviews") breakdowns.push({ ...row, dimension: "page", key: "/reading-guide" });
      }
    });
    return { source, externalId, name: `${name} (demo)`, url: `https://${id}.example.org` };
  });

  const source = installation.sources.library;
  const undated = { source, externalId: "demo-library", day: end, metric: LIBRARY_UNDATED_EBOOKS, value: 271 };
  metrics.push(undated, { ...undated, metric: libraryLinkMetric("audio"), value: 179 });
  breakdowns.push({ ...undated, dimension: "book", key: "demo-cedar-guide", label: book });
  return { properties, metrics, breakdowns, warnings: [] };
}

try {
  await runMigrations();
  const database = db();
  const clear = process.argv.includes("--clear");
  if (!clear && !process.argv.includes("--force")) {
    const real = await database.select({ id: properties.id }).from(properties).where(eq(properties.demo, false)).limit(1);
    if (real.length) throw new Error("Collected data is already present. Use --force to add demo data alongside it.");
  }
  const removed = await database.delete(properties).where(eq(properties.demo, true)).returning({ id: properties.id });
  if (clear) {
    console.log(`Removed ${removed.length} demo properties and their data.`);
  } else {
    const stored = await storeCollected(sample(), { demo: true });
    console.log(`Seeded ${stored.properties} demo properties with ${stored.rows} rows.`);
  }
} finally {
  await closeDb();
}
