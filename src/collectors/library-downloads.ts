import { z } from "zod";
import { installation } from "@/installation/settings";
import { isDay } from "@/lib/dates";
import { collectEbookDownloads } from "./ebook-downloads";
import { bearer } from "./google-auth";
import { requestJson } from "./http";
import { emptyCollected, type Collected, type CollectContext, type Collector } from "./types";

/** library's eBook downloads from before its daily counts began, which have no date. */
export const LIBRARY_UNDATED_EBOOKS = "ebook_downloads_undated";

/**
 * library's other tracked links, by the link type its export uses. library keeps only a lifetime counter
 * for each, so each is stored as a daily reading (`lifetime_clicks_audio`, …), like the app's.
 */
export const LIBRARY_LINKS = [
  "audio", "video", "video_lessons", "purchase", "english_purchase", "english_kindle", "external",
  "missionary_download", "missionary_audio", "missionary_external",
] as const;
export type LibraryLink = (typeof LIBRARY_LINKS)[number];
export const libraryLinkMetric = (link: LibraryLink) => `lifetime_clicks_${link}`;

const count = z.number().int().nonnegative().max(2_147_483_647);
const totals = z.object({
  undated: z.object({
    before: z.string().nullable(),
    ebookDownloads: count,
    books: z.array(z.object({ id: z.string().trim().min(1).max(200), title: z.string().trim().min(1).max(500), count })),
  }).optional(),
  linkClicks: z.record(z.string(), z.unknown()).optional(),
});

/** The running totals the export carries beside its daily counts, read on the day of collection. */
function collectTotals(result: Collected, value: unknown, externalId: string, context: CollectContext) {
  const source = installation.sources.library;
  // An export that is not an object at all has already been reported by the daily counts.
  if (!value || typeof value !== "object") return;
  const parsed = totals.safeParse(value);
  if (!parsed.success) {
    result.warnings.push(`The ${installation.ebookSourceShort} export's running totals have an invalid format.`);
    return;
  }
  const day = context.now.toISOString().slice(0, 10);
  const { undated, linkClicks } = parsed.data;
  if (undated) {
    const sum = undated.books.reduce((total, book) => total + book.count, 0);
    if ((undated.before !== null && !isDay(undated.before)) || sum !== undated.ebookDownloads
      || new Set(undated.books.map((book) => book.id)).size !== undated.books.length) {
      result.warnings.push(`The ${installation.ebookSourceShort} export's undated eBook downloads are inconsistent.`);
    } else {
      result.metrics.push({ source, externalId, metric: LIBRARY_UNDATED_EBOOKS, day, value: undated.ebookDownloads });
      for (const book of undated.books) {
        if (book.count > 0) {
          result.breakdowns.push({ source, externalId, metric: LIBRARY_UNDATED_EBOOKS, day, dimension: "book", key: book.id, label: book.title, value: book.count });
        }
      }
    }
  }
  for (const link of LIBRARY_LINKS) {
    const clicks = count.safeParse(linkClicks?.[link]);
    if (clicks.success) result.metrics.push({ source, externalId, metric: libraryLinkMetric(link), day, value: clicks.data });
  }
}

export const libraryDownloadsCollector: Collector = {
  source: installation.sources.library,
  label: `${installation.ebookSource} eBooks`,
  requires: [installation.env.libraryUrl, installation.env.libraryToken],
  configured: (env) => Boolean(env[installation.env.libraryUrl]?.trim() && env[installation.env.libraryToken]?.trim()),
  maxHistoryDays: 400,
  maxRangeDays: 31,
  async collect(context) {
    const source = installation.sources.library;
    const origin = new URL(context.env[installation.env.libraryUrl]!.trim()).origin;
    const externalId = new URL(origin).host;
    const data = await requestJson<unknown>(
      context.fetch,
      `${origin}/api/analytics/ebook-downloads?from=${context.from}&to=${context.to}`,
      { headers: bearer(context.env[installation.env.libraryToken]!.trim()) },
    );
    const result = emptyCollected();
    result.properties.push({ source, externalId, name: installation.ebookSource, url: origin });
    collectEbookDownloads(result, data, source, externalId, context);
    collectTotals(result, data, externalId, context);
    return result;
  },
};
