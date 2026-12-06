import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { applyInstallation, installMetadataIcons } from "./scripts/select-installation.mjs";
import { english, validatePack, type LanguagePack } from "./src/i18n/pack";
import type { NextConfig } from "next";

// The shims have to exist before Next loads application code. A later script that
// launches Next picks this up without a remembered prefix.
const privateAssets = applyInstallation(process.cwd()) === "private";
if (privateAssets) installMetadataIcons(process.cwd());

const production = process.env.NODE_ENV === "production";

// Nothing loads from, or sends to, another origin. Next's own inline bootstrap needs 'unsafe-inline'.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${production ? "" : " ws:"}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(production ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

/** The pack may replace source strings, including English, without changing the generic copy. */
function withInstallationMessages(base: LanguagePack, locale: string) {
  const overlayPath = join(process.cwd(), "private/brand/messages", `${locale}.json`);
  if (!privateAssets || !existsSync(overlayPath)) return base;
  const extra: unknown = JSON.parse(readFileSync(overlayPath, "utf8"));
  if (!extra || typeof extra !== "object" || Array.isArray(extra)) {
    throw new Error(`Installation messages for ${locale} must be an object of source strings.`);
  }
  return validatePack({ ...base, messages: { ...base.messages, ...extra } }, locale);
}

/** English stays the source language. An installation pack may overlay any locale, including English. */
function languagePack(locale: string) {
  if (locale === "en") return withInstallationMessages(english, "en");
  const base = validatePack(JSON.parse(readFileSync(join(process.cwd(), "locales", locale + ".json"), "utf8")), locale);
  return withInstallationMessages(base, locale);
}

const [locale] = Intl.getCanonicalLocales(process.env.INSIGHTS_UI_LOCALE?.trim() || "en");
const pack = languagePack(locale);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_INSIGHTS_LANGUAGE_PACK: JSON.stringify(pack), INSIGHTS_PRIVATE_ASSETS: String(privateAssets) },
  poweredByHeader: false,
  async rewrites() {
    return {
      beforeFiles: privateAssets ? [{ source: "/themes/:file", destination: "/api/theme-preview/:file" }] : [],
      afterFiles: [
        ...(!privateAssets ? [
          { source: "/icon.svg", destination: "/default-icons/icon.svg" },
          { source: "/apple-icon.png", destination: "/default-icons/apple-icon.png" },
        ] : []),
        // Keep the previous direct paths available when no custom file shadows them.
        { source: "/branding/icon.svg", destination: "/default-icons/icon.svg" },
        { source: "/branding/apple-icon.png", destination: "/default-icons/apple-icon.png" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // A self-contained server bundle, so the Docker image carries no node_modules.
  output: "standalone",
  ...(privateAssets && {
    outputFileTracingIncludes: { "/api/theme-preview/*": ["./private/brand/assets/themes/*.jpg"] },
  }),
  // The AWS SDK is loaded only on the server, when a backup runs.
  serverExternalPackages: ["@aws-sdk/client-s3", "@aws-sdk/lib-storage"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    resolveAlias: {
      "@/installation/settings": "./src/installation/server-settings.ts",
      "@/installation/fonts": "./src/installation/active-fonts.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
