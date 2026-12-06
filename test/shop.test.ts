import { describe, expect, it } from "vitest";
import { shopCollector } from "@/collectors/book-shop";
import type { CollectContext } from "@/collectors/types";
import { installation } from "@/installation/settings";

type Handler = (url: URL, body: unknown) => unknown;

/** A fetch that answers from the first matching route and records what was asked. */
function fakeFetch(routes: Array<[string | RegExp, Handler]>) {
  const calls: string[] = [];
  const headers: Headers[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.href);
    headers.push(new Headers(init?.headers));
    const route = routes.find(([pattern]) => (typeof pattern === "string" ? url.href.includes(pattern) : pattern.test(url.href)));
    if (!route) return new Response(JSON.stringify({ error: `no route for ${url.href}` }), { status: 404 });
    let body: unknown = init?.body;
    if (typeof body === "string" && body.startsWith("{")) body = JSON.parse(body);
    const answer = route[1](url, body);
    if (answer instanceof Response) return answer;
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as typeof fetch;
  return { fetchImpl, calls, headers };
}

function context(fetchImpl: typeof fetch, env: Record<string, string>, range = { from: "2026-11-01", to: "2026-11-02" }): CollectContext {
  return { ...range, env, fetch: fetchImpl, now: new Date("2026-11-03T04:00:00Z") };
}

const env = {
  [installation.env.shopUrl]: "https://shop.example.com",
  [installation.env.shopKey]: "test-shop-key",
};
const day = "2026-11-01";

describe("shop collector", () => {
  it("maps daily totals and breakdowns and sends the key only in the Authorization header", async () => {
    const { fetchImpl, calls, headers } = fakeFetch([["/analytics-api/insights", () => ({
      currency: "USD",
      days: [{
        date: day, orders: 5, units: 8, gross: 6200, refunded: 650, net: 5550,
        visits: 90, pageViews: 180, productViews: 100, downloads: 16, selectionAdds: 12, checkoutStarts: 7,
        channels: { web: { orders: 3, net: 3550 }, pos: { orders: 2, net: 2000 } },
        sources: { direct: 30, search: 20, social: 18, referral: 12, internal: 10 },
        devices: { mobile: 70, desktop: 20 },
        products: [{ id: "book-1", title: "Paper Boats for Mars", units: 4, sales: 2000, views: 18, downloads: 6 }],
      }],
    })]]);

    const result = await shopCollector.collect(context(fetchImpl, env));
    expect(calls).toEqual(["https://shop.example.com/analytics-api/insights?from=2026-11-01&to=2026-11-02"]);
    expect(headers[0].get("Authorization")).toBe("Bearer test-shop-key");

    const identity = { source: installation.sources.shop, externalId: "shop.example.com" };
    expect(result.properties).toEqual([{ ...identity, name: `${installation.organization} Shop`, url: env[installation.env.shopUrl] }]);
    expect(result.metrics).toEqual(Object.entries({
      orders: 5, units: 8, gross_cents: 6200, refunded_cents: 650, net_cents: 5550,
      visits: 90, pageviews: 180, product_views: 100, downloads: 16, selection_adds: 12, checkout_starts: 7,
    }).map(([metric, value]) => ({ ...identity, day, metric, value })));
    expect(result.breakdowns).toEqual([
      ["channel", "orders", "web", 3],
      ["channel", "net_cents", "web", 3550],
      ["channel", "orders", "pos", 2],
      ["channel", "net_cents", "pos", 2000],
      ["source", "visits", "direct", 30],
      ["source", "visits", "search", 20],
      ["source", "visits", "social", 18],
      ["source", "visits", "referral", 12],
      ["source", "visits", "internal", 10],
      ["device", "visits", "mobile", 70],
      ["device", "visits", "desktop", 20],
      ["product", "units", "book-1", 4, "Paper Boats for Mars"],
      ["product", "sales_cents", "book-1", 2000, "Paper Boats for Mars"],
      ["product", "product_views", "book-1", 18, "Paper Boats for Mars"],
      ["product", "downloads", "book-1", 6, "Paper Boats for Mars"],
    ].map(([dimension, metric, key, value, label]) => ({ ...identity, day, dimension, metric, key, value, label })));
  });

  it("refuses non-USD responses", async () => {
    const { fetchImpl } = fakeFetch([["/analytics-api/insights", () => ({ currency: "EUR" })]]);
    await expect(shopCollector.collect(context(fetchImpl, env))).rejects.toThrow(/EUR.*only understands USD/);
  });

  it("refuses remote HTTP before making a request", async () => {
    const { fetchImpl, calls } = fakeFetch([]);
    const insecure = { ...env, [installation.env.shopUrl]: "http://shop.example.com" };
    await expect(shopCollector.collect(context(fetchImpl, insecure))).rejects.toThrow(/use https/);
    expect(calls).toEqual([]);
  });
});
