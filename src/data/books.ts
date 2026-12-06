import "server-only";
import { LIBRARY_LINKS, LIBRARY_UNDATED_EBOOKS, libraryLinkMetric } from "@/collectors/library-downloads";
import { installation } from "@/installation/settings";
import { EBOOK_DOWNLOADS } from "@/collectors/ebook-downloads";
import { allTimeTotal, counterGrowth, withoutShare, type CounterGrowth } from "@/data/counters";
import { loadMetrics, type Catalog, type Loaded } from "@/data/load";
import { dailySeries } from "@/data/queries";
import type { Range } from "@/data/range";
import { addDays, type Day } from "@/lib/dates";

/**
 * Running totals Strapi keeps on every published book. The app and press.example.org both update them;
 * press.example.org's share also has its own counter (`lifetime_web_*`), so the app's is the rest.
 * On press.example.org a "book open" is a PDF download and a "download" is "download all audio".
 */
export const COUNTERS = ["lifetime_downloads", "lifetime_audio_plays", "lifetime_book_opens", "lifetime_views"];
export const webShare = (metric: string) => metric.replace(/^lifetime_/, "lifetime_web_");
export const COUNTER_METRICS = COUNTERS.flatMap((metric) => [metric, webShare(metric)]);
export const LIBRARY_READINGS = [LIBRARY_UNDATED_EBOOKS, ...LIBRARY_LINKS.map(libraryLinkMetric)];

/** One channel's share of a combined figure. */
export interface Part {
  value: number;
  previous?: number;
  series: number[];
  /** False when the channel has nothing in this period and no earlier figure, so it can't skew a comparison. */
  counted: boolean;
}

const fromLoaded = (loaded: Loaded, metric: string): Part => ({
  value: loaded.current[metric] ?? 0,
  previous: loaded.previous[metric],
  series: loaded.series[metric] ?? [],
  counted: (loaded.current[metric] ?? 0) > 0 || loaded.previous[metric] !== undefined,
});

const fromCounter = (growth: CounterGrowth): Part => ({
  value: growth.gained ?? 0,
  previous: growth.previousGained,
  series: growth.series,
  counted: growth.gained !== undefined,
});

const addSeries = (series: number[][]) =>
  Array.from({ length: Math.max(0, ...series.map((values) => values.length)) }, (_, index) =>
    series.reduce((sum, values) => sum + (values[index] ?? 0), 0));

export interface Combined {
  value: number;
  previous?: number;
  trend: number[];
}

/** Adds channels together. The comparison needs every counted channel's earlier figure. */
export function combine(parts: Part[]): Combined {
  const counted = parts.filter((part) => part.counted);
  return {
    value: parts.reduce((sum, part) => sum + part.value, 0),
    previous: counted.length && counted.every((part) => part.previous !== undefined)
      ? counted.reduce((sum, part) => sum + (part.previous ?? 0), 0)
      : undefined,
    trend: addSeries(parts.map((part) => part.series)),
  };
}

/** The last reading on or before `asOf`. */
export function latestReading(readings: Map<Day, number> | undefined, asOf: Day) {
  const days = [...(readings?.keys() ?? [])].filter((day) => day <= asOf).sort();
  return days.length ? readings!.get(days[days.length - 1]) : undefined;
}

/**
 * Every download the Books page counts, by channel and by kind, from the same readings. The Books
 * page and the infographic both read their download figures from here, so they always agree.
 */
export async function loadDownloads(catalog: Catalog, range: Range) {
  const web = catalog.ids("ga4");
  const landing = catalog.ids(installation.sources.landing);
  const library = catalog.ids(installation.sources.library);
  const forms = [...landing, ...library];
  const shop = catalog.ids(installation.sources.shop);
  const app = catalog.ids(installation.sources.app);

  // "All time" also counts what running totals held before daily counts began, which has no date.
  const allTime = range.id === "all";
  const readingsFrom = addDays(range.previous?.from ?? range.from, -45);
  const readingsTo = addDays(range.to, 1);
  const [files, requests, shopDownloads, counterReadings, libraryReadings] = await Promise.all([
    loadMetrics(web, ["file_downloads", "document_downloads", "audio_downloads"], range),
    loadMetrics(forms, [EBOOK_DOWNLOADS], range),
    loadMetrics(shop, ["downloads"], range),
    dailySeries(app, COUNTER_METRICS, readingsFrom, readingsTo),
    dailySeries(library, LIBRARY_READINGS, readingsFrom, readingsTo),
  ]);

  // The app's share of each counter, and press.example.org's.
  const growth = Object.fromEntries(COUNTERS.flatMap((metric) => [
    [metric, counterGrowth(withoutShare(counterReadings.get(metric), counterReadings.get(webShare(metric))), range)],
    [webShare(metric), counterGrowth(counterReadings.get(webShare(metric)), range)],
  ])) as Record<string, CounterGrowth>;
  /** A running total's share: its rise in the range or, for "All time", its whole total. */
  const counterPart = (reading: CounterGrowth): Part => allTime
    ? { value: allTimeTotal(reading) ?? 0, series: reading.series, counted: reading.latest !== undefined }
    : fromCounter(reading);
  const undatedOf = (reading: CounterGrowth) => (allTime ? reading.undated ?? 0 : 0);
  const site = {
    pdfs: counterPart(growth.lifetime_web_book_opens),
    audio: counterPart(growth.lifetime_web_downloads),
  };
  const siteCounted = growth.lifetime_web_downloads.latest !== undefined;
  // library's eBook downloads from before its daily counts began. They have no date, so only "All time" has them.
  const libraryUndated = allTime ? latestReading(libraryReadings.get(LIBRARY_UNDATED_EBOOKS), readingsTo) ?? 0 : 0;
  const libraryUndatedPart: Part = { value: libraryUndated, series: [], counted: libraryUndated > 0 };
  const undated = {
    app: undatedOf(growth.lifetime_downloads),
    pdfs: undatedOf(growth.lifetime_web_book_opens),
    audio: undatedOf(growth.lifetime_web_downloads),
    library: libraryUndated,
  };

  const websites = combine([fromLoaded(files, "file_downloads"), fromLoaded(requests, EBOOK_DOWNLOADS), site.pdfs, site.audio, libraryUndatedPart]);
  const shopPart = fromLoaded(shopDownloads, "downloads");
  const appPart = counterPart(growth.lifetime_downloads);
  const all = combine([fromLoaded(files, "file_downloads"), fromLoaded(requests, EBOOK_DOWNLOADS), site.pdfs, site.audio, shopPart, appPart, libraryUndatedPart]);
  const ebooks = combine([fromLoaded(files, "document_downloads"), fromLoaded(requests, EBOOK_DOWNLOADS), site.pdfs, shopPart, libraryUndatedPart]);
  const audio = combine([fromLoaded(files, "audio_downloads"), site.audio]);
  /** Audiobook plays in the app and on press.example.org. */
  const audioPlays = combine([counterPart(growth.lifetime_audio_plays), counterPart(growth.lifetime_web_audio_plays)]);
  const ebookOpens = combine([counterPart(growth.lifetime_book_opens)]);

  return {
    allTime,
    readingsTo,
    files,
    counterReadings,
    libraryReadings,
    growth,
    siteCounted,
    libraryUndated,
    undated,
    undatedDownloads: undated.app + undated.pdfs + undated.audio + undated.library,
    websites,
    shopPart,
    appPart,
    all,
    ebooks,
    audio,
    audioPlays,
    ebookOpens,
  };
}
