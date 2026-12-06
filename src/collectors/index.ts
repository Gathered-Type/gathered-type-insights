import { cloudflareCollector } from "./cloudflare";
import { libraryDownloadsCollector } from "./library-downloads";
import { facebookCollector } from "./facebook";
import { ga4Collector } from "./ga4";
import { landingDownloadsCollector } from "./landing-downloads";
import { readerAppCollector } from "./reader-app";
import { shopCollector } from "./book-shop";
import { searchConsoleCollector } from "./search-console";
import type { Collector, Source } from "./types";
import { youtubeCollector } from "./youtube";

export const collectors: Collector[] = [
  ga4Collector,
  searchConsoleCollector,
  youtubeCollector,
  facebookCollector,
  cloudflareCollector,
  readerAppCollector,
  shopCollector,
  libraryDownloadsCollector,
  landingDownloadsCollector,
];

export function collectorFor(source: Source) {
  return collectors.find((collector) => collector.source === source);
}
