import { installation } from "@/installation/settings";
import { bearer } from "./google-auth";
import { collectEbookDownloads } from "./ebook-downloads";
import { requestJson } from "./http";
import { emptyCollected, type Collector } from "./types";

/** The contract of `GET /analytics-api/insights` on the shop. Money is exact cents of the installation currency. */
export interface ShopInsights {
  ebookDownloadHistory?: unknown;
  currency?: string;
  days?: Array<{
    date: string;
    orders?: number;
    units?: number;
    gross?: number;
    refunded?: number;
    net?: number;
    visits?: number;
    pageViews?: number;
    productViews?: number;
    downloads?: number;
    selectionAdds?: number;
    checkoutStarts?: number;
    channels?: Record<string, { orders?: number; net?: number }>;
    sources?: Record<string, number>;
    devices?: Record<string, number>;
    products?: Array<{ id: string; title?: string; units?: number; sales?: number; views?: number; downloads?: number }>;
  }>;
}

/** Our metric name for each daily field. Money metrics end in `_cents`. */
const DAILY: Array<[keyof NonNullable<ShopInsights["days"]>[number], string]> = [
  ["orders", "orders"],
  ["units", "units"],
  ["gross", "gross_cents"],
  ["refunded", "refunded_cents"],
  ["net", "net_cents"],
  ["visits", "visits"],
  ["pageViews", "pageviews"],
  ["productViews", "product_views"],
  ["downloads", "downloads"],
  ["selectionAdds", "selection_adds"],
  ["checkoutStarts", "checkout_starts"],
];

export const shopCollector: Collector = {
  source: installation.sources.shop,
  label: `${installation.organization} Shop`,
  requires: [installation.env.shopUrl, installation.env.shopKey],
  configured: (env) => Boolean(env[installation.env.shopUrl]?.trim() && env[installation.env.shopKey]?.trim()),
  maxHistoryDays: 400,
  // The shop serves at most 62 days per request.
  maxRangeDays: 60,

  async collect(context) {
    const result = emptyCollected();
    const source = installation.sources.shop;
    const origin = new URL(context.env[installation.env.shopUrl]!.trim()).origin;
    const externalId = new URL(origin).host;
    result.properties.push({ source, externalId, name: `${installation.organization} Shop`, url: origin });

    const insights = await requestJson<ShopInsights>(context.fetch, `${origin}/analytics-api/insights?from=${context.from}&to=${context.to}`, {
      headers: bearer(context.env[installation.env.shopKey]!.trim()),
      timeoutMs: 60_000,
    });
    if (insights.currency && insights.currency !== installation.currency) {
      // Amounts are stored as cents of the installation currency; another currency would be silently mislabeled.
      throw new Error(`The shop reported ${insights.currency}, but this collector only understands ${installation.currency}`);
    }
    if (insights.ebookDownloadHistory !== undefined) {
      collectEbookDownloads(result, insights.ebookDownloadHistory, source, externalId, context);
    }

    for (const day of insights.days ?? []) {
      for (const [field, metric] of DAILY) {
        const value = day[field];
        if (typeof value === "number" && Number.isFinite(value)) result.metrics.push({ source, externalId, metric, day: day.date, value });
      }
      const add = (dimension: string, metric: string, key: string, value: number | undefined, label?: string) => {
        if (value) result.breakdowns.push({ source, externalId, dimension, metric, day: day.date, key, label, value });
      };
      for (const [channel, totals] of Object.entries(day.channels ?? {})) {
        add("channel", "orders", channel, totals.orders);
        add("channel", "net_cents", channel, totals.net);
      }
      for (const [name, count] of Object.entries(day.sources ?? {})) add("source", "visits", name, count);
      for (const [name, count] of Object.entries(day.devices ?? {})) add("device", "visits", name, count);
      for (const product of day.products ?? []) {
        add("product", "units", product.id, product.units, product.title);
        add("product", "sales_cents", product.id, product.sales, product.title);
        add("product", "product_views", product.id, product.views, product.title);
        add("product", "downloads", product.id, product.downloads, product.title);
      }
    }
    return result;
  },
};
